import {
  CloudUpload,
  Copy,
  Database,
  Loader2,
  Moon,
  Play,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, formatRelativeTime } from '../../lib/api';
import {
  firebaseConfig,
  RECOMMENDED_FIRESTORE_RULES,
  type FirestoreConnectionState,
} from '../../lib/firebase';
import type {
  AutomationLog,
  AutomationSettings,
  NewsSource,
  PublishMode,
} from '../../types/news';

interface SettingsScreenProps {
  settings: AutomationSettings | null;
  sources: NewsSource[];
  logs: AutomationLog[];
  theme: 'dark' | 'light';
  runningCycle: boolean;
  onToggleTheme: (next: 'dark' | 'light') => void;
  onSettingsUpdated: (s: AutomationSettings) => void;
  onSourcesUpdated: (sources: NewsSource[]) => void;
  onRunCycle: () => void;
  onRefreshLogs: (level: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  firebaseEmail: string | null;
  firebaseConnState: FirestoreConnectionState;
  firebaseConnDetail: string;
  syncingFirebase: boolean;
  onFirebaseSignIn: () => void;
  onFirebaseSignOut: () => void;
  onFirebaseTest: () => void;
  onFirebaseSync: () => void;
}

const ALL_CATEGORIES = ['World', 'Business', 'Technology', 'Science', 'Politics', 'Sports'];
const ALL_REGIONS = ['Global', 'Americas', 'Europe', 'Middle East', 'Asia', 'Africa'];

export function SettingsScreen({
  settings,
  sources,
  logs,
  theme,
  runningCycle,
  onToggleTheme,
  onSettingsUpdated,
  onSourcesUpdated,
  onRunCycle,
  onRefreshLogs,
  onNotify,
  firebaseEmail,
  firebaseConnState,
  firebaseConnDetail,
  syncingFirebase,
  onFirebaseSignIn,
  onFirebaseSignOut,
  onFirebaseTest,
  onFirebaseSync,
}: SettingsScreenProps) {
  const [tab, setTab] = useState<'automation' | 'sources' | 'firebase' | 'logs' | 'android'>('automation');

  const [enabled, setEnabled] = useState(settings?.enabled ?? false);
  const [intervalMinutes, setIntervalMinutes] = useState(settings?.intervalMinutes ?? 60);
  const [publishMode, setPublishMode] = useState<PublishMode>(settings?.publishMode ?? 'semi_auto');
  const [minTrendScore, setMinTrendScore] = useState(settings?.minTrendScore ?? 68);
  const [maxPostsPerDay, setMaxPostsPerDay] = useState(settings?.maxPostsPerDay ?? 6);
  const [useSearchGrounding, setUseSearchGrounding] = useState(settings?.useSearchGrounding ?? true);
  const [defaultLanguage, setDefaultLanguage] = useState(settings?.defaultLanguage ?? 'English');
  const [quietStart, setQuietStart] = useState(settings?.quietHoursStart ?? '00:00');
  const [quietEnd, setQuietEnd] = useState(settings?.quietHoursEnd ?? '05:00');
  const [categories, setCategories] = useState<string[]>(settings?.categories ?? ALL_CATEGORIES);
  const [regions, setRegions] = useState<string[]>(settings?.regions ?? ALL_REGIONS);
  const [saving, setSaving] = useState(false);

  // Add custom RSS source state
  const [srcName, setSrcName] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcRegion, setSrcRegion] = useState('Global');
  const [srcCountry, setSrcCountry] = useState('Global');
  const [srcCategory, setSrcCategory] = useState('World');
  const [srcTier, setSrcTier] = useState(2);

  // Logs filter
  const [logLevel, setLogLevel] = useState('all');

  useEffect(() => {
    if (!settings) return;
    setEnabled(settings.enabled);
    setIntervalMinutes(settings.intervalMinutes);
    setPublishMode(settings.publishMode);
    setMinTrendScore(settings.minTrendScore);
    setMaxPostsPerDay(settings.maxPostsPerDay);
    setUseSearchGrounding(settings.useSearchGrounding);
    setDefaultLanguage(settings.defaultLanguage);
    setQuietStart(settings.quietHoursStart);
    setQuietEnd(settings.quietHoursEnd);
    setCategories(settings.categories);
    setRegions(settings.regions);
  }, [settings]);

