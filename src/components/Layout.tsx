import {
  BarChart3,
  Clock,
  Flame,
  Globe2,
  LayoutDashboard,
  Menu,
  Palette,
  RefreshCw,
  Settings,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { BM_EMBLEM_URL } from '../lib/canvasRenderer';
import type { ScreenId } from '../types/news';

interface NavItem {
  id: ScreenId;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'wire' | 'studio' | 'publish';
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, group: 'wire' },
  { id: 'global-news', label: 'Global News', shortLabel: 'Global', icon: Globe2, group: 'wire' },
  { id: 'trending', label: 'Trending News', shortLabel: 'Trending', icon: Flame, group: 'wire' },
  { id: 'analysis', label: 'News Analysis', shortLabel: 'Analysis', icon: BarChart3, group: 'wire' },
  { id: 'post-studio', label: 'AI Post Studio', shortLabel: 'Studio', icon: Sparkles, group: 'studio' },
  { id: 'brand-refs', label: 'Graphic References', shortLabel: 'Brand', icon: Palette, group: 'studio' },
  { id: 'facebook', label: 'Facebook Connection', shortLabel: 'Meta', icon: Share2, group: 'publish' },
  { id: 'history', label: 'Publishing History', shortLabel: 'History', icon: Clock, group: 'publish' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings, group: 'publish' },
];

const MOBILE_PRIMARY: ScreenId[] = ['dashboard', 'global-news', 'trending', 'post-studio', 'settings'];

interface LayoutProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onRunDiscovery: () => void;
  discovering: boolean;
  queuedCount: number;
  metaConnected: boolean;
  firebaseEmail: string | null;
  onFirebaseSignIn: () => void;
  onFirebaseSignOut: () => void;
  children: ReactNode;
}

export function Layout({
  activeScreen,
  onNavigate,
  onRunDiscovery,
  discovering,
  queuedCount,
  metaConnected,
  firebaseEmail,
  onFirebaseSignIn,
  onFirebaseSignOut,
  children,
}: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeScreen) ?? NAV_ITEMS[0];

  const handleSelect = (id: ScreenId) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const renderNavGroup = (title: string, group: NavItem['group']) => {
    const items = NAV_ITEMS.filter((i) => i.group === group);
    return (
      <div className="mb-6">
        <div className="px-3 mb-2 text-[11px] font-medium tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </div>
        <div className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0B1528] text-white dark:bg-[#142038] dark:text-[#E5C65C]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-[#111C31]'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#D4AF37]' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'history' && queuedCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#C49E2B] dark:text-[#D4AF37]">
                    {queuedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-[#0F172A] dark:bg-[#070D19] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-[#1E2D4A] bg-white dark:bg-[#0B1324] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-[#1E2D4A]">
          <img
            src={BM_EMBLEM_URL}
            alt="BM NEWS emblem"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
          />
          <span className="font-editorial text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            BM NEWS
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Primary newsroom navigation">
          {renderNavGroup('Intelligence Wire', 'wire')}
          {renderNavGroup('Editorial Studio', 'studio')}
          {renderNavGroup('Distribution & Cloud', 'publish')}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-[#1E2D4A] text-xs text-slate-500 dark:text-slate-400 space-y-2.5">
          <div className="flex items-center justify-between">
            <span>Meta Page</span>
            <span className={metaConnected ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}>
              {metaConnected ? 'Connected' : 'Not linked'}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-[#1E2D4A]">
            {firebaseEmail ? (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-slate-700 dark:text-slate-200" title={firebaseEmail}>
                  {firebaseEmail}
                </span>
                <button
                  type="button"
                  onClick={onFirebaseSignOut}
                  className="text-[11px] text-slate-400 hover:text-red-500 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onFirebaseSignIn}
                className="w-full py-1.5 px-2.5 rounded-md border border-slate-200 dark:border-[#1E2D4A] text-slate-700 dark:text-slate-200 hover:border-[#D4AF37] hover:text-[#9A7B1C] dark:hover:text-[#D4AF37] transition-colors text-xs font-medium cursor-pointer"
              >
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0B1324] h-full flex flex-col border-r border-slate-200 dark:border-[#1E2D4A] z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-[#1E2D4A]">
              <div className="flex items-center gap-2.5">
                <img
                  src={BM_EMBLEM_URL}
                  alt="BM NEWS emblem"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-[#D4AF37]/50"
                />
                <span className="font-editorial text-base font-bold text-slate-900 dark:text-white">
                  BM NEWS
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4">
              {renderNavGroup('Intelligence Wire', 'wire')}
              {renderNavGroup('Editorial Studio', 'studio')}
              {renderNavGroup('Distribution & Cloud', 'publish')}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean 3-zone Top Bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 px-4 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1E2D4A] bg-white/95 dark:bg-[#070D19]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                BM NEWS
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 dark:text-white truncate">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRunDiscovery}
              disabled={discovering}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#0B1528] text-white hover:bg-[#142038] dark:bg-[#D4AF37] dark:text-[#070D19] dark:hover:bg-[#E5C65C] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${discovering ? 'animate-spin' : ''}`} />
              <span>{discovering ? 'Scanning…' : 'Run Discovery'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation (compact height <= 56px, well under 15% mobile cap) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 h-14 bg-white dark:bg-[#0B1324] border-t border-slate-200 dark:border-[#1E2D4A] grid grid-cols-5"
      >
        {MOBILE_PRIMARY.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeScreen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-[#0B1528] dark:text-[#D4AF37]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
