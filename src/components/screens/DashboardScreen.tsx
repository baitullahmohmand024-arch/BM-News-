import {
  ArrowRight,
  ExternalLink,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRelativeTime } from '../../lib/api';
import { HERO_NEWSROOM_URL } from '../../lib/canvasRenderer';
import type {
  AutomationLog,
  AutomationSettings,
  DashboardStats,
  MetaConnection,
  NewsStory,
  ScreenId,
} from '../../types/news';

interface DashboardScreenProps {
  stats: DashboardStats | null;
  topStories: NewsStory[];
  recentLogs: AutomationLog[];
  settings: AutomationSettings | null;
  meta: MetaConnection | null;
  loading: boolean;
  discovering: boolean;
  runningCycle: boolean;
  onRunDiscovery: () => void;
  onRunFullCycle: () => void;
  onNavigate: (screen: ScreenId) => void;
  onCreatePostFromStory: (story: NewsStory) => void;
}

export function DashboardScreen({
  stats,
  topStories,
  recentLogs,
  settings,
  meta,
  loading,
  discovering,
  runningCycle,
  onRunDiscovery,
  onRunFullCycle,
  onNavigate,
  onCreatePostFromStory,
}: DashboardScreenProps) {
  if (loading && !stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-xl bg-slate-200 dark:bg-[#0E1729]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-slate-200 dark:bg-[#0E1729]" />
          ))}
        </div>
      </div>
    );
  }

  const leadStory = topStories[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Editorial Hero Split */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#1E2D4A] bg-[#070D19] text-white">
        <img
          src={HERO_NEWSROOM_URL}
          alt="BM NEWS international broadcast control room"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D19] via-[#070D19]/88 to-[#070D19]/45" />
        <div className="relative p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono tracking-wider text-[#D4AF37]">
              GLOBAL NEWSROOM DESK · {settings?.enabled ? `AUTO EVERY ${settings.intervalMinutes}M` : 'MANUAL MODE'}
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight text-white">
              Automated Global News Discovery &amp; Facebook Publishing
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Discover verified international stories, score trends strictly from real observable signals,
              generate branded graphics from your style references, and publish via the official Meta Graph API.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRunFullCycle}
              disabled={runningCycle || discovering}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#D4AF37] text-[#070D19] hover:bg-[#E5C65C] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>{runningCycle ? 'Running Cycle…' : 'Run Full Cycle'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('post-studio')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-white/25 text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              <span>Open Post Studio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Full-width 4-column KPI strip (strictly real computed metrics) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Discovered Stories</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats?.totalStories ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats?.storiesLast24h ?? 0} in 24h · {stats?.duplicatesFiltered ?? 0} deduped
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Average Trend Score</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37]">
            {stats?.avgTrendScore ?? 0}
            <span className="text-sm text-slate-400 font-normal">/100</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats?.activeSources ?? 0} active news wires
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Publishing Queue</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats?.queuedPosts ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats?.publishedToday ?? 0}/{settings?.maxPostsPerDay ?? 6} posted today
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Facebook Published</div>
          <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats?.publishedPosts ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {meta?.connected ? meta.pageName || 'Page connected' : 'Meta Page not connected'}
          </div>
        </div>
      </section>

      {/* Main Content Split: Top Ranked Wire + Category Coverage Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E2D4A] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
                Top Ranked Stories
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ranked strictly by freshness, cross-source coverage, source reliability, and search prominence.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trending')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9A7B1C] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {topStories.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                No stories have been scanned yet. Click <strong>Run Discovery</strong> to fetch live global news from {stats?.activeSources ?? 14} verified RSS wires and Gemini Search grounding.
              </p>
              <button
                type="button"
                onClick={onRunDiscovery}
                disabled={discovering}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${discovering ? 'animate-spin' : ''}`} />
                <span>{discovering ? 'Scanning Global Wires…' : 'Scan Global News Now'}</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#1E2D4A]">
              {topStories.map((story, idx) => (
                <div
                  key={story.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#111C31]/70 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37] pt-0.5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span>{story.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{story.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>{story.sourceName}</span>
                        {story.sourceCount > 1 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#9A7B1C] dark:text-[#D4AF37] font-medium tabular-nums">
                              {story.sourceCount} sources
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelativeTime(story.publishedAt)}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                        {story.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {story.whyAttractive || story.summary}
                      </p>
                    </div>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pl-8 sm:pl-0">
                    <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-[#E5C65C]">
                      {story.trendScore}
                      <span className="text-[11px] font-normal text-slate-400"> pts</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={story.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open original publisher article"
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onCreatePostFromStory(story)}
                        className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-[#2A3B5E] text-slate-800 dark:text-slate-100 hover:border-[#D4AF37] hover:text-[#9A7B1C] dark:hover:text-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Create Post
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Coverage Chart & Meta Setup Status */}
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
                Desk Distribution
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="text-xs text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                Deep analysis
              </button>
            </div>
            {stats && stats.byCategory.length > 0 ? (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byCategory} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1324',
                        borderColor: '#1E2D4A',
                        borderRadius: '8px',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Stories" fill="#D4AF37" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-14 text-center">
                Category counts will appear after your first live news scan.
              </p>
            )}
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
              Readiness Checklist
            </h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1E2D4A]">
                <span className="text-slate-600 dark:text-slate-300">Active RSS News Wires</span>
                <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                  {stats?.activeSources ?? 0} ready
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1E2D4A]">
                <span className="text-slate-600 dark:text-slate-300">Brand Style References</span>
                <button
                  type="button"
                  onClick={() => onNavigate('brand-refs')}
                  className="font-mono text-xs tabular-nums text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  {stats?.brandRefsCount ?? 1} saved
                </button>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-[#1E2D4A]">
                <span className="text-slate-600 dark:text-slate-300">Facebook Page (Meta API)</span>
                <button
                  type="button"
                  onClick={() => onNavigate('facebook')}
                  className={`text-xs font-medium hover:underline cursor-pointer ${
                    meta?.connected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {meta?.connected ? 'Connected' : 'Configure →'}
                </button>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 dark:text-slate-300">Lead Story Score</span>
                <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
                  {leadStory ? `${leadStory.trendScore}/100` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Real Execution Logs */}
      <section className="rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E2D4A] flex items-center justify-between">
          <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
            Recent Engine Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-xs text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
          >
            Full logs
          </button>
        </div>
        {recentLogs.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No automation runs recorded yet. All real discovery, generation, and Meta publishing events are logged here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D4A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-6 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Stage</th>
                  <th className="px-4 py-2.5 font-medium">Level</th>
                  <th className="px-6 py-2.5 font-medium">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D4A]">
                {recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-[#111C31]/60">
                    <td className="px-6 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.stage}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-medium capitalize whitespace-nowrap ${
                        log.level === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : log.level === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {log.level}
                    </td>
                    <td className="px-6 py-2.5 text-slate-800 dark:text-slate-200">
                      {log.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
