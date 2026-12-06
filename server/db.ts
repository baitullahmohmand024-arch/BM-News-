import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AutomationLog,
  AutomationSettings,
  BrandReference,
  DashboardStats,
  NewsSource,
  NewsStory,
  PostStatus,
  SocialPost,
  StoryStatus,
} from '../src/types/news.ts';

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/bmnews.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    region TEXT NOT NULL,
    country TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'English',
    category TEXT NOT NULL,
    tier INTEGER NOT NULL DEFAULT 2,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_fetched_at TEXT,
    last_error TEXT
  );

  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY,
    story_hash TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_url TEXT NOT NULL,
    source_tier INTEGER NOT NULL DEFAULT 2,
    related_sources_json TEXT NOT NULL DEFAULT '[]',
    source_count INTEGER NOT NULL DEFAULT 1,
    country TEXT NOT NULL DEFAULT 'Global',
    region TEXT NOT NULL DEFAULT 'Global',
    language TEXT NOT NULL DEFAULT 'English',
    category TEXT NOT NULL DEFAULT 'World',
    published_at TEXT NOT NULL,
    discovered_at TEXT NOT NULL,
    trend_score INTEGER NOT NULL DEFAULT 0,
    score_breakdown_json TEXT NOT NULL,
    why_attractive TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    image_url TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_stories_score ON stories(trend_score DESC);
  CREATE INDEX IF NOT EXISTS idx_stories_published ON stories(published_at DESC);
  CREATE INDEX IF NOT EXISTS idx_stories_status ON stories(status);

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    story_id TEXT,
    story_hash TEXT NOT NULL,
    headline TEXT NOT NULL,
    subheadline TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    hashtags_json TEXT NOT NULL DEFAULT '[]',
    source_attribution TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    aspect_ratio TEXT NOT NULL DEFAULT '1:1',
    template_preset TEXT NOT NULL DEFAULT 'editorial-feature',
    style_ref_id TEXT,
    graphic_data_url TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    scheduled_for TEXT,
    fb_post_id TEXT,
    fb_permalink TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    published_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_posts_hash_status ON posts(story_hash, status);
  CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);

  CREATE TABLE IF NOT EXISTS brand_refs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    layout_type TEXT NOT NULL DEFAULT 'editorial-feature',
    primary_color TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    background_color TEXT NOT NULL,
    text_color TEXT NOT NULL,
    typography_style TEXT NOT NULL,
    composition_notes TEXT NOT NULL,
    extracted_prompt_brief TEXT NOT NULL,
    preview_image_data_url TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS meta_connection (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    page_id TEXT,
    page_name TEXT,
    page_category TEXT,
    page_link TEXT,
    page_access_token TEXT,
    user_access_token TEXT,
    followers_count INTEGER,
    token_expires_at TEXT,
    available_pages_json TEXT NOT NULL DEFAULT '[]',
    last_verified_at TEXT,
    last_error TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    stage TEXT NOT NULL,
    level TEXT NOT NULL,
    message TEXT NOT NULL,
    details TEXT,
    stories_found INTEGER DEFAULT 0,
    duplicates_skipped INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_logs_ts ON logs(timestamp DESC);
`);

// Seed verified international & regional public RSS feeds (no fake stories!)
const DEFAULT_SOURCES: Omit<NewsSource, 'lastFetchedAt' | 'lastError'>[] = [
  {
    id: 'bbc-world',
    name: 'BBC News World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    region: 'Global',
    country: 'United Kingdom',
    language: 'English',
    category: 'World',
    tier: 1,
    enabled: true,
  },
  {
    id: 'bbc-business',
    name: 'BBC Business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    region: 'Global',
    country: 'United Kingdom',
    language: 'English',
    category: 'Business',
    tier: 1,
    enabled: true,
  },
  {
    id: 'bbc-tech',
    name: 'BBC Technology',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    region: 'Global',
    country: 'United Kingdom',
    language: 'English',
    category: 'Technology',
    tier: 1,
    enabled: true,
  },
  {
    id: 'aljazeera-all',
    name: 'Al Jazeera English',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    region: 'Middle East',
    country: 'Qatar',
    language: 'English',
    category: 'World',
    tier: 1,
    enabled: true,
  },
  {
    id: 'npr-world',
    name: 'NPR World',
    url: 'https://feeds.npr.org/1004/rss.xml',
    region: 'Americas',
    country: 'United States',
    language: 'English',
    category: 'World',
    tier: 1,
    enabled: true,
  },
  {
    id: 'guardian-world',
    name: 'The Guardian World',
    url: 'https://www.theguardian.com/world/rss',
    region: 'Europe',
    country: 'United Kingdom',
    language: 'English',
    category: 'World',
    tier: 1,
    enabled: true,
  },
  {
    id: 'guardian-science',
    name: 'The Guardian Science',
    url: 'https://www.theguardian.com/science/rss',
    region: 'Global',
    country: 'United Kingdom',
    language: 'English',
    category: 'Science',
    tier: 1,
    enabled: true,
  },
  {
    id: 'dw-world',
    name: 'Deutsche Welle',
    url: 'https://rss.dw.com/rdf/rss-en-world',
    region: 'Europe',
    country: 'Germany',
    language: 'English',
    category: 'Politics',
    tier: 1,
    enabled: true,
  },
  {
    id: 'france24-en',
    name: 'France 24',
    url: 'https://www.france24.com/en/rss',
    region: 'Europe',
    country: 'France',
    language: 'English',
    category: 'World',
    tier: 1,
    enabled: true,
  },
  {
    id: 'techcrunch',
    name: 'TechCrunch',
    url: 'https://techcrunch.com/feed/',
    region: 'Americas',
    country: 'United States',
    language: 'English',
    category: 'Technology',
    tier: 2,
    enabled: true,
  },
  {
    id: 'cnbc-world',
    name: 'CNBC World',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362',
    region: 'Global',
    country: 'United States',
    language: 'English',
    category: 'Business',
    tier: 2,
    enabled: true,
  },
  {
    id: 'dawn-pk',
    name: 'Dawn News',
    url: 'https://www.dawn.com/feeds/home',
    region: 'Asia',
    country: 'Pakistan',
    language: 'English',
    category: 'World',
    tier: 2,
    enabled: true,
  },
  {
    id: 'arab-news',
    name: 'Arab News',
    url: 'https://www.arabnews.com/rss.xml',
    region: 'Middle East',
    country: 'Saudi Arabia',
    language: 'English',
    category: 'World',
    tier: 2,
    enabled: true,
  },
  {
    id: 'bbc-sport',
    name: 'BBC Sport',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
    region: 'Global',
    country: 'United Kingdom',
    language: 'English',
    category: 'Sports',
    tier: 1,
    enabled: true,
  },
];

const sourceCountRow = db.prepare('SELECT COUNT(*) as count FROM sources').get() as { count: number };
if (sourceCountRow.count === 0) {
  const insertSource = db.prepare(`
    INSERT OR IGNORE INTO sources (id, name, url, region, country, language, category, tier, enabled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction(() => {
    for (const s of DEFAULT_SOURCES) {
      insertSource.run(s.id, s.name, s.url, s.region, s.country, s.language, s.category, s.tier, s.enabled ? 1 : 0);
    }
  });
  tx();
}

// Seed default BM NEWS Midnight Navy & Gold brand reference template
const brandCountRow = db.prepare('SELECT COUNT(*) as count FROM brand_refs').get() as { count: number };
if (brandCountRow.count === 0) {
  db.prepare(`
    INSERT INTO brand_refs (
      id, name, layout_type, primary_color, accent_color, background_color, text_color,
      typography_style, composition_notes, extracted_prompt_brief, preview_image_data_url, is_default, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'bm-default-midnight-gold',
    'BM NEWS Signature Midnight Gold',
    'editorial-feature',
    '#0E1729',
    '#D4AF37',
    '#070D19',
    '#F8FAFC',
    'Authoritative high-contrast serif headlines (Playfair Display) paired with crisp geometric sans metadata and hairline gold rules.',
    'Top masthead bar with BM NEWS wordmark and gold globe emblem. Generous dark negative space in the lower two-thirds with measured contrast scrim for balanced 3-line headline readability and clean source attribution footer.',
    'Luxury international broadcast news visual, deep midnight navy #070D19 tones, subtle brushed antique gold #D4AF37 rim accents, clean editorial photography aesthetic, atmospheric depth, dark lower third negative space for foreground text, strictly no embedded text or logos.',
    null,
    1,
    new Date().toISOString()
  );
}

// Default automation settings
export const DEFAULT_AUTOMATION_SETTINGS: AutomationSettings = {
  enabled: false,
  intervalMinutes: 60,
  publishMode: 'semi_auto',
  minTrendScore: 68,
  maxPostsPerDay: 6,
  useSearchGrounding: true,
  defaultLanguage: 'English',
  regions: ['Global', 'Americas', 'Europe', 'Middle East', 'Asia'],
  categories: ['World', 'Business', 'Technology', 'Science', 'Politics', 'Sports'],
  quietHoursStart: '00:00',
  quietHoursEnd: '05:00',
  lastRunAt: null,
  nextRunAt: null,
  updatedAt: new Date().toISOString(),
};

const existingSettings = db.prepare('SELECT value_json FROM settings WHERE key = ?').get('automation') as
  | { value_json: string }
  | undefined;
if (!existingSettings) {
  db.prepare('INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
    'automation',
    JSON.stringify(DEFAULT_AUTOMATION_SETTINGS),
    DEFAULT_AUTOMATION_SETTINGS.updatedAt
  );
}

export function getAutomationSettings(): AutomationSettings {
  const row = db.prepare('SELECT value_json FROM settings WHERE key = ?').get('automation') as
    | { value_json: string }
    | undefined;
  if (!row) return { ...DEFAULT_AUTOMATION_SETTINGS };
  try {
    return { ...DEFAULT_AUTOMATION_SETTINGS, ...JSON.parse(row.value_json) };
  } catch {
    return { ...DEFAULT_AUTOMATION_SETTINGS };
  }
}

export function saveAutomationSettings(partial: Partial<AutomationSettings>): AutomationSettings {
  const current = getAutomationSettings();
  const merged: AutomationSettings = {
    ...current,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  db.prepare(`
    INSERT INTO settings (key, value_json, updated_at)
    VALUES ('automation', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `).run(JSON.stringify(merged), merged.updatedAt);
  return merged;
}

export function addLog(entry: Omit<AutomationLog, 'id' | 'timestamp'>): AutomationLog {
  const log: AutomationLog = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.prepare(`
    INSERT INTO logs (id, timestamp, stage, level, message, details, stories_found, duplicates_skipped, duration_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    log.id,
    log.timestamp,
    log.stage,
    log.level,
    log.message,
    log.details ?? null,
    log.storiesFound ?? 0,
    log.duplicatesSkipped ?? 0,
    log.durationMs ?? 0
  );
  // Keep latest 500 logs to prevent unbounded disk growth
  db.prepare(`
    DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY timestamp DESC LIMIT 500)
  `).run();
  return log;
}

export function listLogs(limit = 100, level?: string): AutomationLog[] {
  const safeLimit = Math.min(Math.max(1, limit), 300);
  const rows =
    level && level !== 'all'
      ? (db
          .prepare('SELECT * FROM logs WHERE level = ? ORDER BY timestamp DESC LIMIT ?')
          .all(level, safeLimit) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM logs ORDER BY timestamp DESC LIMIT ?').all(safeLimit) as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: String(r.id),
    timestamp: String(r.timestamp),
    stage: r.stage as AutomationLog['stage'],
    level: r.level as AutomationLog['level'],
    message: String(r.message),
    details: r.details ? String(r.details) : null,
    storiesFound: Number(r.stories_found ?? 0),
    duplicatesSkipped: Number(r.duplicates_skipped ?? 0),
    durationMs: Number(r.duration_ms ?? 0),
  }));
}

export function mapStoryRow(r: Record<string, unknown>): NewsStory {
  return {
    id: String(r.id),
    storyHash: String(r.story_hash),
    title: String(r.title),
    summary: String(r.summary),
    sourceName: String(r.source_name),
    sourceUrl: String(r.source_url),
    sourceTier: Number(r.source_tier ?? 2),
    relatedSources: JSON.parse(String(r.related_sources_json || '[]')),
    sourceCount: Number(r.source_count ?? 1),
    country: String(r.country),
    region: String(r.region),
    language: String(r.language),
    category: String(r.category),
    publishedAt: String(r.published_at),
    discoveredAt: String(r.discovered_at),
    trendScore: Number(r.trend_score ?? 0),
    scoreBreakdown: JSON.parse(String(r.score_breakdown_json || '{}')),
    whyAttractive: String(r.why_attractive || ''),
    status: String(r.status) as StoryStatus,
    imageUrl: r.image_url ? String(r.image_url) : null,
  };
}

export function listStories(filters: {
  search?: string;
  region?: string;
  category?: string;
  language?: string;
  status?: string;
  sort?: 'score' | 'latest' | 'sources';
  limit?: number;
}): NewsStory[] {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.region && filters.region !== 'All') {
    where.push('region = ?');
    params.push(filters.region);
  }
  if (filters.category && filters.category !== 'All') {
    where.push('category = ?');
    params.push(filters.category);
  }
  if (filters.language && filters.language !== 'All') {
    where.push('language = ?');
    params.push(filters.language);
  }
  if (filters.status && filters.status !== 'all') {
    where.push('status = ?');
    params.push(filters.status);
  } else {
    where.push("status != 'dismissed'");
  }
  if (filters.search && filters.search.trim()) {
    where.push('(LOWER(title) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(source_name) LIKE ?)');
    const q = `%${filters.search.trim().toLowerCase()}%`;
    params.push(q, q, q);
  }

  let orderBy = 'trend_score DESC, published_at DESC';
  if (filters.sort === 'latest') orderBy = 'published_at DESC, trend_score DESC';
  if (filters.sort === 'sources') orderBy = 'source_count DESC, trend_score DESC';

  const safeLimit = Math.min(Math.max(1, filters.limit ?? 120), 300);
  const sql = `SELECT * FROM stories ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${orderBy} LIMIT ?`;
  params.push(safeLimit);

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(mapStoryRow);
}

