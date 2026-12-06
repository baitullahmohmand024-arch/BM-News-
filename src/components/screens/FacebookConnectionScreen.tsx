import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Unlink,
} from 'lucide-react';
import { useState } from 'react';
import { api, formatRelativeTime } from '../../lib/api';
import type { MetaConnection } from '../../types/news';

interface FacebookConnectionScreenProps {
  meta: MetaConnection | null;
  onUpdate: (meta: MetaConnection) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function FacebookConnectionScreen({
  meta,
  onUpdate,
  onNotify,
}: FacebookConnectionScreenProps) {
  const [connecting, setConnecting] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify('info', `Copied ${label} to clipboard.`);
    } catch {
      onNotify('error', 'Could not copy automatically. Please copy the URL manually.');
    }
  };

  const handleConnectPopup = async () => {
    setConnecting(true);
    try {
      const { url } = await api.getMetaAuthUrl();
      // Open Meta's OAuth dialog URL directly in a popup (iframe-safe)
      const popup = window.open(url, 'bm_meta_oauth', 'width=620,height=720');
      if (!popup) {
        onNotify('error', 'Popup was blocked by your browser. Please allow popups for this site.');
      } else {
        onNotify('info', 'Complete Facebook Page authorization in the popup window.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to start Meta OAuth.');
    } finally {
      setConnecting(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const { meta: updated } = await api.verifyMeta();
      onUpdate(updated);
      onNotify('success', `Verified Meta Graph API connection for ${updated.pageName || updated.pageId}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Verification failed.');
      try {
        const { meta: latest } = await api.getMetaStatus();
        onUpdate(latest);
      } catch {
        // ignore
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSelectPage = async (pageId: string) => {
    try {
      const { meta: updated } = await api.selectMetaPage(pageId);
      onUpdate(updated);
      onNotify('success', `Switched active Facebook Page to ${updated.pageName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not switch page.');
    }
  };

  const handleDisconnect = async () => {
    try {
      const { meta: updated } = await api.disconnectMeta();
      onUpdate(updated);
      onNotify('info', 'Disconnected Facebook Page OAuth session.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Disconnect failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Facebook Page Connection
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Official Meta Graph API (v21.0) publishing integration. All secrets stay securely on the cloud backend — never in browser code.
        </p>
      </div>

      {/* Live Connection Status Card */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {meta?.connected ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
                {meta?.connected
                  ? meta.pageName || `Page ${meta.pageId}`
                  : 'No Facebook Page Connected'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {meta?.connected
                  ? `Connected via ${meta.source === 'oauth' ? 'Meta OAuth' : 'Server Environment Token'} · Page ID ${meta.pageId}`
                  : meta?.oauthConfigured
                    ? 'Meta App credentials detected. Click Connect Facebook Page to authorize.'
                    : 'Add META_APP_ID & META_APP_SECRET (or META_PAGE_ID & META_PAGE_ACCESS_TOKEN) in Settings > Secrets.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleConnectPopup()}
              disabled={connecting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {connecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{meta?.connected ? 'Reconnect Page' : 'Connect Facebook Page'}</span>
            </button>

            {meta?.source !== 'none' && (
              <button
                type="button"
                onClick={() => void handleVerify()}
                disabled={verifying}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#2A3B5E] text-slate-700 dark:text-slate-200 hover:border-[#D4AF37] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                <span>Test Connection</span>
              </button>
            )}

            {meta?.source === 'oauth' && (
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E2D4A] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {meta?.lastError && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
            <strong>Last Meta API Error:</strong> {meta.lastError}
          </div>
        )}

        {meta?.connected && (
          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2D4A] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Token Status</div>
              <div className="font-medium capitalize text-emerald-600 dark:text-emerald-400 mt-0.5">
                {meta.tokenStatus.replace('_', ' ')}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Category</div>
              <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                {meta.pageCategory || '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Followers</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-white mt-0.5">
                {meta.followersCount != null ? meta.followersCount.toLocaleString() : '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Last Verified</div>
              <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 mt-0.5">
                {meta.lastVerifiedAt ? formatRelativeTime(meta.lastVerifiedAt) : 'Not tested yet'}
              </div>
            </div>
          </div>
        )}

        {meta?.availablePages && meta.availablePages.length > 1 && (
          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2D4A]">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Active Publishing Page
            </label>
            <select
              value={meta.pageId || ''}
              onChange={(e) => void handleSelectPage(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
            >
              {meta.availablePages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* OAuth Callback URLs */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
            Valid OAuth Redirect URIs (Add to Meta App)
          </h2>
          <a
            href="https://developers.facebook.com/apps/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-[#9A7B1C] dark:text-[#D4AF37] hover:underline"
          >
            <span>Meta for Developers</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400 mb-1">Development Callback URL</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070D19] border border-slate-200 dark:border-[#1E2D4A] font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto">
                {meta?.devCallbackUrl || 'Loading…'}
              </code>
              {meta?.devCallbackUrl && (
                <button
                  type="button"
                  onClick={() => void copyText(meta.devCallbackUrl, 'Development callback URL')}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#1E2D4A] text-slate-500 hover:text-[#D4AF37] cursor-pointer"
                  aria-label="Copy development callback URL"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="text-slate-500 dark:text-slate-400 mb-1">Shared / Deployed Callback URL</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#070D19] border border-slate-200 dark:border-[#1E2D4A] font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto">
                {meta?.sharedCallbackUrl || 'Loading…'}
              </code>
              {meta?.sharedCallbackUrl && (
                <button
                  type="button"
                  onClick={() => void copyText(meta.sharedCallbackUrl, 'Shared callback URL')}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#1E2D4A] text-slate-500 hover:text-[#D4AF37] cursor-pointer"
                  aria-label="Copy shared callback URL"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Beginner Setup Checklist */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
          Step-by-Step Meta Setup Guide
        </h2>
        <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm leading-relaxed">
          <li>
            Create a free app at <strong>developers.facebook.com</strong> (choose Business / Manage Pages use case).
          </li>
          <li>
            Add the <strong>Facebook Login for Business</strong> product and paste both Redirect URIs shown above into <em>Valid OAuth Redirect URIs</em>.
          </li>
          <li>
            Enable permissions: <code className="font-mono text-xs">pages_show_list</code>,{' '}
            <code className="font-mono text-xs">pages_read_engagement</code>, and{' '}
            <code className="font-mono text-xs">pages_manage_posts</code>.
          </li>
          <li>
            In AI Studio <strong>Settings &gt; Secrets</strong>, add <code className="font-mono text-xs">META_APP_ID</code> and{' '}
            <code className="font-mono text-xs">META_APP_SECRET</code> (or directly add{' '}
            <code className="font-mono text-xs">META_PAGE_ID</code> and{' '}
            <code className="font-mono text-xs">META_PAGE_ACCESS_TOKEN</code> for quick single-page publishing).
          </li>
          <li>
            Click <strong>Connect Facebook Page</strong> above, then run <strong>Test Connection</strong>. Note: Publishing to your own Admin-owned Page works immediately in Development mode; public multi-user access requires Meta App Review.
          </li>
        </ol>
      </section>
    </div>
  );
}