  const toggleItem = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleSaveRules = async () => {
    setSaving(true);
    try {
      const { settings: updated } = await api.updateAutomationSettings({
        enabled,
        intervalMinutes: Number(intervalMinutes),
        publishMode,
        minTrendScore: Number(minTrendScore),
        maxPostsPerDay: Number(maxPostsPerDay),
        useSearchGrounding,
        defaultLanguage,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
        categories,
        regions,
      });
      onSettingsUpdated(updated);
      onNotify('success', 'Cloud automation rules saved and scheduler updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save rules.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSource = async () => {
    if (!srcName.trim() || !srcUrl.trim()) {
      onNotify('error', 'Enter both a source name and a valid RSS feed URL.');
      return;
    }
    try {
      const { sources: updated } = await api.addSource({
        name: srcName.trim(),
        url: srcUrl.trim(),
        region: srcRegion,
        country: srcCountry.trim() || 'Global',
        language: 'English',
        category: srcCategory,
        tier: srcTier,
      });
      onSourcesUpdated(updated);
      setSrcName('');
      setSrcUrl('');
      onNotify('success', 'Custom RSS news source added.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not add RSS source.');
    }
  };

  const handleToggleSource = async (id: string, next: boolean) => {
    try {
      const { sources: updated } = await api.toggleSource(id, next);
      onSourcesUpdated(updated);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to toggle source.');
    }
  };

  const handleDeleteSource = async (id: string) => {
    try {
      const { sources: updated } = await api.deleteSource(id);
      onSourcesUpdated(updated);
      onNotify('info', 'RSS source removed.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove source.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Settings &amp; Cloud Automation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure background automation schedules, RSS news wires, appearance theme, logs, and Android APK CI builds.
          </p>
        </div>

        {/* Theme Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              theme === 'dark'
                ? 'bg-[#142038] text-[#E5C65C]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Navy Dark</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Broadsheet Light</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] overflow-x-auto w-fit max-w-full">
        {(
          [
            ['automation', 'Automation Rules'],
            ['sources', `RSS Sources (${sources.length})`],
            ['firebase', 'Firebase Sync'],
            ['logs', 'Execution Logs'],
            ['android', 'Android APK & 24/7 Cron'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === id
                ? 'bg-white dark:bg-[#142038] text-slate-900 dark:text-[#E5C65C] shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: AUTOMATION RULES */}
      {tab === 'automation' && (
        <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-6 max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1E2D4A]">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
                Background Scheduler Engine
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Last run: {settings?.lastRunAt ? formatRelativeTime(settings.lastRunAt) : 'Never'}
                {settings?.nextRunAt ? ` · Next scheduled: ${new Date(settings.nextRunAt).toLocaleTimeString()}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onRunCycle}
              disabled={runningCycle}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D4AF37] text-[#9A7B1C] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10 disabled:opacity-50 cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningCycle ? 'Running Cycle…' : 'Run Cycle Now'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="flex items-center justify-between p-4 rounded-lg border border-slate-200 dark:border-[#1E2D4A] cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Enable Auto Scheduler</div>
                <div className="text-xs text-slate-500">Runs discovery &amp; drafting automatically on backend</div>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#D4AF37]"
              />
            </label>

            <label className="flex items-center justify-between p-4 rounded-lg border border-slate-200 dark:border-[#1E2D4A] cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Gemini Search Grounding</div>
                <div className="text-xs text-slate-500">Augment RSS wires with live Google Search discovery</div>
              </div>
              <input
                type="checkbox"
                checked={useSearchGrounding}
                onChange={(e) => setUseSearchGrounding(e.target.checked)}
                className="w-4 h-4 accent-[#D4AF37]"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Publishing Mode
              </label>
              <select
                value={publishMode}
                onChange={(e) => setPublishMode(e.target.value as PublishMode)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                <option value="semi_auto">Semi-Auto (Draft &amp; Queue for Approval)</option>
                <option value="full_auto">Full-Auto (Auto-Publish to Facebook Page)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Discovery Interval (Minutes)
              </label>
              <select
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white font-mono"
              >
                <option value={15}>Every 15 minutes</option>
                <option value={30}>Every 30 minutes</option>
                <option value={60}>Every 60 minutes</option>
                <option value={120}>Every 2 hours</option>
                <option value={240}>Every 4 hours</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Minimum Trend Score ({minTrendScore}/100)
              </label>
              <input
                type="range"
                min={30}
                max={95}
                value={minTrendScore}
                onChange={(e) => setMinTrendScore(Number(e.target.value))}
                className="w-full accent-[#D4AF37]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Max Auto-Posts Per Day
              </label>
              <input
                type="number"
                min={1}
                max={40}
                value={maxPostsPerDay}
                onChange={(e) => setMaxPostsPerDay(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Default Post Language
              </label>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Pashto">Pashto</option>
                <option value="Arabic">Arabic</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Quiet Start (UTC)
                </label>
                <input
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Quiet End (UTC)
                </label>
                <input
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Active Categories</div>
            <div className="flex flex-wrap gap-2">
              {ALL_CATEGORIES.map((c) => {
                const active = categories.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleItem(categories, c, setCategories)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1528] text-white border-[#0B1528] dark:bg-[#142038] dark:text-[#E5C65C] dark:border-[#D4AF37]/60'
                        : 'border-slate-200 dark:border-[#1E2D4A] text-slate-500'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Active Regions</div>
            <div className="flex flex-wrap gap-2">
              {ALL_REGIONS.map((r) => {
                const active = regions.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleItem(regions, r, setRegions)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1528] text-white border-[#0B1528] dark:bg-[#142038] dark:text-[#E5C65C] dark:border-[#D4AF37]/60'
                        : 'border-slate-200 dark:border-[#1E2D4A] text-slate-500'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-[#1E2D4A] flex justify-end">
            <button
              type="button"
              onClick={() => void handleSaveRules()}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving…' : 'Save Automation Rules'}</span>
            </button>
          </div>
        </section>
      )}

      {/* TAB 2: RSS SOURCES */}
      {tab === 'sources' && (
        <div className="space-y-6">
          <section className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
              Add Custom RSS / Atom News Wire
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <input
                type="text"
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder="Publisher name"
                className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
              <input
                type="url"
                value={srcUrl}
                onChange={(e) => setSrcUrl(e.target.value)}
                placeholder="https://example.com/rss.xml"
                className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              />
              <select
                value={srcCategory}
                onChange={(e) => setSrcCategory(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={srcRegion}
                onChange={(e) => setSrcRegion(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
              >
                {ALL_REGIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={srcCountry}
                  onChange={(e) => setSrcCountry(e.target.value)}
                  placeholder="Country"
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
                />
                <select
                  value={srcTier}
                  onChange={(e) => setSrcTier(Number(e.target.value))}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
                >
                  <option value={1}>Tier 1 (Major Wire)</option>
                  <option value={2}>Tier 2 (Regional / Specialist)</option>
                  <option value={3}>Tier 3 (General)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void handleAddSource()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Feed</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-[#1E2D4A] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Publisher</th>
                  <th className="px-4 py-3 font-medium">Desk</th>
                  <th className="px-4 py-3 font-medium">Tier</th>
                  <th className="px-4 py-3 font-medium">Last Fetch</th>
                  <th className="px-4 py-3 font-medium text-right">Enabled</th>
                  <th className="px-4 py-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D4A]">
                {sources.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-[#111C31]/60">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">{s.url}</div>
                      {s.lastError && (
                        <div className="text-[11px] text-red-500 mt-0.5 truncate max-w-xs">
                          {s.lastError}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {s.category} · {s.region}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      T{s.tier}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {s.lastFetchedAt ? formatRelativeTime(s.lastFetchedAt) : 'Pending'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={(e) => void handleToggleSource(s.id, e.target.checked)}
                        className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteSource(s.id)}
                        aria-label={`Delete ${s.name}`}
                        className="text-slate-400 hover:text-red-500 cursor-pointer p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 3: FIREBASE SYNC */}
      {tab === 'firebase' && (
        <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-6 max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1E2D4A]">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-[#9A7B1C] dark:text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
                  Firebase Project: {firebaseConfig.projectId}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {firebaseConnDetail}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onFirebaseTest}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-[#2A3B5E] text-slate-700 dark:text-slate-200 hover:border-[#D4AF37] cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${firebaseConnState === 'checking' ? 'animate-spin' : ''}`} />
              <span>Test Firestore</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2D4A]">
              <div className="text-slate-500">Auth Domain</div>
              <div className="font-mono text-slate-900 dark:text-white mt-0.5 truncate">
                {firebaseConfig.authDomain}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2D4A]">
              <div className="text-slate-500">Firestore Status</div>
              <div
                className={`font-medium capitalize mt-0.5 ${
                  firebaseConnState === 'reachable'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : firebaseConnState === 'permission_denied'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                {firebaseConnState.replace('_', ' ')}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1E2D4A]">
              <div className="text-slate-500">Signed-in Account</div>
              <div className="text-slate-900 dark:text-white mt-0.5 truncate">
                {firebaseEmail || 'Not signed in'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {firebaseEmail ? (
              <>
                <button
                  type="button"
                  onClick={onFirebaseSync}
                  disabled={syncingFirebase}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {syncingFirebase ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  <span>{syncingFirebase ? 'Syncing to Firestore…' : 'Sync Workspace to Firestore Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={onFirebaseSignOut}
                  className="px-3.5 py-2.5 rounded-lg text-xs border border-slate-200 dark:border-[#1E2D4A] text-slate-600 dark:text-slate-300 hover:text-red-500 cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onFirebaseSignIn}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 cursor-pointer"
              >
                <span>Sign in with Google to Sync Firestore</span>
              </button>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-[#1E2D4A]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Recommended Firestore Security Rules (paste in Firebase Console → Firestore → Rules)
              </h3>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(RECOMMENDED_FIRESTORE_RULES);
                    onNotify('info', 'Copied Firestore security rules.');
                  } catch {
                    onNotify('error', 'Could not copy automatically.');
                  }
                }}
                className="inline-flex items-center gap-1 text-xs text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Rules</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-slate-100 dark:bg-[#070D19] border border-slate-200 dark:border-[#1E2D4A] font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto leading-relaxed">
              {RECOMMENDED_FIRESTORE_RULES}
            </pre>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              In Firebase Console for <strong>{firebaseConfig.projectId}</strong>, enable <strong>Authentication → Sign-in method → Google</strong> and add both preview domains under <strong>Authentication → Settings → Authorized domains</strong>:{' '}
              <code className="font-mono">ais-dev-e4ps22yrd4n5nnfub575bu-563665835493.asia-southeast1.run.app</code> and{' '}
              <code className="font-mono">ais-pre-e4ps22yrd4n5nnfub575bu-563665835493.asia-southeast1.run.app</code>.
            </p>
          </div>
        </section>
      )}

      {/* TAB 4: EXECUTION LOGS */}
      {tab === 'logs' && (
        <section className="rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E2D4A] flex items-center justify-between gap-3">
            <h2 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white">
              Cloud Backend Logs
            </h2>
            <select
              value={logLevel}
              onChange={(e) => {
                setLogLevel(e.target.value);
                onRefreshLogs(e.target.value);
              }}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white"
            >
              <option value="all">All levels</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
            </select>
          </div>
          {logs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No logs recorded for this filter.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-[#1E2D4A] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Timestamp</th>
                    <th className="px-4 py-2.5 font-medium">Stage</th>
                    <th className="px-4 py-2.5 font-medium">Level</th>
                    <th className="px-5 py-2.5 font-medium">Event</th>
                    <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E2D4A]">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 capitalize text-slate-700 dark:text-slate-300">
                        {l.stage}
                      </td>
                      <td
                        className={`px-4 py-2.5 capitalize font-medium ${
                          l.level === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : l.level === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {l.level}
                      </td>
                      <td className="px-5 py-2.5 text-slate-800 dark:text-slate-200">
                        <div>{l.message}</div>
                        {l.details && (
                          <div className="text-[11px] text-slate-500 mt-0.5 break-all">{l.details}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right text-slate-500 whitespace-nowrap">
                        {l.durationMs ? `${(l.durationMs / 1000).toFixed(1)}s` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: ANDROID APK & 24/7 GITHUB ACTIONS */}
      {tab === 'android' && (
        <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] space-y-5 max-w-4xl text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[#9A7B1C] dark:text-[#D4AF37]" />
            <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
              Android APK &amp; 24/7 Cloud Automation Guide
            </h2>
          </div>

          <p className="leading-relaxed text-xs sm:text-sm">
            This repository is pre-configured with <strong>Capacitor</strong> and two ready-to-run <strong>GitHub Actions</strong> workflows so you can generate Android APK files and keep news automation running 24/7 even when your phone is turned off.
          </p>

          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. Build Your Android APK on GitHub Actions
            </h3>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>Push this project to your GitHub repository (<code className="font-mono">main</code> branch).</li>
              <li>
                In GitHub <strong>Settings → Secrets and variables → Actions</strong>, add{' '}
                <code className="font-mono">VITE_API_BASE_URL</code> set to your deployed BM NEWS backend URL (e.g. your Cloud Run URL).
              </li>
              <li>
                Open the <strong>Actions</strong> tab and run <strong>Build BM NEWS Android APK</strong>.
              </li>
              <li>
                Download <code className="font-mono">bm-news-android-debug-apk</code> from the workflow artifacts and install it on your Android phone.
              </li>
            </ol>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#1E2D4A]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              2. Keep Automation Running When Your Phone Is Off
            </h3>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                Set <code className="font-mono">CRON_SECRET</code> (any long random password) in both your Cloud backend secrets and GitHub Actions secrets.
              </li>
              <li>
                Set <code className="font-mono">BM_NEWS_BACKEND_URL</code> in GitHub Actions secrets to your deployed server URL.
              </li>
              <li>
                The included <strong>BM NEWS 24/7 Cloud Automation Trigger</strong> workflow runs every hour via GitHub Actions cron and securely calls{' '}
                <code className="font-mono">POST /api/automation/run</code> with your Bearer token.
              </li>
            </ol>
          </div>
        </section>
      )}
    </div>
  );
}
