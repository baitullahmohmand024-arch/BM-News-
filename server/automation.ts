import crypto from 'crypto';
import {
  addLog,
  db,
  getAutomationSettings,
  getDashboardStats,
  listBrandRefs,
  listStories,
  saveAutomationSettings,
} from './db.ts';
import { runGlobalNewsDiscovery } from './discovery.ts';
import { generateFacebookPostContent } from './gemini.ts';
import { getMetaConnectionStatus, publishPostToFacebook } from './meta.ts';

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let cycleRunning = false;

function isWithinQuietHours(startHHMM: string, endHHMM: string): boolean {
  const parseMin = (v: string) => {
    const [h, m] = v.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : -1;
  };
  const start = parseMin(startHHMM);
  const end = parseMin(endHHMM);
  if (start < 0 || end < 0 || start === end) return false;
  const now = new Date();
  const cur = now.getUTCHours() * 60 + now.getUTCMinutes();
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

export interface AutomationCycleSummary {
  trigger: string;
  skipped?: boolean;
  reason?: string;
  discovery?: Awaited<ReturnType<typeof runGlobalNewsDiscovery>>;
  autoDraftedPostId?: string | null;
  autoPublishedPostId?: string | null;
  publishError?: string | null;
  durationMs: number;
}

export async function runAutomationCycle(trigger = 'manual'): Promise<AutomationCycleSummary> {
  if (cycleRunning) {
    return {
      trigger,
      skipped: true,
      reason: 'An automation cycle is already running.',
      durationMs: 0,
    };
  }

  cycleRunning = true;
  const startMs = Date.now();
  const settings = getAutomationSettings();

  try {
    addLog({
      stage: 'system',
      level: 'info',
      message: `Automation cycle started (trigger: ${trigger}).`,
    });

    // Step 1-3: Discover, deduplicate, and transparently score global stories
    const discovery = await runGlobalNewsDiscovery({
      useSearchGrounding: settings.useSearchGrounding,
      enrichWithAi: true,
      categories: settings.categories,
      regions: settings.regions,
    });

    let autoDraftedPostId: string | null = null;
    let autoPublishedPostId: string | null = null;
    let publishError: string | null = null;

    // Step 4: Select top eligible story above minTrendScore that hasn't been drafted/published yet
    const quiet = isWithinQuietHours(settings.quietHoursStart, settings.quietHoursEnd);
    const stats = getDashboardStats();
    const canGenerateMoreToday = stats.publishedToday < settings.maxPostsPerDay;

    const topNew = listStories({ status: 'new', sort: 'score', limit: 15 }).find(
      (s) =>
        s.trendScore >= settings.minTrendScore &&
        (settings.categories.length === 0 || settings.categories.includes(s.category))
    );

    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );

    if (topNew && canGenerateMoreToday && hasGeminiKey) {
      const existingByHash = db
        .prepare('SELECT id FROM posts WHERE story_hash = ? LIMIT 1')
        .get(topNew.storyHash) as { id: string } | undefined;

      if (!existingByHash) {
        const defaultRef = listBrandRefs().find((r) => r.isDefault) || null;
        try {
          const generated = await generateFacebookPostContent(
            topNew,
            defaultRef,
            settings.defaultLanguage,
            'authoritative'
          );
          const postId = crypto.randomUUID();
          const nowIso = new Date().toISOString();
          const initialStatus = settings.publishMode === 'full_auto' ? 'queued' : 'queued';

          db.prepare(`
            INSERT INTO posts (
              id, story_id, story_hash, headline, subheadline, caption, summary,
              hashtags_json, source_attribution, source_url, aspect_ratio, template_preset,
              style_ref_id, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1:1', ?, ?, ?, ?, ?)
          `).run(
            postId,
            topNew.id,
            topNew.storyHash,
            generated.headline,
            generated.subheadline,
            generated.caption,
            generated.summary,
            JSON.stringify(generated.hashtags),
            topNew.sourceName,
            topNew.sourceUrl,
            defaultRef?.layoutType || 'editorial-feature',
            defaultRef?.id || null,
            initialStatus,
            nowIso,
            nowIso
          );

          db.prepare("UPDATE stories SET status = 'queued' WHERE id = ?").run(topNew.id);
          autoDraftedPostId = postId;

          addLog({
            stage: 'generation',
            level: 'info',
            message: `Auto-generated & queued post for "${generated.headline}" (Trend Score: ${topNew.trendScore}).`,
          });

          // Step 5: Automatic Facebook Publishing if full_auto, outside quiet hours, and Meta connected
          if (settings.publishMode === 'full_auto' && !quiet) {
            const meta = getMetaConnectionStatus();
            if (meta.connected) {
              try {
                const published = await publishPostToFacebook(postId);
                autoPublishedPostId = published.fbPostId || published.id;
              } catch (pubErr) {
                publishError = pubErr instanceof Error ? pubErr.message : String(pubErr);
              }
            } else {
              addLog({
                stage: 'publish',
                level: 'warning',
                message: 'Full-auto publish skipped because no Facebook Page is connected. Post kept in queue.',
              });
            }
          }
        } catch (aiErr) {
          addLog({
            stage: 'generation',
            level: 'error',
            message: `AI auto-draft failed for "${topNew.title}".`,
            details: aiErr instanceof Error ? aiErr.message : String(aiErr),
          });
        }
      }
    }

    const nowIso = new Date().toISOString();
    const nextIso = settings.enabled
      ? new Date(Date.now() + Math.max(10, settings.intervalMinutes) * 60 * 1000).toISOString()
      : null;

    saveAutomationSettings({ lastRunAt: nowIso, nextRunAt: nextIso });

    return {
      trigger,
      discovery,
      autoDraftedPostId,
      autoPublishedPostId,
      publishError,
      durationMs: Date.now() - startMs,
    };
  } finally {
    cycleRunning = false;
  }
}

export function syncAutomationScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  const settings = getAutomationSettings();
  if (!settings.enabled) return;

  const intervalMs = Math.max(10, Math.min(1440, settings.intervalMinutes)) * 60 * 1000;
  saveAutomationSettings({ nextRunAt: new Date(Date.now() + intervalMs).toISOString() });

  schedulerTimer = setInterval(() => {
    void runAutomationCycle('scheduled_interval').catch((err) => {
      addLog({
        stage: 'system',
        level: 'error',
        message: 'Scheduled automation interval failed.',
        details: err instanceof Error ? err.message : String(err),
      });
    });
  }, intervalMs);
}
