export type ScreenId =
  | 'dashboard'
  | 'global-news'
  | 'trending'
  | 'analysis'
  | 'post-studio'
  | 'brand-refs'
  | 'facebook'
  | 'history'
  | 'settings';

export type StoryStatus = 'new' | 'drafted' | 'queued' | 'published' | 'dismissed';
export type PostStatus = 'draft' | 'queued' | 'publishing' | 'published' | 'failed';
export type AspectRatio = '1:1' | '4:5' | '16:9';
export type TemplatePreset = 'breaking-wire' | 'editorial-feature' | 'broadcast-split' | 'quote-card';
export type PublishMode = 'semi_auto' | 'full_auto';

export interface ScoreBreakdown {
  freshness: number;     // 0-30 computed from verified publishedAt age
  coverage: number;      // 0-30 computed from distinct publisher count
  reliability: number;   // 0-20 computed from verified publisher tier
  prominence: number;    // 0-20 computed from top-wire & live search grounding presence
  ageHours: number;
  searchGrounded: boolean;
  socialMetricsAvailable: boolean;
}

export interface RelatedSource {
  name: string;
  url: string;
  publishedAt?: string;
}

export interface NewsStory {
  id: string;
  storyHash: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  sourceTier: number;
  relatedSources: RelatedSource[];
  sourceCount: number;
  country: string;
  region: string;
  language: string;
  category: string;
  publishedAt: string;
  discoveredAt: string;
  trendScore: number;
  scoreBreakdown: ScoreBreakdown;
  whyAttractive: string;
  status: StoryStatus;
  imageUrl?: string | null;
}

export interface SocialPost {
  id: string;
  storyId: string | null;
  storyHash: string;
  headline: string;
  subheadline: string;
  caption: string;
  summary: string;
  hashtags: string[];
  sourceAttribution: string;
  sourceUrl: string;
  aspectRatio: AspectRatio;
  templatePreset: TemplatePreset;
  styleRefId: string | null;
  graphicDataUrl?: string | null;
  status: PostStatus;
  scheduledFor?: string | null;
  fbPostId?: string | null;
  fbPermalink?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
}

export interface BrandReference {
  id: string;
  name: string;
  layoutType: TemplatePreset;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  typographyStyle: string;
  compositionNotes: string;
  extractedPromptBrief: string;
  previewImageDataUrl?: string | null;
  isDefault: boolean;
  createdAt: string;
}

export interface NewsSource {
  id: string;
  name: string;
  url: string;
  region: string;
  country: string;
  language: string;
  category: string;
  tier: number;
  enabled: boolean;
  lastFetchedAt?: string | null;
  lastError?: string | null;
}

export interface AutomationSettings {
  enabled: boolean;
  intervalMinutes: number;
  publishMode: PublishMode;
  minTrendScore: number;
  maxPostsPerDay: number;
  useSearchGrounding: boolean;
  defaultLanguage: string;
  regions: string[];
  categories: string[];
  quietHoursStart: string;
  quietHoursEnd: string;
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  updatedAt: string;
}

export interface MetaPageOption {
  id: string;
  name: string;
  category?: string;
}

export interface MetaConnection {
  connected: boolean;
  source: 'oauth' | 'env' | 'none';
  oauthConfigured: boolean;
  pageId?: string | null;
  pageName?: string | null;
  pageCategory?: string | null;
  pageLink?: string | null;
  followersCount?: number | null;
  tokenExpiresAt?: string | null;
  tokenStatus: 'valid' | 'expiring_soon' | 'expired' | 'unconfigured' | 'error';
  lastVerifiedAt?: string | null;
  lastError?: string | null;
  availablePages?: MetaPageOption[];
  devCallbackUrl: string;
  sharedCallbackUrl: string;
}

export interface AutomationLog {
  id: string;
  timestamp: string;
  stage: 'discovery' | 'analysis' | 'generation' | 'publish' | 'system';
  level: 'info' | 'warning' | 'error';
  message: string;
  details?: string | null;
  storiesFound?: number;
  duplicatesSkipped?: number;
  durationMs?: number;
}

export interface DashboardStats {
  totalStories: number;
  storiesLast24h: number;
  duplicatesFiltered: number;
  avgTrendScore: number;
  queuedPosts: number;
  publishedPosts: number;
  publishedToday: number;
  failedPosts: number;
  activeSources: number;
  brandRefsCount: number;
  byCategory: { name: string; count: number; avgScore: number }[];
  byRegion: { name: string; count: number; avgScore: number }[];
  scoreDistribution: { bucket: string; count: number }[];
}
