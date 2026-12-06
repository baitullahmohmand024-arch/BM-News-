import {
  Download,
  ImagePlus,
  Loader2,
  Save,
  Send,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { renderBmNewsGraphic } from '../../lib/canvasRenderer';
import type {
  AspectRatio,
  BrandReference,
  MetaConnection,
  NewsStory,
  TemplatePreset,
} from '../../types/news';

interface PostStudioScreenProps {
  stories: NewsStory[];
  brandRefs: BrandReference[];
  initialStory: NewsStory | null;
  meta: MetaConnection | null;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onPostSaved: () => void;
}

const PRESETS: { id: TemplatePreset; label: string }[] = [
  { id: 'editorial-feature', label: 'Editorial Feature' },
  { id: 'breaking-wire', label: 'Breaking Wire' },
  { id: 'broadcast-split', label: 'Broadcast Split' },
  { id: 'quote-card', label: 'Quote Card' },
];

const RATIOS: { id: AspectRatio; label: string }[] = [
  { id: '1:1', label: '1:1 Square' },
  { id: '4:5', label: '4:5 Feed Portrait' },
  { id: '16:9', label: '16:9 Landscape' },
];

export function PostStudioScreen({
  stories,
  brandRefs,
  initialStory,
  meta,
  onNotify,
  onPostSaved,
}: PostStudioScreenProps) {
  const defaultRef = brandRefs.find((r) => r.isDefault) || brandRefs[0] || null;

  const [selectedStoryId, setSelectedStoryId] = useState<string>(initialStory?.id || '');
  const [headline, setHeadline] = useState(initialStory?.title || '');
  const [subheadline, setSubheadline] = useState(
    initialStory?.summary ? initialStory.summary.slice(0, 120) : ''
  );
  const [summary, setSummary] = useState(initialStory?.summary || '');
  const [caption, setCaption] = useState(
    initialStory
      ? `${initialStory.summary}\n\nSource: ${initialStory.sourceName}`
      : ''
  );
  const [hashtagsText, setHashtagsText] = useState(
    initialStory
      ? `#BMNews #${initialStory.category.replace(/\s+/g, '')} #GlobalNews`
      : '#BMNews #GlobalNews'
  );
  const [category, setCategory] = useState(initialStory?.category || 'World');
  const [region, setRegion] = useState(initialStory?.region || 'Global');
  const [sourceAttribution, setSourceAttribution] = useState(initialStory?.sourceName || '');
  const [sourceUrl, setSourceUrl] = useState(initialStory?.sourceUrl || '');
  const [storyHash, setStoryHash] = useState(initialStory?.storyHash || '');

  const [language, setLanguage] = useState('English');
  const [tone, setTone] = useState('authoritative');
  const [styleRefId, setStyleRefId] = useState<string>(defaultRef?.id || '');
  const [templatePreset, setTemplatePreset] = useState<TemplatePreset>(
    defaultRef?.layoutType || 'editorial-feature'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  const [visualPrompt, setVisualPrompt] = useState('');
  const [backdropUrl, setBackdropUrl] = useState<string | null>(null);
  const [renderedDataUrl, setRenderedDataUrl] = useState<string>('');
  const [savedPostId, setSavedPostId] = useState<string | undefined>(undefined);

  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [aiImageNotice, setAiImageNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialStory) {
      setSelectedStoryId(initialStory.id);
      setHeadline(initialStory.title);
      setSubheadline(initialStory.summary.slice(0, 120));
      setSummary(initialStory.summary);
      setCaption(`${initialStory.summary}\n\nSource: ${initialStory.sourceName}`);
      setHashtagsText(`#BMNews #${initialStory.category.replace(/\s+/g, '')} #WorldNews`);
      setCategory(initialStory.category);
      setRegion(initialStory.region);
      setSourceAttribution(initialStory.sourceName);
      setSourceUrl(initialStory.sourceUrl);
      setStoryHash(initialStory.storyHash);
      setSavedPostId(undefined);
      setBackdropUrl(null);
      setAiImageNotice(null);
    }
  }, [initialStory]);

  const activeStyleRef = brandRefs.find((r) => r.id === styleRefId) || defaultRef;

  // Live re-render of the HTML5 Canvas broadcast graphic whenever content or style changes
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!canvasRef.current) return;
      const dataUrl = await renderBmNewsGraphic(canvasRef.current, {
        headline,
        subheadline,
        category,
        region,
        sourceAttribution,
        aspectRatio,
        templatePreset,
        styleRef: activeStyleRef,
        backdropUrl,
      });
      if (!cancelled && dataUrl) {
        setRenderedDataUrl(dataUrl);
      }
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    headline,
    subheadline,
    category,
    region,
    sourceAttribution,
    aspectRatio,
    templatePreset,
    activeStyleRef,
    backdropUrl,
  ]);

  const handleStoryPick = (id: string) => {
    setSelectedStoryId(id);
    const s = stories.find((st) => st.id === id);
    if (!s) return;
    setHeadline(s.title);
    setSubheadline(s.summary.slice(0, 120));
    setSummary(s.summary);
    setCaption(`${s.summary}\n\nSource: ${s.sourceName}`);
    setHashtagsText(`#BMNews #${s.category.replace(/\s+/g, '')} #WorldNews`);
    setCategory(s.category);
    setRegion(s.region);
    setSourceAttribution(s.sourceName);
    setSourceUrl(s.sourceUrl);
    setStoryHash(s.storyHash);
    setSavedPostId(undefined);
    setVisualPrompt('');
  };

  const handleStylePick = (id: string) => {
    setStyleRefId(id);
    const ref = brandRefs.find((r) => r.id === id);
    if (ref) setTemplatePreset(ref.layoutType);
  };

  const handleGenerateAiCopy = async () => {
    if (!selectedStoryId && !headline.trim()) {
      onNotify('error', 'Select a news story or enter a headline first.');
      return;
    }
    setGeneratingCopy(true);
    try {
      const { generated } = await api.generatePost({
        storyId: selectedStoryId || undefined,
        customTitle: headline,
        customSummary: summary || subheadline,
        customSourceName: sourceAttribution,
        customSourceUrl: sourceUrl,
        category,
        region,
        styleRefId: activeStyleRef?.id || null,
        language,
        tone,
      });
      setHeadline(generated.headline);
      setSubheadline(generated.subheadline);
      setSummary(generated.summary);
      setCaption(generated.caption);
      setHashtagsText(generated.hashtags.join(' '));
      setVisualPrompt(generated.visualPrompt);
      onNotify('success', 'AI generated original headline, caption, hashtags, and visual prompt.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to generate AI post.');
    } finally {
      setGeneratingCopy(false);
    }
  };

  const handleGenerateAiBackdrop = async () => {
    const promptToUse =
      visualPrompt.trim() ||
      `Editorial international broadcast news photography background representing: ${headline}. Category: ${category}. Deep navy and muted gold atmosphere, no text.`;
    setGeneratingImage(true);
    setAiImageNotice(null);
    try {
      const { imageDataUrl } = await api.generateGraphic({
        prompt: promptToUse,
        aspectRatio,
        styleRefId: activeStyleRef?.id || null,
      });
      setBackdropUrl(imageDataUrl);
      onNotify('success', 'Generated original AI editorial backdrop from your style reference.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI image generation failed.';
      setAiImageNotice(msg);
      onNotify('error', msg);
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleUploadBackdrop = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBackdropUrl(reader.result);
        onNotify('info', 'Custom backdrop image applied to BM NEWS graphic.');
      }
    };
    reader.readAsDataURL(file);
  };

  const parsedHashtags = hashtagsText
    .split(/[\s,]+/)
    .map((h) => h.trim())
    .filter(Boolean)
    .map((h) => (h.startsWith('#') ? h : `#${h}`));

  const persistPost = async (status: 'draft' | 'queued') => {
    if (!headline.trim() || !caption.trim()) {
      onNotify('error', 'Headline and Facebook caption are required.');
      return null;
    }
    setSaving(true);
    try {
      const { post } = await api.savePost({
        id: savedPostId,
        storyId: selectedStoryId || null,
        storyHash: storyHash || undefined,
        headline: headline.trim(),
        subheadline: subheadline.trim(),
        caption: caption.trim(),
        summary: summary.trim(),
        hashtags: parsedHashtags,
        sourceAttribution: sourceAttribution.trim(),
        sourceUrl: sourceUrl.trim(),
        aspectRatio,
        templatePreset,
        styleRefId: activeStyleRef?.id || null,
        graphicDataUrl: renderedDataUrl || null,
        status,
      });
      setSavedPostId(post.id);
      onPostSaved();
      onNotify(
        'success',
        status === 'queued'
          ? 'Post and rendered PNG graphic added to Publishing Queue.'
          : 'Draft saved.'
      );
      return post;
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save post.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNow = async () => {
    setPublishing(true);
    try {
      const saved = await persistPost('queued');
      if (!saved) return;
      const { post } = await api.publishPost(saved.id, renderedDataUrl || null);
      onPostSaved();
      onNotify('success', `Published to Facebook Page! Meta Post ID: ${post.fbPostId || 'confirmed'}.`);
    } catch (err) {
      onPostSaved();
      onNotify('error', err instanceof Error ? err.message : 'Facebook publishing failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadPng = () => {
    if (!renderedDataUrl) return;
    const a = document.createElement('a');
    a.href = renderedDataUrl;
    a.download = `bm-news-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            AI Post &amp; Graphic Studio
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Generate original copyright-safe Facebook copy and branded BM NEWS graphics using your uploaded visual references.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateAiCopy}
          disabled={generatingCopy}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          {generatingCopy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{generatingCopy ? 'Generating with Gemini…' : 'Generate Complete AI Post'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Copy & Story Controls */}
        <div className="xl:col-span-6 p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Source Story from Wire
            </label>
            <select
              value={selectedStoryId}
              onChange={(e) => handleStoryPick(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="">— Custom / Manual Story —</option>
              {stories.slice(0, 60).map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.trendScore}] {s.title.slice(0, 90)} ({s.sourceName})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Output Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Pashto">Pashto</option>
                <option value="Arabic">Arabic</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Editorial Tone
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="authoritative">Authoritative Broadcast</option>
                <option value="breaking">Urgent Breaking Alert</option>
                <option value="analytical">In-Depth Analytical</option>
                <option value="engaging">Conversational Social</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Graphic Card Headline
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Compelling news graphic headline…"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Supporting Subheadline (Card Deck)
            </label>
            <input
              type="text"
              value={subheadline}
              onChange={(e) => setSubheadline(e.target.value)}
              placeholder="Short context line below the main headline…"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Region
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Source Credit
              </label>
              <input
                type="text"
                value={sourceAttribution}
                onChange={(e) => setSourceAttribution(e.target.value)}
                placeholder="e.g. BBC News"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Facebook Post Description / Caption
            </label>
            <textarea
              rows={6}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write or generate the Facebook post description…"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37] leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Hashtags
            </label>
            <input
              type="text"
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-[#1E2D4A] flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void persistPost('draft')}
              disabled={saving || publishing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#2A3B5E] text-slate-800 dark:text-slate-100 hover:border-[#D4AF37] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              onClick={() => void persistPost('queued')}
              disabled={saving || publishing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-[#1E2D4A] dark:text-[#E5C65C] hover:opacity-90 cursor-pointer"
            >
              <span>Add to Queue</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePublishNow()}
              disabled={saving || publishing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#D4AF37] text-[#070D19] hover:bg-[#E5C65C] disabled:opacity-60 cursor-pointer ml-auto"
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{publishing ? 'Publishing…' : 'Publish to Facebook'}</span>
            </button>
          </div>
          {!meta?.connected && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Facebook Page is not yet connected. You can save drafts, queue posts, and download PNGs now, or link your Page in Facebook Connection.
            </p>
          )}
        </div>

        {/* Right Column: Live Graphic Preview & Style Controls */}
        <div className="xl:col-span-6 p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
              BM NEWS Broadcast Graphic
            </h2>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!renderedDataUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#2A3B5E] text-slate-800 dark:text-slate-100 hover:border-[#D4AF37] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>
          </div>

          {/* Style Reference + Layout Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Uploaded Style Reference
              </label>
              <select
                value={styleRefId}
                onChange={(e) => handleStylePick(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                {brandRefs.map((ref) => (
                  <option key={ref.id} value={ref.id}>
                    {ref.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Layout Template
              </label>
              <select
                value={templatePreset}
                onChange={(e) => setTemplatePreset(e.target.value as TemplatePreset)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Aspect Ratio
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                {RATIOS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Canvas Preview Frame */}
          <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#1E2D4A] bg-[#070D19] flex items-center justify-center p-2">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[520px] w-auto h-auto rounded-sm"
            />
          </div>

          {/* Backdrop Photo / Optional AI Image Generation */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#1E2D4A]">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Editorial Backdrop Prompt (Original AI Graphic or Upload)
            </label>
            <textarea
              rows={2}
              value={visualPrompt}
              onChange={(e) => setVisualPrompt(e.target.value)}
              placeholder="Describe the original editorial backdrop matching your BM NEWS style reference…"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateAiBackdrop()}
                disabled={generatingImage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D4AF37]/60 text-[#9A7B1C] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-60 cursor-pointer"
              >
                {generatingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                <span>{generatingImage ? 'Generating AI Visual…' : 'Generate AI Backdrop'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadBackdrop(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E2D4A] text-slate-700 dark:text-slate-300 hover:border-[#D4AF37] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
              </button>

              {backdropUrl && (
                <button
                  type="button"
                  onClick={() => setBackdropUrl(null)}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-500 cursor-pointer ml-auto"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Reset to Default</span>
                </button>
              )}
            </div>

            {aiImageNotice && (
              <p className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed pt-1">
                {aiImageNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
