import {
  Archive,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatRelativeTime } from '../../lib/api';
import type { NewsStory, StoryStatus } from '../../types/news';

interface GlobalNewsScreenProps {
  stories: NewsStory[];
  loading: boolean;
  discovering: boolean;
  onRunDiscovery: () => void;
  onCreatePost: (story: NewsStory) => void;
  onUpdateStatus: (id: string, status: StoryStatus) => void;
  onInspectStory: (story: NewsStory) => void;
}

const REGIONS = ['All', 'Global', 'Americas', 'Europe', 'Middle East', 'Asia', 'Africa'];
const CATEGORIES = ['All', 'World', 'Business', 'Technology', 'Science', 'Politics', 'Sports'];
const STATUSES: { value: string; label: string }[] = [
  { value: 'all', label: 'Active' },
  { value: 'new', label: 'New' },
  { value: 'drafted', label: 'Drafted' },
  { value: 'queued', label: 'Queued' },
  { value: 'published', label: 'Published' },
];

export function GlobalNewsScreen({
  stories,
  loading,
  discovering,
  onRunDiscovery,
  onCreatePost,
  onUpdateStatus,
  onInspectStory,
}: GlobalNewsScreenProps) {
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('All');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState<'latest' | 'score' | 'sources'>('score');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stories
      .filter((s) => {
        if (region !== 'All' && s.region !== region) return false;
        if (category !== 'All' && s.category !== category) return false;
        if (status !== 'all' && s.status !== status) return false;
        if (status === 'all' && s.status === 'dismissed') return false;
        if (
          q &&
          !s.title.toLowerCase().includes(q) &&
          !s.summary.toLowerCase().includes(q) &&
          !s.sourceName.toLowerCase().includes(q) &&
          !s.country.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'latest') return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        if (sort === 'sources') return b.sourceCount - a.sourceCount || b.trendScore - a.trendScore;
        return b.trendScore - a.trendScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      });
  }, [stories, search, region, category, status, sort]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Global News Wire
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Deduplicated worldwide reporting across verified international &amp; regional sources ({filtered.length} shown).
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] self-start sm:self-auto">
          {(['score', 'latest', 'sources'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSort(mode)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                sort === mode
                  ? 'bg-white dark:bg-[#142038] text-slate-900 dark:text-[#E5C65C] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mode === 'score' ? 'Top Score' : mode === 'latest' ? 'Newest' : 'Most Sources'}
            </button>
          ))}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search headlines, countries, or publishers…"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
        <select
          value={region}
          onChange={(e) => setRegion(e.target.value)}
          aria-label="Filter by region"
          className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
        >
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r === 'All' ? 'All Regions' : r}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="md:col-span-3 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'All' ? 'All Categories' : c}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by workflow status"
          className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
        >
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Stories Grid */}
      {loading && stories.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 rounded-xl bg-slate-200 dark:bg-[#0E1729]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {stories.length === 0
              ? 'Your global news wire is currently empty. Run a live scan to populate real verified stories.'
              : 'No stories match your current filters.'}
          </p>
          {stories.length === 0 ? (
            <button
              type="button"
              onClick={onRunDiscovery}
              disabled={discovering}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${discovering ? 'animate-spin' : ''}`} />
              <span>{discovering ? 'Scanning…' : 'Run Global Discovery'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRegion('All');
                setCategory('All');
                setStatus('all');
              }}
              className="text-sm text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((story) => (
            <article
              key={story.id}
              className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] flex flex-col justify-between gap-4 hover:border-[#D4AF37]/60 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{story.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{story.country}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeTime(story.publishedAt)}</span>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37] shrink-0">
                    {story.trendScore}/100
                  </span>
                </div>

                <h2 className="font-editorial text-lg font-semibold leading-snug text-slate-900 dark:text-white">
                  {story.title}
                </h2>

                <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                  {story.summary}
                </p>

                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 pt-1">
                  <span>{story.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {story.sourceCount} {story.sourceCount === 1 ? 'source' : 'sources'}
                  </span>
                  {story.scoreBreakdown?.searchGrounded && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#9A7B1C] dark:text-[#D4AF37]">Search grounded</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{story.status}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-[#1E2D4A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <a
                    href={story.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onInspectStory(story)}
                    className="text-xs text-slate-500 hover:text-[#9A7B1C] dark:text-slate-400 dark:hover:text-[#D4AF37] cursor-pointer"
                  >
                    Score audit
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(story.id, 'dismissed')}
                    title="Dismiss story"
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Archive className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onCreatePost(story)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0B1528] text-white hover:bg-[#142038] dark:bg-[#D4AF37] dark:text-[#070D19] dark:hover:bg-[#E5C65C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create Post</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