export function getStoryById(id: string): NewsStory | null {
  const row = db.prepare('SELECT * FROM stories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? mapStoryRow(row) : null;
}

export function updateStoryStatus(id: string, status: StoryStatus): NewsStory | null {
  db.prepare('UPDATE stories SET status = ? WHERE id = ?').run(status, id);
  return getStoryById(id);
}

export function mapPostRow(r: Record<string, unknown>): SocialPost {
  return {
    id: String(r.id),
    storyId: r.story_id ? String(r.story_id) : null,
    storyHash: String(r.story_hash),
    headline: String(r.headline),
    subheadline: String(r.subheadline || ''),
    caption: String(r.caption),
    summary: String(r.summary || ''),
    hashtags: JSON.parse(String(r.hashtags_json || '[]')),
    sourceAttribution: String(r.source_attribution || ''),
    sourceUrl: String(r.source_url || ''),
    aspectRatio: String(r.aspect_ratio) as SocialPost['aspectRatio'],
    templatePreset: String(r.template_preset) as SocialPost['templatePreset'],
    styleRefId: r.style_ref_id ? String(r.style_ref_id) : null,
    graphicDataUrl: r.graphic_data_url ? String(r.graphic_data_url) : null,
    status: String(r.status) as PostStatus,
    scheduledFor: r.scheduled_for ? String(r.scheduled_for) : null,
    fbPostId: r.fb_post_id ? String(r.fb_post_id) : null,
    fbPermalink: r.fb_permalink ? String(r.fb_permalink) : null,
    errorMessage: r.error_message ? String(r.error_message) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    publishedAt: r.published_at ? String(r.published_at) : null,
  };
}

export function listPosts(status?: string, limit = 100): SocialPost[] {
  const safeLimit = Math.min(Math.max(1, limit), 200);
  const rows =
    status && status !== 'all'
      ? (db
          .prepare('SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC LIMIT ?')
          .all(status, safeLimit) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM posts ORDER BY created_at DESC LIMIT ?').all(safeLimit) as Record<string, unknown>[]);
  return rows.map(mapPostRow);
}

export function getPostById(id: string): SocialPost | null {
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? mapPostRow(row) : null;
}

export function listBrandRefs(): BrandReference[] {
  const rows = db
    .prepare('SELECT * FROM brand_refs ORDER BY is_default DESC, created_at DESC')
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    layoutType: String(r.layout_type) as BrandReference['layoutType'],
    primaryColor: String(r.primary_color),
    accentColor: String(r.accent_color),
    backgroundColor: String(r.background_color),
    textColor: String(r.text_color),
    typographyStyle: String(r.typography_style),
    compositionNotes: String(r.composition_notes),
    extractedPromptBrief: String(r.extracted_prompt_brief),
    previewImageDataUrl: r.preview_image_data_url ? String(r.preview_image_data_url) : null,
    isDefault: Boolean(r.is_default),
    createdAt: String(r.created_at),
  }));
}

