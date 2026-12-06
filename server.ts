import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { runAutomationCycle, syncAutomationScheduler } from './server/automation.ts';
import {
  addLog,
  db,
  getAutomationSettings,
  getDashboardStats,
  getPostById,
  getStoryById,
  listBrandRefs,
  listLogs,
  listPosts,
  listSources,
  listStories,
  saveAutomationSettings,
  updateStoryStatus,
} from './server/db.ts';
import { computeStoryHash, runGlobalNewsDiscovery } from './server/discovery.ts';
import {
  analyzeGraphicReferenceImage,
  generateEditorialBackdropImage,
  generateFacebookPostContent,
} from './server/gemini.ts';
import {
  buildMetaOAuthUrl,
  completeMetaOAuthCallback,
  disconnectMetaPage,
  getMetaConnectionStatus,
  publishPostToFacebook,
  selectMetaPage,
  verifyMetaConnection,
} from './server/meta.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  // Allow Capacitor Android APK WebView origins while staying strict
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin.startsWith('capacitor://') ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('https://localhost') ||
        origin.endsWith('.run.app'))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'BM NEWS Cloud Automation Backend',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      timestamp: new Date().toISOString(),
    });
  });

  // Dashboard metrics (100% real computed data)
  app.get('/api/dashboard', (_req, res) => {
    const stats = getDashboardStats();
    const topStories = listStories({ sort: 'score', limit: 6 });
    const recentLogs = listLogs(8);
    const settings = getAutomationSettings();
    const meta = getMetaConnectionStatus();
    res.json({ stats, topStories, recentLogs, settings, meta });
  });

  // --- STORIES (Steps 1, 2, 3) ---
  app.get('/api/stories', (req, res) => {
    const stories = listStories({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      region: typeof req.query.region === 'string' ? req.query.region : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      language: typeof req.query.language === 'string' ? req.query.language : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      sort:
        req.query.sort === 'latest' || req.query.sort === 'sources' ? req.query.sort : 'score',
      limit: req.query.limit ? Number(req.query.limit) : 120,
    });
    res.json({ stories });
  });

  app.post('/api/news/discover', async (req, res) => {
    try {
      const schema = z.object({
        useSearchGrounding: z.boolean().optional(),
        enrichWithAi: z.boolean().optional(),
        categories: z.array(z.string()).optional(),
        regions: z.array(z.string()).optional(),
      });
      const parsed = schema.parse(req.body ?? {});
      const result = await runGlobalNewsDiscovery(parsed);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/stories/:id/status', (req, res) => {
    const schema = z.object({
      status: z.enum(['new', 'drafted', 'queued', 'published', 'dismissed']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid story status.' });
      return;
    }
    const updated = updateStoryStatus(req.params.id, parsed.data.status);
    if (!updated) {
      res.status(404).json({ error: 'Story not found.' });
      return;
    }
    res.json({ story: updated });
  });

  // --- RSS SOURCES ---
  app.get('/api/sources', (_req, res) => {
    res.json({ sources: listSources() });
  });

  app.post('/api/sources', (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      url: z.string().url().refine((u) => u.startsWith('https://') || u.startsWith('http://')),
      region: z.string().min(2).max(40),
      country: z.string().min(2).max(40),
      language: z.string().min(2).max(40).default('English'),
      category: z.string().min(2).max(40),
      tier: z.number().int().min(1).max(3).default(2),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid source name and RSS feed URL.' });
      return;
    }
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    try {
      db.prepare(`
        INSERT INTO sources (id, name, url, region, country, language, category, tier, enabled)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(
        id,
        parsed.data.name.trim(),
        parsed.data.url.trim(),
        parsed.data.region,
        parsed.data.country,
        parsed.data.language,
        parsed.data.category,
        parsed.data.tier
      );
      addLog({
        stage: 'system',
        level: 'info',
        message: `Added custom RSS source "${parsed.data.name.trim()}".`,
      });
      res.status(201).json({ sources: listSources() });
    } catch {
      res.status(409).json({ error: 'That RSS feed URL is already configured.' });
    }
  });

  app.patch('/api/sources/:id', (req, res) => {
    const schema = z.object({ enabled: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payload.' });
      return;
    }
    db.prepare('UPDATE sources SET enabled = ? WHERE id = ?').run(
      parsed.data.enabled ? 1 : 0,
      req.params.id
    );
    res.json({ sources: listSources() });
  });

  app.delete('/api/sources/:id', (req, res) => {
    db.prepare('DELETE FROM sources WHERE id = ?').run(req.params.id);
    res.json({ sources: listSources() });
  });

  // --- AI POST GENERATION & IMAGE STUDIO (Step 4) ---
  app.post('/api/ai/generate-post', async (req, res) => {
    const schema = z.object({
      storyId: z.string().optional(),
      customTitle: z.string().optional(),
      customSummary: z.string().optional(),
      customSourceName: z.string().optional(),
      customSourceUrl: z.string().optional(),
      category: z.string().optional(),
      region: z.string().optional(),
      styleRefId: z.string().nullable().optional(),
      language: z.string().default('English'),
      tone: z.string().default('authoritative'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid post generation request.' });
      return;
    }

    try {
      const story = parsed.data.storyId ? getStoryById(parsed.data.storyId) : null;
      const target = story ?? {
        title: (parsed.data.customTitle || '').trim(),
        summary: (parsed.data.customSummary || '').trim(),
        sourceName: (parsed.data.customSourceName || 'BM NEWS Desk').trim(),
        sourceUrl: (parsed.data.customSourceUrl || '').trim(),
        category: parsed.data.category || 'World',
        region: parsed.data.region || 'Global',
        publishedAt: new Date().toISOString(),
      };
      if (!target.title) {
        res.status(400).json({ error: 'Select a news story or enter a title to generate a post.' });
        return;
      }

      const refs = listBrandRefs();
      const styleRef = parsed.data.styleRefId
        ? refs.find((r) => r.id === parsed.data.styleRefId)
        : refs.find((r) => r.isDefault);

      const generated = await generateFacebookPostContent(
        target,
        styleRef,
        parsed.data.language,
        parsed.data.tone
      );

      addLog({
        stage: 'generation',
        level: 'info',
        message: `Generated AI Facebook post copy for "${target.title.slice(0, 72)}".`,
      });

      res.json({ generated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai/generate-graphic', async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(5).max(1500),
      aspectRatio: z.enum(['1:1', '4:5', '16:9']).default('1:1'),
      styleRefId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a visual prompt.' });
      return;
    }

    try {
      let refInline: { data: string; mimeType: string } | null = null;
      let styleDirective = '';
      if (parsed.data.styleRefId) {
        const ref = listBrandRefs().find((r) => r.id === parsed.data.styleRefId);
        if (ref) {
          styleDirective = ` Style reference brief: ${ref.extractedPromptBrief}. Colors: ${ref.backgroundColor}, ${ref.primaryColor}, accent ${ref.accentColor}.`;
          if (ref.previewImageDataUrl?.startsWith('data:image/')) {
            const match = ref.previewImageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (match) {
              refInline = { mimeType: match[1], data: match[2] };
            }
          }
        }
      }

      const imageDataUrl = await generateEditorialBackdropImage(
        `${parsed.data.prompt}${styleDirective}`,
        parsed.data.aspectRatio,
        refInline
      );
      addLog({
        stage: 'generation',
        level: 'info',
        message: `Generated AI editorial backdrop (${parsed.data.aspectRatio}).`,
      });
      res.json({ imageDataUrl });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isQuotaOrPaid =
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('429') ||
        msg.includes('billing') ||
        msg.includes('PERMISSION_DENIED');
      res.status(isQuotaOrPaid ? 402 : 500).json({
        error: isQuotaOrPaid
          ? 'AI image generation (gemini-3.1-flash-lite-image) requires a billing-enabled Gemini API key in Settings > Secrets. You can still export high-resolution BM NEWS branded PNG cards using the built-in Broadcast Card Studio for free.'
          : msg,
      });
    }
  });

  // --- GRAPHIC REFERENCE MANAGER ---
  app.get('/api/brand-refs', (_req, res) => {
    res.json({ brandRefs: listBrandRefs() });
  });

  app.post('/api/brand-refs/analyze', async (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      imageDataUrl: z.string().startsWith('data:image/'),
      setAsDefault: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPG, or WebP reference image and enter a name.' });
      return;
    }

    const match = parsed.data.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format.' });
      return;
    }

    try {
      const analyzed = await analyzeGraphicReferenceImage(match[2], match[1], parsed.data.name.trim());
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      if (parsed.data.setAsDefault) {
        db.prepare('UPDATE brand_refs SET is_default = 0').run();
      }

      db.prepare(`
        INSERT INTO brand_refs (
          id, name, layout_type, primary_color, accent_color, background_color, text_color,
          typography_style, composition_notes, extracted_prompt_brief, preview_image_data_url, is_default, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        parsed.data.name.trim(),
        analyzed.layoutType,
        analyzed.primaryColor,
        analyzed.accentColor,
        analyzed.backgroundColor,
        analyzed.textColor,
        analyzed.typographyStyle,
        analyzed.compositionNotes,
        analyzed.extractedPromptBrief,
        parsed.data.imageDataUrl,
        parsed.data.setAsDefault ? 1 : 0,
        nowIso
      );

      addLog({
        stage: 'generation',
        level: 'info',
        message: `Analyzed and saved graphic style reference "${parsed.data.name.trim()}".`,
      });

      res.status(201).json({ brandRefs: listBrandRefs(), createdId: id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/brand-refs/:id', (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80).optional(),
      layoutType: z.enum(['breaking-wire', 'editorial-feature', 'broadcast-split', 'quote-card']).optional(),
      primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      isDefault: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid style update values.' });
      return;
    }

    const tx = db.transaction(() => {
      if (parsed.data.isDefault) {
        db.prepare('UPDATE brand_refs SET is_default = 0').run();
        db.prepare('UPDATE brand_refs SET is_default = 1 WHERE id = ?').run(req.params.id);
      }
      if (parsed.data.name) {
        db.prepare('UPDATE brand_refs SET name = ? WHERE id = ?').run(parsed.data.name, req.params.id);
      }
      if (parsed.data.layoutType) {
        db.prepare('UPDATE brand_refs SET layout_type = ? WHERE id = ?').run(parsed.data.layoutType, req.params.id);
      }
      if (parsed.data.primaryColor) {
        db.prepare('UPDATE brand_refs SET primary_color = ? WHERE id = ?').run(parsed.data.primaryColor, req.params.id);
      }
      if (parsed.data.accentColor) {
        db.prepare('UPDATE brand_refs SET accent_color = ? WHERE id = ?').run(parsed.data.accentColor, req.params.id);
      }
      if (parsed.data.backgroundColor) {
        db.prepare('UPDATE brand_refs SET background_color = ? WHERE id = ?').run(parsed.data.backgroundColor, req.params.id);
      }
      if (parsed.data.textColor) {
        db.prepare('UPDATE brand_refs SET text_color = ? WHERE id = ?').run(parsed.data.textColor, req.params.id);
      }
    });
    tx();
    res.json({ brandRefs: listBrandRefs() });
  });

  app.delete('/api/brand-refs/:id', (req, res) => {
    if (req.params.id === 'bm-default-midnight-gold') {
      res.status(400).json({ error: 'The default BM NEWS Signature style cannot be deleted.' });
      return;
    }
    db.prepare('DELETE FROM brand_refs WHERE id = ?').run(req.params.id);
    const remaining = listBrandRefs();
    if (remaining.length > 0 && !remaining.some((r) => r.isDefault)) {
      db.prepare('UPDATE brand_refs SET is_default = 1 WHERE id = ?').run(remaining[0].id);
    }
    res.json({ brandRefs: listBrandRefs() });
  });

  // --- POSTS QUEUE & PUBLISHING HISTORY ---
  app.get('/api/posts', (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ posts: listPosts(status) });
  });

  app.post('/api/posts', (req, res) => {
    const schema = z.object({
      id: z.string().optional(),
      storyId: z.string().nullable().optional(),
      storyHash: z.string().optional(),
      headline: z.string().min(2).max(240),
      subheadline: z.string().max(320).default(''),
      caption: z.string().min(2).max(5000),
      summary: z.string().max(1000).default(''),
      hashtags: z.array(z.string()).default([]),
      sourceAttribution: z.string().max(120).default(''),
      sourceUrl: z.string().max(600).default(''),
      aspectRatio: z.enum(['1:1', '4:5', '16:9']).default('1:1'),
      templatePreset: z
        .enum(['breaking-wire', 'editorial-feature', 'broadcast-split', 'quote-card'])
        .default('editorial-feature'),
      styleRefId: z.string().nullable().optional(),
      graphicDataUrl: z.string().nullable().optional(),
      status: z.enum(['draft', 'queued']).default('draft'),
      scheduledFor: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Headline and Facebook caption are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const id = parsed.data.id || crypto.randomUUID();
    const storyHash =
      parsed.data.storyHash ||
      computeStoryHash(parsed.data.sourceUrl || `${parsed.data.headline}-${id}`);

    const existing = getPostById(id);
    if (existing) {
      db.prepare(`
        UPDATE posts
        SET headline = ?, subheadline = ?, caption = ?, summary = ?, hashtags_json = ?,
            source_attribution = ?, source_url = ?, aspect_ratio = ?, template_preset = ?,
            style_ref_id = ?, graphic_data_url = COALESCE(?, graphic_data_url), status = ?,
            scheduled_for = ?, updated_at = ?
        WHERE id = ?
      `).run(
        parsed.data.headline,
        parsed.data.subheadline,
        parsed.data.caption,
        parsed.data.summary,
        JSON.stringify(parsed.data.hashtags),
        parsed.data.sourceAttribution,
        parsed.data.sourceUrl,
        parsed.data.aspectRatio,
        parsed.data.templatePreset,
        parsed.data.styleRefId ?? null,
        parsed.data.graphicDataUrl ?? null,
        parsed.data.status,
        parsed.data.scheduledFor ?? null,
        nowIso,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO posts (
          id, story_id, story_hash, headline, subheadline, caption, summary, hashtags_json,
          source_attribution, source_url, aspect_ratio, template_preset, style_ref_id,
          graphic_data_url, status, scheduled_for, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        parsed.data.storyId ?? null,
        storyHash,
        parsed.data.headline,
        parsed.data.subheadline,
        parsed.data.caption,
        parsed.data.summary,
        JSON.stringify(parsed.data.hashtags),
        parsed.data.sourceAttribution,
        parsed.data.sourceUrl,
        parsed.data.aspectRatio,
        parsed.data.templatePreset,
        parsed.data.styleRefId ?? null,
        parsed.data.graphicDataUrl ?? null,
        parsed.data.status,
        parsed.data.scheduledFor ?? null,
        nowIso,
        nowIso
      );
    }

    if (parsed.data.storyId) {
      updateStoryStatus(
        parsed.data.storyId,
        parsed.data.status === 'queued' ? 'queued' : 'drafted'
      );
    }

    res.status(existing ? 200 : 201).json({ post: getPostById(id) });
  });

  app.delete('/api/posts/:id', (req, res) => {
    db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // --- OFFICIAL META GRAPH API (Step 5) ---
  app.get('/api/meta/status', (_req, res) => {
    res.json({ meta: getMetaConnectionStatus() });
  });

  app.get('/api/meta/auth-url', (_req, res) => {
    try {
      const state = crypto.randomBytes(20).toString('hex');
      res.cookie('bm_meta_state', state, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: 10 * 60 * 1000,
      });
      const url = buildMetaOAuthUrl(state);
      res.json({ url });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  const metaCallbackHandler: express.RequestHandler = async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const errorMsg =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
          ? req.query.error
          : '';

    const sendPopupHtml = (ok: boolean, message: string) => {
      const safeMsg = escapeHtml(message);
      const payload = JSON.stringify({
        type: ok ? 'BM_META_OAUTH_SUCCESS' : 'BM_META_OAUTH_ERROR',
        message,
      });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html>
  <body style="font-family:system-ui,sans-serif;background:#070D19;color:#F1F5F9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <h2 style="color:#D4AF37;margin-bottom:8px;">BM NEWS — Meta Connection</h2>
      <p>${safeMsg}</p>
      <script>
        if (window.opener) {
          window.opener.postMessage(${payload}, '*');
          setTimeout(() => window.close(), 400);
        }
      </script>
    </div>
  </body>
</html>`);
    };

    if (errorMsg) {
      sendPopupHtml(false, `Meta authorization cancelled or denied: ${errorMsg}`);
      return;
    }
    if (!code) {
      sendPopupHtml(false, 'Missing authorization code from Meta.');
      return;
    }

    try {
      const result = await completeMetaOAuthCallback(code);
      sendPopupHtml(true, `Connected Facebook Page "${result.pageName}". This window will close automatically.`);
    } catch (err) {
      sendPopupHtml(false, err instanceof Error ? err.message : String(err));
    }
  };

  app.get(['/api/meta/callback', '/api/meta/callback/'], metaCallbackHandler);

  app.post('/api/meta/verify', async (_req, res) => {
    try {
      const meta = await verifyMetaConnection();
      res.json({ meta });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : String(err),
        meta: getMetaConnectionStatus(),
      });
    }
  });

  app.post('/api/meta/select-page', (req, res) => {
    const schema = z.object({ pageId: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'pageId is required.' });
      return;
    }
    try {
      const meta = selectMetaPage(parsed.data.pageId);
      res.json({ meta });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/meta/disconnect', (_req, res) => {
    res.json({ meta: disconnectMetaPage() });
  });

  app.post('/api/meta/publish/:postId', async (req, res) => {
    try {
      const overrideGraphic =
        typeof req.body?.graphicDataUrl === 'string' ? req.body.graphicDataUrl : null;
      const post = await publishPostToFacebook(req.params.postId, overrideGraphic);
      res.json({ post });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : String(err),
        post: getPostById(req.params.postId),
      });
    }
  });

  // --- AUTOMATION ENGINE & LOGS ---
  app.get('/api/automation/settings', (_req, res) => {
    res.json({ settings: getAutomationSettings() });
  });

  app.patch('/api/automation/settings', (req, res) => {
    const schema = z.object({
      enabled: z.boolean().optional(),
      intervalMinutes: z.number().int().min(10).max(1440).optional(),
      publishMode: z.enum(['semi_auto', 'full_auto']).optional(),
      minTrendScore: z.number().int().min(10).max(98).optional(),
      maxPostsPerDay: z.number().int().min(1).max(40).optional(),
      useSearchGrounding: z.boolean().optional(),
      defaultLanguage: z.string().min(2).max(40).optional(),
      regions: z.array(z.string()).optional(),
      categories: z.array(z.string()).optional(),
      quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid automation rule values.' });
      return;
    }
    const updated = saveAutomationSettings(parsed.data);
    syncAutomationScheduler();
    addLog({
      stage: 'system',
      level: 'info',
      message: `Automation settings updated (${updated.enabled ? `enabled every ${updated.intervalMinutes}m` : 'paused'}, mode: ${updated.publishMode}).`,
    });
    res.json({ settings: updated });
  });

  app.post('/api/automation/run', async (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source : 'manual_ui';
    // External GitHub Actions cron calls MUST present valid CRON_SECRET if configured
    if (source !== 'manual_ui' && process.env.CRON_SECRET) {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token || !safeEqual(token, process.env.CRON_SECRET)) {
        res.status(401).json({ error: 'Unauthorized cron trigger token.' });
        return;
      }
    }
    try {
      const summary = await runAutomationCycle(source);
      res.json({ summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/logs', (req, res) => {
    const level = typeof req.query.level === 'string' ? req.query.level : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    res.json({ logs: listLogs(limit, level) });
  });

  // Start background scheduler if enabled in DB
  syncAutomationScheduler();

  // Frontend mounting (Vite middleware in dev, dist/ in prod)
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BM NEWS full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BM NEWS server:', err);
  process.exit(1);
});
