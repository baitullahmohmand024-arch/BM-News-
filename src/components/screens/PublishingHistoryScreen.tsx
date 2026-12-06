import { ExternalLink, Loader2, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, formatRelativeTime } from '../../lib/api';
import type { SocialPost } from '../../types/news';

interface PublishingHistoryScreenProps {
  posts: SocialPost[];
  onRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const FILTERS = ['all', 'queued', 'draft', 'published', 'failed'] as const;

export function PublishingHistoryScreen({
  posts,
  onRefresh,
  onNotify,
}: PublishingHistoryScreenProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = filter === 'all' ? posts : posts.filter((p) => p.status === filter);

  const handlePublish = async (post: SocialPost) => {
    setBusyId(post.id);
    try {
      const { post: updated } = await api.publishPost(post.id);
      onRefresh();
      onNotify(
        'success',
        `Published "${updated.headline}" to Facebook (ID: ${updated.fbPostId || 'confirmed'}).`
      );
    } catch (err) {
      onRefresh();
      onNotify('error', err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (postId: string) => {
    setBusyId(postId);
    try {
      await api.deletePost(postId);
      onRefresh();
      onNotify('info', 'Post deleted from queue/history.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete post.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Publishing Queue &amp; History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Review drafts, approve queued posts, inspect real Meta Post IDs, and retry failed jobs. Duplicate publishing is blocked automatically by unique story hash.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] self-start sm:self-auto overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                filter === f
                  ? 'bg-white dark:bg-[#142038] text-slate-900 dark:text-[#E5C65C] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] text-center text-sm text-slate-500 dark:text-slate-400">
          No {filter === 'all' ? '' : `${filter} `}posts found. Create one in the AI Post Studio or run an automation cycle.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((post) => {
            const statusColor =
              post.status === 'published'
                ? 'text-emerald-600 dark:text-emerald-400'
                : post.status === 'failed'
                  ? 'text-red-600 dark:text-red-400'
                  : post.status === 'queued'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400';

            return (
              <div
                key={post.id}
                className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] flex flex-col md:flex-row gap-5"
              >
                {post.graphicDataUrl ? (
                  <img
                    src={post.graphicDataUrl}
                    alt={post.headline}
                    className="w-full md:w-36 h-36 rounded-lg object-cover border border-slate-200 dark:border-[#1E2D4A] shrink-0 bg-[#070D19]"
                  />
                ) : (
                  <div className="w-full md:w-36 h-36 rounded-lg border border-slate-200 dark:border-[#1E2D4A] shrink-0 bg-slate-100 dark:bg-[#070D19] flex items-center justify-center text-[11px] font-mono text-slate-400 text-center p-3">
                    Text / Link Post
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-semibold capitalize ${statusColor}`}>
                      {post.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {post.publishedAt
                        ? `Published ${formatRelativeTime(post.publishedAt)}`
                        : `Updated ${formatRelativeTime(post.updatedAt)}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">{post.aspectRatio}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]" title="Duplicate prevention lock hash">
                      lock:{post.storyHash.slice(0, 8)}
                    </span>
                  </div>

                  <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                    {post.headline}
                  </h2>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-3 whitespace-pre-line">
                    {post.caption}
                  </p>

                  {post.hashtags.length > 0 && (
                    <div className="text-xs font-mono text-[#9A7B1C] dark:text-[#D4AF37] truncate">
                      {post.hashtags.join(' ')}
                    </div>
                  )}

                  {post.errorMessage && (
                    <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                      {post.errorMessage}
                    </div>
                  )}

                  {post.fbPostId && (
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                      Meta Post ID: {post.fbPostId}
                    </div>
                  )}
                </div>

                <div className="flex md:flex-col items-center md:items-end justify-end gap-2 shrink-0">
                  {post.status !== 'published' && (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void handlePublish(post)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {busyId === post.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : post.status === 'failed' ? (
                        <RefreshCw className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{post.status === 'failed' ? 'Retry Publish' : 'Publish Now'}</span>
                    </button>
                  )}

                  {post.fbPermalink && (
                    <a
                      href={post.fbPermalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-[#1E2D4A] text-slate-700 dark:text-slate-200 hover:border-[#D4AF37]"
                    >
                      <span>View on FB</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {post.status !== 'published' && (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => void handleDelete(post.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
