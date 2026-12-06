import crypto from 'crypto';
import Parser from 'rss-parser';
import type { RelatedSource, ScoreBreakdown } from '../src/types/news.ts';
import { addLog, db, getAutomationSettings, listSources } from './db.ts';
import { discoverStoriesWithSearchGrounding, enrichStoriesReasoning } from './gemini.ts';

const rssParser = new Parser({
  timeout: 12000,
  headers: {
    'User-Agent': 'BM-NEWS-Aggregator/1.0 (+https://bmnews.app)',
    Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
});

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one', 'our',
  'out', 'has', 'had', 'his', 'how', 'man', 'new', 'now', 'old', 'see', 'two', 'way', 'who',
  'with', 'from', 'that', 'this', 'will', 'have', 'been', 'they', 'were', 'what', 'when',
  'your', 'said', 'says', 'after', 'over', 'into', 'more', 'about', 'amid', 'news', 'live',
  'update', 'updates', 'report', 'reports', 'watch', 'video',
]);

function tokenizeTitle(title: string): Set<string> {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(cleaned);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    const dropParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'];
    for (const p of dropParams) u.searchParams.delete(p);
    return u.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl.trim();
  }
}

export function computeStoryHash(canonicalUrl: string): string {
  return crypto.createHash('sha256').update(canonicalUrl.toLowerCase()).digest('hex').slice(0, 24);
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Transparent, deterministic Trend Score (0-100) using ONLY real observable signals.
 * Never fabricates traffic counts, views, or social shares.
 */
export function calculateTrendScore(params: {
  publishedAtIso: string;
  sourceCount: number;
  sourceTier: number;
  feedRankIndex: number;
  searchGrounded: boolean;
}): { trendScore: number; breakdown: ScoreBreakdown } {
  const publishedMs = Date.parse(params.publishedAtIso);
  const ageHours = Number.isFinite(publishedMs)
    ? Math.max(0, (Date.now() - publishedMs) / (1000 * 3600))
    : 24;

  // 1. Freshness (0–30 pts)
  let freshness = 4;
  if (ageHours <= 2) freshness = 30;
  else if (ageHours <= 6) freshness = 26;
  else if (ageHours <= 12) freshness = 22;
  else if (ageHours <= 24) freshness = 17;
  else if (ageHours <= 48) freshness = 11;
  else if (ageHours <= 72) freshness = 7;

  // 2. Cross-source coverage (0–30 pts)
  const sc = Math.max(1, params.sourceCount);
  const coverage = sc >= 5 ? 30 : sc === 4 ? 26 : sc === 3 ? 22 : sc === 2 ? 16 : 9;

  // 3. Publisher reliability tier (0–20 pts)
  const reliability = params.sourceTier === 1 ? 20 : params.sourceTier === 2 ? 15 : 11;

  // 4. Editorial & Search prominence (0–20 pts)
  let prominence = params.feedRankIndex < 3 ? 13 : params.feedRankIndex < 7 ? 9 : 6;
  if (params.searchGrounded) prominence = Math.min(20, prominence + 7);

  const trendScore = Math.min(100, Math.round(freshness + coverage + reliability + prominence));

  return {
    trendScore,
    breakdown: {
      freshness,
      coverage,
      reliability,
      prominence,
      ageHours: Number(ageHours.toFixed(1)),
      searchGrounded: params.searchGrounded,
      socialMetricsAvailable: false,
    },
  };
}

interface RawCandidate {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  sourceTier: number;
  country: string;
  region: string;
  language: string;
  category: string;
  publishedAt: string;
  feedRankIndex: number;
  searchGrounded: boolean;
  whyAttractive?: string;
}

export interface DiscoveryResult {
  fetchedTotal: number;
  newStoriesAdded: number;
  clustersMerged: number;
  duplicatesSkipped: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  searchGroundedCount: number;
  durationMs: number;
  errors: string[];
}

export async function runGlobalNewsDiscovery(options?: {
  useSearchGrounding?: boolean;
  enrichWithAi?: boolean;
  categories?: string[];
  regions?: string[];
}): Promise<DiscoveryResult> {
  const startMs = Date.now();
  const settings = getAutomationSettings();
  const useSearch = options?.useSearchGrounding ?? settings.useSearchGrounding;
  const enrichWithAi = options?.enrichWithAi ?? true;

  const activeSources = listSources().filter((s) => s.enabled);
  const candidates: RawCandidate[] = [];
  const errors: string[] = [];
  let sourcesSucceeded = 0;
  let sourcesFailed = 0;

  // 1. Fetch all enabled RSS wires concurrently with safe timeouts
  const updateSourceStmt = db.prepare(
    'UPDATE sources SET last_fetched_at = ?, last_error = ? WHERE id = ?'
  );

  await Promise.allSettled(
    activeSources.map(async (src) => {
      try {
        const feed = await rssParser.parseURL(src.url);
        const items = (feed.items ?? []).slice(0, 12);
        items.forEach((item, idx) => {
          const title = stripHtml(item.title || '');
          const link = item.link || item.guid || '';
          if (!title || !link.startsWith('http')) return;

          const rawSummary = item.contentSnippet || item.summary || item.content || '';
          const summary = stripHtml(rawSummary).slice(0, 480) || `${title} — reported by ${src.name}.`;
          const pubRaw = item.isoDate || item.pubDate;
          const pubDate = pubRaw && !Number.isNaN(Date.parse(pubRaw))
            ? new Date(pubRaw).toISOString()
            : new Date().toISOString();

          candidates.push({
            title,
            summary,
            sourceName: src.name,
            sourceUrl: canonicalizeUrl(link),
            sourceTier: src.tier,
            country: src.country,
            region: src.region,
            language: src.language,
            category: src.category,
            publishedAt: pubDate,
            feedRankIndex: idx,
            searchGrounded: false,
          });
        });
        sourcesSucceeded++;
        updateSourceStmt.run(new Date().toISOString(), null, src.id);
      } catch (err) {
        sourcesFailed++;
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${src.name}: ${msg.slice(0, 100)}`);
        updateSourceStmt.run(new Date().toISOString(), msg.slice(0, 200), src.id);
      }
    })
  );

  // 2. Optional GNews API if user configured GNEWS_API_KEY
  if (process.env.GNEWS_API_KEY) {
    try {
      const resp = await fetch(
        `https://gnews.io/api/v4/top-headlines?lang=en&max=10&apikey=${encodeURIComponent(process.env.GNEWS_API_KEY)}`
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          articles?: { title: string; description: string; url: string; publishedAt: string; source: { name: string } }[];
        };
        (data.articles ?? []).forEach((a, idx) => {
          if (!a.title || !a.url) return;
          candidates.push({
            title: a.title.trim(),
            summary: (a.description || a.title).trim().slice(0, 480),
            sourceName: a.source?.name || 'GNews',
            sourceUrl: canonicalizeUrl(a.url),
            sourceTier: 2,
            country: 'Global',
            region: 'Global',
            language: 'English',
            category: 'World',
            publishedAt: a.publishedAt || new Date().toISOString(),
            feedRankIndex: idx,
            searchGrounded: false,
          });
        });
      }
    } catch (err) {
      errors.push(`GNews API: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 3. Optional live Gemini Google Search Grounding (if key present & enabled)
  let searchGroundedCount = 0;
  if (useSearch && process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
    try {
      const grounded = await discoverStoriesWithSearchGrounding(
        options?.categories ?? settings.categories,
        options?.regions ?? settings.regions,
        settings.defaultLanguage
      );
      grounded.forEach((g, idx) => {
        candidates.push({
          title: g.title,
          summary: g.summary,
          sourceName: g.sourceName,
          sourceUrl: canonicalizeUrl(g.sourceUrl),
          sourceTier: 1,
          country: g.country,
          region: g.region,
          language: settings.defaultLanguage,
          category: g.category,
          publishedAt: new Date().toISOString(),
          feedRankIndex: idx,
          searchGrounded: true,
          whyAttractive: g.whyAttractive,
        });
      });
      searchGroundedCount = grounded.length;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Gemini Search Grounding: ${msg.slice(0, 120)}`);
    }
  }

  // 4. Deduplicate & cluster against existing recent stories (last 72h)
  const since72h = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
  const existingRows = db
    .prepare(
      'SELECT id, story_hash, title, source_name, source_url, source_tier, related_sources_json, source_count, published_at, score_breakdown_json FROM stories WHERE discovered_at >= ?'
    )
    .all(since72h) as Record<string, unknown>[];

  const existingHashes = new Set<string>(existingRows.map((r) => String(r.story_hash)));
  const existingClusters = existingRows.map((r) => ({
    id: String(r.id),
    tokens: tokenizeTitle(String(r.title)),
    sourceName: String(r.source_name),
    sourceTier: Number(r.source_tier ?? 2),
    publishedAt: String(r.published_at),
    relatedSources: JSON.parse(String(r.related_sources_json || '[]')) as RelatedSource[],
    searchGrounded: Boolean(
      (JSON.parse(String(r.score_breakdown_json || '{}')) as Partial<ScoreBreakdown>).searchGrounded
    ),
  }));

  const insertStoryStmt = db.prepare(`
    INSERT OR IGNORE INTO stories (
      id, story_hash, title, summary, source_name, source_url, source_tier,
      related_sources_json, source_count, country, region, language, category,
      published_at, discovered_at, trend_score, score_breakdown_json, why_attractive, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')
  `);

  const updateClusterStmt = db.prepare(`
    UPDATE stories
    SET related_sources_json = ?, source_count = ?, trend_score = ?, score_breakdown_json = ?
    WHERE id = ?
  `);

  let newStoriesAdded = 0;
  let clustersMerged = 0;
  let duplicatesSkipped = 0;
  const newlyInsertedForAi: {
    id: string;
    title: string;
    summary: string;
    sourceCount: number;
    ageHours: number;
    category: string;
  }[] = [];

  const nowIso = new Date().toISOString();

  for (const cand of candidates) {
    const hash = computeStoryHash(cand.sourceUrl);
    if (existingHashes.has(hash)) {
      duplicatesSkipped++;
      continue;
    }

    const candTokens = tokenizeTitle(cand.title);
    // Check if this reports the same event as an existing story cluster
    let matchedCluster: (typeof existingClusters)[number] | null = null;
    for (const cluster of existingClusters) {
      if (jaccardSimilarity(candTokens, cluster.tokens) >= 0.45) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      const alreadyHasSource = matchedCluster.relatedSources.some(
        (rs) => rs.name.toLowerCase() === cand.sourceName.toLowerCase() || rs.url === cand.sourceUrl
      );
      if (!alreadyHasSource) {
        matchedCluster.relatedSources.push({
          name: cand.sourceName,
          url: cand.sourceUrl,
          publishedAt: cand.publishedAt,
        });
        const newCount = matchedCluster.relatedSources.length;
        const bestTier = Math.min(matchedCluster.sourceTier, cand.sourceTier);
        const searchFlag = matchedCluster.searchGrounded || cand.searchGrounded;
        const scored = calculateTrendScore({
          publishedAtIso: matchedCluster.publishedAt,
          sourceCount: newCount,
          sourceTier: bestTier,
          feedRankIndex: 1,
          searchGrounded: searchFlag,
        });
        updateClusterStmt.run(
          JSON.stringify(matchedCluster.relatedSources),
          newCount,
          scored.trendScore,
          JSON.stringify(scored.breakdown),
          matchedCluster.id
        );
        matchedCluster.searchGrounded = searchFlag;
        matchedCluster.sourceTier = bestTier;
        clustersMerged++;
      } else {
        duplicatesSkipped++;
      }
      existingHashes.add(hash);
      continue;
    }

    const id = crypto.randomUUID();
    const related: RelatedSource[] = [
      { name: cand.sourceName, url: cand.sourceUrl, publishedAt: cand.publishedAt },
    ];
    const scored = calculateTrendScore({
      publishedAtIso: cand.publishedAt,
      sourceCount: 1,
      sourceTier: cand.sourceTier,
      feedRankIndex: cand.feedRankIndex,
      searchGrounded: cand.searchGrounded,
    });

    const deterministicReason =
      cand.whyAttractive ||
      `Reported by ${cand.sourceName} (${cand.sourceTier === 1 ? 'Tier-1 international wire' : 'regional/specialist desk'}), published ${
        scored.breakdown.ageHours < 1 ? 'under 1 hour ago' : `${Math.round(scored.breakdown.ageHours)}h ago`
      }${cand.searchGrounded ? ' and surfaced in live Google Search breaking coverage' : ''}.`;

    const res = insertStoryStmt.run(
      id,
      hash,
      cand.title,
      cand.summary,
      cand.sourceName,
      cand.sourceUrl,
      cand.sourceTier,
      JSON.stringify(related),
      1,
      cand.country,
      cand.region,
      cand.language,
      cand.category,
      cand.publishedAt,
      nowIso,
      scored.trendScore,
      JSON.stringify(scored.breakdown),
      deterministicReason
    );

    if (res.changes > 0) {
      newStoriesAdded++;
      existingHashes.add(hash);
      existingClusters.push({
        id,
        tokens: candTokens,
        sourceName: cand.sourceName,
        sourceTier: cand.sourceTier,
        publishedAt: cand.publishedAt,
        relatedSources: related,
        searchGrounded: cand.searchGrounded,
      });
      if (!cand.whyAttractive) {
        newlyInsertedForAi.push({
          id,
          title: cand.title,
          summary: cand.summary,
          sourceCount: 1,
          ageHours: scored.breakdown.ageHours,
          category: cand.category,
        });
      }
    } else {
      duplicatesSkipped++;
    }
  }

  // 5. Recalculate freshness decay for recent active stories so scores stay current
  const activeRecent = db
    .prepare(
      "SELECT id, published_at, source_count, source_tier, score_breakdown_json FROM stories WHERE status IN ('new','drafted') ORDER BY published_at DESC LIMIT 100"
    )
    .all() as Record<string, unknown>[];

  const refreshStmt = db.prepare('UPDATE stories SET trend_score = ?, score_breakdown_json = ? WHERE id = ?');
  const refreshTx = db.transaction(() => {
    for (const r of activeRecent) {
      const prev = JSON.parse(String(r.score_breakdown_json || '{}')) as Partial<ScoreBreakdown>;
      const updated = calculateTrendScore({
        publishedAtIso: String(r.published_at),
        sourceCount: Number(r.source_count ?? 1),
        sourceTier: Number(r.source_tier ?? 2),
        feedRankIndex: prev.prominence && prev.prominence >= 12 ? 1 : 5,
        searchGrounded: Boolean(prev.searchGrounded),
      });
      refreshStmt.run(updated.trendScore, JSON.stringify(updated.breakdown), String(r.id));
    }
  });
  refreshTx();

  // 6. Enrich top new stories with concise AI editorial reasoning (never fabricating numbers)
  if (
    enrichWithAi &&
    newlyInsertedForAi.length > 0 &&
    process.env.GEMINI_API_KEY &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  ) {
    try {
      const topIds = db
        .prepare("SELECT id, title, summary, source_count, category, score_breakdown_json FROM stories WHERE status = 'new' ORDER BY trend_score DESC LIMIT 10")
        .all() as Record<string, unknown>[];
      const payload = topIds.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        summary: String(r.summary),
        sourceCount: Number(r.source_count ?? 1),
        ageHours: Number((JSON.parse(String(r.score_breakdown_json || '{}')) as Partial<ScoreBreakdown>).ageHours ?? 1),
        category: String(r.category),
      }));
      const reasons = await enrichStoriesReasoning(payload);
      const updateReasonStmt = db.prepare('UPDATE stories SET why_attractive = ? WHERE id = ?');
      for (const [id, reason] of Object.entries(reasons)) {
        updateReasonStmt.run(reason, id);
      }
    } catch {
      // Non-fatal; deterministic explanation already populated
    }
  }

  const durationMs = Date.now() - startMs;
  addLog({
    stage: 'discovery',
    level: errors.length > 0 && sourcesSucceeded === 0 ? 'error' : errors.length > 0 ? 'warning' : 'info',
    message: `Discovery completed: ${newStoriesAdded} new stories, ${clustersMerged} cross-source merges, ${duplicatesSkipped} duplicates skipped.`,
    details: errors.length ? errors.slice(0, 5).join(' | ') : `${sourcesSucceeded}/${activeSources.length} RSS wires active; ${searchGroundedCount} Gemini search-grounded.`,
    storiesFound: newStoriesAdded,
    duplicatesSkipped: duplicatesSkipped + clustersMerged,
    durationMs,
  });

  return {
    fetchedTotal: candidates.length,
    newStoriesAdded,
    clustersMerged,
    duplicatesSkipped,
    sourcesSucceeded,
    sourcesFailed,
    searchGroundedCount,
    durationMs,
    errors,
  };
}
