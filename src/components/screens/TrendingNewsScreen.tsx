import { ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { formatRelativeTime } from '../../lib/api';
import type { NewsStory } from '../../types/news';

interface TrendingNewsScreenProps {
  stories: NewsStory[];
  minTrendScore: number;
  discovering: boolean;
  onRunDiscovery: () => void;
  onCreatePost: (story: NewsStory) => void;
  onInspectStory: (story: NewsStory) => void;
}

export function TrendingNewsScreen({
  stories,
  minTrendScore,
  discovering,
  onRunDiscovery,
  onCreatePost,
  onInspectStory,
}: TrendingNewsScreenProps) {
  const ranked = [...stories]
    .filter((s) => s.status !== 'dismissed')
    .sort((a, b) => b.trendScore - a.trendScore || b.sourceCount - a.sourceCount)
    .slice(0, 30);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Trending &amp; Intelligent Selection
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Highest-ranking stories eligible for automated drafting (threshold:{' '}
            <span className="font-mono tabular-nums text-[#9A7B1C] dark:text-[#D4AF37]">
              {minTrendScore}+
            </span>{' '}
            pts).
          </p>
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No ranked stories yet. Run live discovery to collect and score international news.
          </p>
          <button
            type="button"
            onClick={onRunDiscovery}
            disabled={discovering}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${discovering ? 'animate-spin' : ''}`} />
            <span>{discovering ? 'Scanning…' : 'Scan Global News'}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] divide-y divide-slate-200 dark:divide-[#1E2D4A]">
          {ranked.map((story, idx) => {
            const eligible = story.trendScore >= minTrendScore;
            const b = story.scoreBreakdown;
            return (
              <div
                key={story.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-slate-50 dark:hover:bg-[#111C31]/60 transition-colors"
              >
                <div className="flex items-start gap-4 sm:gap-5 min-w-0 flex-1">
                  <div className="w-10 shrink-0 text-right pt-0.5">
                    <span className="font-mono text-xl font-semibold tabular-nums text-[#9A7B1C] dark:text-[#D4AF37]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{story.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{story.region}</span>
                      <span aria-hidden="true">·</span>
                      <span>{story.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatRelativeTime(story.publishedAt)}</span>
                      {eligible && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Auto-select eligible
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="font-editorial text-lg sm:text-xl font-semibold text-slate-900 dark:text-white leading-snug">
                      {story.title}
                    </h2>

                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {story.whyAttractive || story.summary}
                    </p>

                    {/* Transparent mini signal breakdown */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 max-w-xl text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>Freshness</span>
                          <span>{b?.freshness ?? 0}/30</span>
                        </div>
                        <div className="h-1 bg-slate-200 dark:bg-[#1E2D4A] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#D4AF37]"
                            style={{ width: `${((b?.freshness ?? 0) / 30) * 100}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>Coverage</span>
                          <span>{b?.coverage ?? 0}/30</span>
                        </div>
                        <div className="h-1 bg-slate-200 dark:bg-[#1E2D4A] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#D4AF37]"
                            style={{ width: `${((b?.coverage ?? 0) / 30) * 100}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>Reliability</span>
                          <span>{b?.reliability ?? 0}/20</span>
                        </div>
                        <div className="h-1 bg-slate-200 dark:bg-[#1E2D4A] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#D4AF37]"
                            style={{ width: `${((b?.reliability ?? 0) / 20) * 100}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span>Prominence</span>
                          <span>{b?.prominence ?? 0}/20</span>
                        </div>
                        <div className="h-1 bg-slate-200 dark:bg-[#1E2D4A] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#D4AF37]"
                            style={{ width: `${((b?.prominence ?? 0) / 20) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 pl-14 lg:pl-0 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {story.trendScore}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {story.sourceCount} {story.sourceCount === 1 ? 'outlet' : 'outlets'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectStory(story)}
                      className="px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-[#1E2D4A] text-slate-600 dark:text-slate-300 hover:border-[#D4AF37] cursor-pointer"
                    >
                      Audit
                    </button>
                    <a
                      href={story.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open original source"
                      className="p-2 rounded-lg border border-slate-200 dark:border-[#1E2D4A] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onCreatePost(story)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate Post</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
