import type {
  AspectRatio,
  AutomationLog,
  AutomationSettings,
  BrandReference,
  DashboardStats,
  MetaConnection,
  NewsSource,
  NewsStory,
  SocialPost,
  StoryStatus,
  TemplatePreset,
} from '../types/news';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const resp = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    credentials: 'include',
  });
  const text = await resp.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `HTTP ${resp.status}` };
  }
  if (!resp.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  getDashboard: () =>
    request<{
      stats: DashboardStats;
      topStories: NewsStory[];
      recentLogs: AutomationLog[];
      settings: AutomationSettings;
      meta: MetaConnection;
    }>('/api/dashboard'),

  getStories: (params?: {
    search?: string;
    region?: string;
    category?: string;
    language?: string;
    status?: string;
    sort?: 'score' | 'latest' | 'sources';
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.region && params.region !== 'All') qs.set('region', params.region);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.language && params.language !== 'All') qs.set('language', params.language);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return request<{ stories: NewsStory[] }>(`/api/stories${q ? `?${q}` : ''}`);
  },

  runDiscovery: (body?: { useSearchGrounding?: boolean; enrichWithAi?: boolean }) =>
    request<{
      fetchedTotal: number;
      newStoriesAdded: number;
      clustersMerged: number;
      duplicatesSkipped: number;
      sourcesSucceeded: number;
      sourcesFailed: number;
      searchGroundedCount: number;
      durationMs: number;
      errors: string[];
    }>('/api/news/discover', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),

  updateStoryStatus: (id: string, status: StoryStatus) =>
    request<{ story: NewsStory }>(`/api/stories/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getSources: () => request<{ sources: NewsSource[] }>('/api/sources'),

  addSource: (body: {
    name: string;
    url: string;
    region: string;
    country: string;
    language: string;
    category: string;
    tier: number;
  }) =>
    request<{ sources: NewsSource[] }>('/api/sources', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  toggleSource: (id: string, enabled: boolean) =>
    request<{ sources: NewsSource[] }>(`/api/sources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  deleteSource: (id: string) =>
    request<{ sources: NewsSource[] }>(`/api/sources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  generatePost: (body: {
    storyId?: string;
    customTitle?: string;
    customSummary?: string;
    customSourceName?: string;
    customSourceUrl?: string;
    category?: string;
    region?: string;
    styleRefId?: string | null;
    language?: string;
    tone?: string;
  }) =>
    request<{
      generated: {
        headline: string;
        subheadline: string;
        summary: string;
        caption: string;
        hashtags: string[];
        visualPrompt: string;
      };
    }>('/api/ai/generate-post', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  generateGraphic: (body: {
    prompt: string;
    aspectRatio: AspectRatio;
    styleRefId?: string | null;
  }) =>
    request<{ imageDataUrl: string }>('/api/ai/generate-graphic', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getBrandRefs: () => request<{ brandRefs: BrandReference[] }>('/api/brand-refs'),

  analyzeBrandRef: (body: { name: string; imageDataUrl: string; setAsDefault?: boolean }) =>
    request<{ brandRefs: BrandReference[]; createdId: string }>('/api/brand-refs/analyze', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateBrandRef: (
    id: string,
    body: Partial<
      Pick<
        BrandReference,
        | 'name'
        | 'layoutType'
        | 'primaryColor'
        | 'accentColor'
        | 'backgroundColor'
        | 'textColor'
        | 'isDefault'
      >
    >
  ) =>
    request<{ brandRefs: BrandReference[] }>(`/api/brand-refs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteBrandRef: (id: string) =>
    request<{ brandRefs: BrandReference[] }>(`/api/brand-refs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPosts: (status?: string) =>
    request<{ posts: SocialPost[] }>(
      `/api/posts${status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''}`
    ),

  savePost: (body: {
    id?: string;
    storyId?: string | null;
    storyHash?: string;
    headline: string;
    subheadline: string;
    caption: string;
    summary: string;
    hashtags: string[];
    sourceAttribution: string;
    sourceUrl: string;
    aspectRatio: AspectRatio;
    templatePreset: TemplatePreset;
    styleRefId?: string | null;
    graphicDataUrl?: string | null;
    status: 'draft' | 'queued';
    scheduledFor?: string | null;
  }) =>
    request<{ post: SocialPost }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deletePost: (id: string) =>
    request<{ ok: boolean }>(`/api/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getMetaStatus: () => request<{ meta: MetaConnection }>('/api/meta/status'),

  getMetaAuthUrl: () => request<{ url: string }>('/api/meta/auth-url'),

  verifyMeta: () =>
    request<{ meta: MetaConnection }>('/api/meta/verify', {
      method: 'POST',
    }),

  selectMetaPage: (pageId: string) =>
    request<{ meta: MetaConnection }>('/api/meta/select-page', {
      method: 'POST',
      body: JSON.stringify({ pageId }),
    }),

  disconnectMeta: () =>
    request<{ meta: MetaConnection }>('/api/meta/disconnect', {
      method: 'POST',
    }),

  publishPost: (postId: string, graphicDataUrl?: string | null) =>
    request<{ post: SocialPost }>(`/api/meta/publish/${encodeURIComponent(postId)}`, {
      method: 'POST',
      body: JSON.stringify({ graphicDataUrl: graphicDataUrl ?? null }),
    }),

  getAutomationSettings: () =>
    request<{ settings: AutomationSettings }>('/api/automation/settings'),

  updateAutomationSettings: (body: Partial<AutomationSettings>) =>
    request<{ settings: AutomationSettings }>('/api/automation/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  runAutomationCycle: () =>
    request<{
      summary: {
        trigger: string;
        skipped?: boolean;
        reason?: string;
        autoDraftedPostId?: string | null;
        autoPublishedPostId?: string | null;
        publishError?: string | null;
        durationMs: number;
      };
    }>('/api/automation/run', {
      method: 'POST',
      body: JSON.stringify({ source: 'manual_ui' }),
    }),

  getLogs: (level?: string, limit = 100) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (level && level !== 'all') qs.set('level', level);
    return request<{ logs: AutomationLog[] }>(`/api/logs?${qs.toString()}`);
  },
};

export function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