export function listSources(): NewsSource[] {
  const rows = db.prepare('SELECT * FROM sources ORDER BY tier ASC, name ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    url: String(r.url),
    region: String(r.region),
    country: String(r.country),
    language: String(r.language),
    category: String(r.category),
    tier: Number(r.tier),
    enabled: Boolean(r.enabled),
    lastFetchedAt: r.last_fetched_at ? String(r.last_fetched_at) : null,
    lastError: r.last_error ? String(r.last_error) : null,
  }));
}

export function getDashboardStats(): DashboardStats {
  const totalStories = (
    db.prepare("SELECT COUNT(*) as c FROM stories WHERE status != 'dismissed'").get() as { c: number }
  ).c;

  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const storiesLast24h = (
    db
      .prepare("SELECT COUNT(*) as c FROM stories WHERE status != 'dismissed' AND discovered_at >= ?")
      .get(since24h) as { c: number }
  ).c;

  const duplicatesFiltered = (
    db.prepare('SELECT COALESCE(SUM(duplicates_skipped), 0) as s FROM logs').get() as { s: number }
  ).s;

  const avgRow = db
    .prepare("SELECT COALESCE(ROUND(AVG(trend_score)), 0) as a FROM stories WHERE status != 'dismissed'")
    .get() as { a: number };

  const queuedPosts = (db.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'queued'").get() as { c: number }).c;
  const publishedPosts = (
    db.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'published'").get() as { c: number }
  ).c;

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const publishedToday = (
    db
      .prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'published' AND published_at LIKE ?")
      .get(`${todayPrefix}%`) as { c: number }
  ).c;

  const failedPosts = (db.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'failed'").get() as { c: number }).c;
  const activeSources = (db.prepare('SELECT COUNT(*) as c FROM sources WHERE enabled = 1').get() as { c: number }).c;
  const brandRefsCount = (db.prepare('SELECT COUNT(*) as c FROM brand_refs').get() as { c: number }).c;

  const byCategory = (
    db
      .prepare(
        "SELECT category as name, COUNT(*) as count, ROUND(AVG(trend_score)) as avgScore FROM stories WHERE status != 'dismissed' GROUP BY category ORDER BY count DESC"
      )
      .all() as { name: string; count: number; avgScore: number }[]
  ).map((r) => ({ name: r.name, count: Number(r.count), avgScore: Number(r.avgScore) }));

  const byRegion = (
    db
      .prepare(
        "SELECT region as name, COUNT(*) as count, ROUND(AVG(trend_score)) as avgScore FROM stories WHERE status != 'dismissed' GROUP BY region ORDER BY count DESC"
      )
      .all() as { name: string; count: number; avgScore: number }[]
  ).map((r) => ({ name: r.name, count: Number(r.count), avgScore: Number(r.avgScore) }));

  const buckets = [
    { label: '0–39', min: 0, max: 39 },
    { label: '40–59', min: 40, max: 59 },
    { label: '60–74', min: 60, max: 74 },
    { label: '75–89', min: 75, max: 89 },
    { label: '90–100', min: 90, max: 100 },
  ];
  const scoreStmt = db.prepare(
    "SELECT COUNT(*) as c FROM stories WHERE status != 'dismissed' AND trend_score BETWEEN ? AND ?"
  );
  const scoreDistribution = buckets.map((b) => ({
    bucket: b.label,
    count: (scoreStmt.get(b.min, b.max) as { c: number }).c,
  }));

  return {
    totalStories,
    storiesLast24h,
    duplicatesFiltered,
    avgTrendScore: Number(avgRow.a ?? 0),
    queuedPosts,
    publishedPosts,
    publishedToday,
    failedPosts,
    activeSources,
    brandRefsCount,
    byCategory,
    byRegion,
    scoreDistribution,
  };
}
