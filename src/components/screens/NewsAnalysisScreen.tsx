import { ExternalLink, Info, Sparkles } from 'lucide-react';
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
import type { DashboardStats, NewsStory } from '../../types/news';

interface NewsAnalysisScreenProps {
  stats: DashboardStats | null;
  stories: NewsStory[];
  selectedStory: NewsStory | null;
  onSelectStory: (story: NewsStory) => void;
  onCreatePost: (story: NewsStory) => void;
}

export function NewsAnalysisScreen({
  stats,
  stories,
  selectedStory,
  onSelectStory,
  onCreatePost,
}: NewsAnalysisScreenProps) {
  const active = selectedStory ?? stories[0] ?? null;

  const topStacked = stories.slice(0, 8).map((s, idx) => ({
    label: `#${idx + 1}`,
    title: s.title,
    freshness: s.scoreBreakdown?.freshness ?? 0,
    coverage: s.scoreBreakdown?.coverage ?? 0,
    reliability: s.scoreBreakdown?.reliability ?? 0,
    prominence: s.scoreBreakdown?.prominence ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          News Traffic &amp; Trend Analysis
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Transparent signal breakdown computed strictly from verified timestamps, publisher tiers, cross-source clustering, and Google Search grounding.
        </p>
      </div>

      {/* Honesty / Anti-Fabrication Notice */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] flex items-start gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-[#9A7B1C] dark:text-[#D4AF37] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-slate-900 dark:text-white">Data Integrity Policy:</strong> Public RSS feeds do not expose private website view counts or Facebook share totals. BM NEWS never fabricates traffic numbers; every score below sums four auditable components:{' '}
          <span className="font-mono text-xs">Freshness (30) + Coverage (30) + Reliability (20) + Prominence (20) = 100</span>.
        </p>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white mb-1">
            Score Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Real count of active discovered stories per Trend Score bracket.
          </p>
          {stats && stats.totalStories > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.scoreDistribution} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#94A3B8' }} />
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
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Run discovery to visualize score distribution.
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white mb-1">
            Regional Coverage Volume
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Stories discovered and average trend score across world regions.
          </p>
          {stats && stats.byRegion.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byRegion} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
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
                  <Bar dataKey="count" name="Stories" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="avgScore" name="Avg Score" fill="#D4AF37" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Run discovery to inspect regional volume.
            </div>
          )}
        </div>
      </div>

      {/* Top 8 Stacked Component Breakdown */}
      {topStacked.length > 0 && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white mb-1">
            Top 8 Stories — Signal Composition
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Exact contribution of Freshness, Coverage, Reliability, and Search Prominence.
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topStacked} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1324',
                    borderColor: '#1E2D4A',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="freshness" stackId="a" name="Freshness (/30)" fill="#D4AF37" />
                <Bar dataKey="coverage" stackId="a" name="Coverage (/30)" fill="#38BDF8" />
                <Bar dataKey="reliability" stackId="a" name="Reliability (/20)" fill="#10B981" />
                <Bar dataKey="prominence" stackId="a" name="Prominence (/20)" fill="#818CF8" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Interactive Story Signal Auditor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E2D4A] text-sm font-semibold text-slate-900 dark:text-white">
            Select Story to Audit
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E2D4A]">
            {stories.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No stories discovered yet.</div>
            ) : (
              stories.slice(0, 40).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectStory(s)}
                  className={`w-full text-left px-5 py-3 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    active?.id === s.id
                      ? 'bg-slate-100 dark:bg-[#142038]'
                      : 'hover:bg-slate-50 dark:hover:bg-[#111C31]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2">
                      {s.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {s.sourceName} · {s.sourceCount} {s.sourceCount === 1 ? 'source' : 'sources'}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37] shrink-0">
                    {s.trendScore}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          {active ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {active.category} · {active.region} · {active.country} · Published{' '}
                    {formatRelativeTime(active.publishedAt)}
                  </div>
                  <h2 className="font-editorial text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {active.title}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-3xl font-bold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37]">
                    {active.trendScore}
                  </div>
                  <div className="text-[11px] text-slate-500">out of 100</div>
                </div>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {active.whyAttractive}
              </p>

              <div className="border-t border-b border-slate-200 dark:border-[#1E2D4A] py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-slate-500 font-sans">Freshness</div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {active.scoreBreakdown?.freshness ?? 0} / 30
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {active.scoreBreakdown?.ageHours ?? 0}h old
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Cross-Source</div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {active.scoreBreakdown?.coverage ?? 0} / 30
                  </div>
                  <div className="text-[11px] text-slate-400">{active.sourceCount} publisher(s)</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Reliability</div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {active.scoreBreakdown?.reliability ?? 0} / 20
                  </div>
                  <div className="text-[11px] text-slate-400">Tier {active.sourceTier} wire</div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">Prominence</div>
                  <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {active.scoreBreakdown?.prominence ?? 0} / 20
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {active.scoreBreakdown?.searchGrounded ? 'Search grounded' : 'Wire headline'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>External social click/share telemetry</span>
                <span className="font-mono">Not available from public feed</span>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Verified Corroborating Sources ({active.relatedSources.length})
                </div>
                <ul className="space-y-1.5 text-xs">
                  {active.relatedSources.map((rs, i) => (
                    <li key={`${rs.url}-${i}`} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-300 truncate">{rs.name}</span>
                      <a
                        href={rs.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#9A7B1C] dark:text-[#D4AF37] hover:underline shrink-0"
                      >
                        <span>Original link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => onCreatePost(active)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Open in AI Post Studio</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              Select a story on the left to inspect its verified trend breakdown.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
