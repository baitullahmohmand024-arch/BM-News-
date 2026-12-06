import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { BrandReferencesScreen } from './components/screens/BrandReferencesScreen';
import { DashboardScreen } from './components/screens/DashboardScreen';
import { FacebookConnectionScreen } from './components/screens/FacebookConnectionScreen';
import { GlobalNewsScreen } from './components/screens/GlobalNewsScreen';
import { NewsAnalysisScreen } from './components/screens/NewsAnalysisScreen';
import { PostStudioScreen } from './components/screens/PostStudioScreen';
import { PublishingHistoryScreen } from './components/screens/PublishingHistoryScreen';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { TrendingNewsScreen } from './components/screens/TrendingNewsScreen';
import { ToastContainer, type ToastItem } from './components/Toast';
import { api } from './lib/api';
import {
  auth,
  signInWithGoogle,
  signOutFirebase,
  syncWorkspaceToFirestore,
  testFirestoreConnection,
  type FirestoreConnectionState,
} from './lib/firebase';
import type {
  AutomationLog,
  AutomationSettings,
  BrandReference,
  DashboardStats,
  MetaConnection,
  NewsSource,
  NewsStory,
  ScreenId,
  SocialPost,
  StoryStatus,
} from './types/news';

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('bm_news_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [stories, setStories] = useState<NewsStory[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [brandRefs, setBrandRefs] = useState<BrandReference[]>([]);
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [meta, setMeta] = useState<MetaConnection | null>(null);
  const [logs, setLogs] = useState<AutomationLog[]>([]);

  const [studioStory, setStudioStory] = useState<NewsStory | null>(null);
  const [auditStory, setAuditStory] = useState<NewsStory | null>(null);

  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [runningCycle, setRunningCycle] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [fbConnState, setFbConnState] = useState<FirestoreConnectionState>('checking');
  const [fbConnDetail, setFbConnDetail] = useState('Checking Firestore connectivity…');
  const [syncingFirebase, setSyncingFirebase] = useState(false);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('bm_news_theme', theme);
    } catch {
      // ignore storage failure in private contexts
    }
  }, [theme]);

  const loadAll = useCallback(async () => {
    try {
      const [dashRes, storiesRes, postsRes, refsRes, sourcesRes, logsRes] = await Promise.all([
        api.getDashboard(),
        api.getStories({ limit: 150, sort: 'score' }),
        api.getPosts(),
        api.getBrandRefs(),
        api.getSources(),
        api.getLogs('all', 120),
      ]);
      setStats(dashRes.stats);
      setSettings(dashRes.settings);
      setMeta(dashRes.meta);
      setStories(storiesRes.stories);
      setPosts(postsRes.posts);
      setBrandRefs(refsRes.brandRefs);
      setSources(sourcesRes.sources);
      setLogs(logsRes.logs);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load BM NEWS data.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runFirebaseCheck = useCallback(async () => {
    setFbConnState('checking');
    const res = await testFirestoreConnection();
    setFbConnState(res.state);
    setFbConnDetail(res.detail);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
    });
    void runFirebaseCheck();
    return unsub;
  }, [runFirebaseCheck]);

  const handleFirebaseSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      notify('success', `Signed in to Firebase as ${user.email || user.displayName || 'User'}.`);
      void runFirebaseCheck();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      notify('error', msg);
    }
  };

  const handleFirebaseSignOut = async () => {
    try {
      await signOutFirebase();
      notify('info', 'Signed out of Firebase.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  const handleFirebaseSync = async () => {
    if (!fbUser) {
      notify('error', 'Sign in with Google first to sync your workspace to Firestore.');
      return;
    }
    setSyncingFirebase(true);
    try {
      const res = await syncWorkspaceToFirestore({
        uid: fbUser.uid,
        email: fbUser.email,
        displayName: fbUser.displayName,
        stories,
        posts,
        brandRefs,
        settings,
      });
      notify(
        'success',
        `Synced to Firestore: ${res.storiesSynced} stories, ${res.postsSynced} posts, ${res.refsSynced} brand styles.`
      );
      setFbConnState('reachable');
      setFbConnDetail(`Synced with Firestore (tailormat-247fc) as ${fbUser.email || fbUser.uid}.`);
    } catch (err) {
      notify(
        'error',
        `Firestore sync failed: ${err instanceof Error ? err.message : 'Check Firestore rules in Settings → Firebase Sync.'}`
      );
    } finally {
      setSyncingFirebase(false);
    }
  };

  // Listen for iframe-safe Meta OAuth popup callback messages
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) return;
      if (event.data?.type === 'BM_META_OAUTH_SUCCESS') {
        notify('success', event.data.message || 'Facebook Page connected!');
        void api.getMetaStatus().then(({ meta: m }) => setMeta(m));
      } else if (event.data?.type === 'BM_META_OAUTH_ERROR') {
        notify('error', event.data.message || 'Meta authorization failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [notify]);

  const handleRunDiscovery = async () => {
    if (discovering) return;
    setDiscovering(true);
    try {
      const res = await api.runDiscovery();
      await loadAll();
      notify(
        'success',
        `Discovered ${res.newStoriesAdded} new stories (${res.clustersMerged} merged, ${res.duplicatesSkipped} duplicates skipped) in ${(res.durationMs / 1000).toFixed(1)}s.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Global news discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const handleRunFullCycle = async () => {
    if (runningCycle) return;
    setRunningCycle(true);
    try {
      const { summary } = await api.runAutomationCycle();
      await loadAll();
      if (summary.skipped) {
        notify('info', summary.reason || 'Automation cycle already in progress.');
      } else {
        const parts = [`Cycle finished in ${(summary.durationMs / 1000).toFixed(1)}s.`];
        if (summary.autoDraftedPostId) parts.push('Auto-drafted & queued top story.');
        if (summary.autoPublishedPostId) parts.push(`Published FB Post ${summary.autoPublishedPostId}.`);
        if (summary.publishError) parts.push(`Publish error: ${summary.publishError}`);
        notify(summary.publishError ? 'error' : 'success', parts.join(' '));
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Automation cycle failed.');
    } finally {
      setRunningCycle(false);
    }
  };

  const handleCreatePostFromStory = (story: NewsStory) => {
    setStudioStory(story);
    setScreen('post-studio');
  };

  const handleInspectStory = (story: NewsStory) => {
    setAuditStory(story);
    setScreen('analysis');
  };

  const handleUpdateStoryStatus = async (id: string, status: StoryStatus) => {
    try {
      await api.updateStoryStatus(id, status);
      setStories((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
      if (status === 'dismissed') notify('info', 'Story dismissed from active wire.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update story status.');
    }
  };

  const handleRefreshLogs = async (level: string) => {
    try {
      const { logs: next } = await api.getLogs(level, 120);
      setLogs(next);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <Layout
        activeScreen={screen}
        onNavigate={setScreen}
        onRunDiscovery={() => void handleRunDiscovery()}
        discovering={discovering}
        queuedCount={stats?.queuedPosts ?? 0}
        metaConnected={Boolean(meta?.connected)}
        firebaseEmail={fbUser?.email || fbUser?.displayName || null}
        onFirebaseSignIn={() => void handleFirebaseSignIn()}
        onFirebaseSignOut={() => void handleFirebaseSignOut()}
      >
        {screen === 'dashboard' && (
          <DashboardScreen
            stats={stats}
            topStories={stories.slice(0, 6)}
            recentLogs={logs.slice(0, 8)}
            settings={settings}
            meta={meta}
            loading={loading}
            discovering={discovering}
            runningCycle={runningCycle}
            onRunDiscovery={() => void handleRunDiscovery()}
            onRunFullCycle={() => void handleRunFullCycle()}
            onNavigate={setScreen}
            onCreatePostFromStory={handleCreatePostFromStory}
          />
        )}

        {screen === 'global-news' && (
          <GlobalNewsScreen
            stories={stories}
            loading={loading}
            discovering={discovering}
            onRunDiscovery={() => void handleRunDiscovery()}
            onCreatePost={handleCreatePostFromStory}
            onUpdateStatus={(id, st) => void handleUpdateStoryStatus(id, st)}
            onInspectStory={handleInspectStory}
          />
        )}

        {screen === 'trending' && (
          <TrendingNewsScreen
            stories={stories}
            minTrendScore={settings?.minTrendScore ?? 68}
            discovering={discovering}
            onRunDiscovery={() => void handleRunDiscovery()}
            onCreatePost={handleCreatePostFromStory}
            onInspectStory={handleInspectStory}
          />
        )}

        {screen === 'analysis' && (
          <NewsAnalysisScreen
            stats={stats}
            stories={stories}
            selectedStory={auditStory}
            onSelectStory={setAuditStory}
            onCreatePost={handleCreatePostFromStory}
          />
        )}

        {screen === 'post-studio' && (
          <PostStudioScreen
            stories={stories}
            brandRefs={brandRefs}
            initialStory={studioStory}
            meta={meta}
            onNotify={notify}
            onPostSaved={() => void loadAll()}
          />
        )}

        {screen === 'brand-refs' && (
          <BrandReferencesScreen
            brandRefs={brandRefs}
            onChange={setBrandRefs}
            onNotify={notify}
          />
        )}

        {screen === 'facebook' && (
          <FacebookConnectionScreen
            meta={meta}
            onUpdate={setMeta}
            onNotify={notify}
          />
        )}

        {screen === 'history' && (
          <PublishingHistoryScreen
            posts={posts}
            onRefresh={() => void loadAll()}
            onNotify={notify}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            sources={sources}
            logs={logs}
            theme={theme}
            runningCycle={runningCycle}
            onToggleTheme={setTheme}
            onSettingsUpdated={setSettings}
            onSourcesUpdated={setSources}
            onRunCycle={() => void handleRunFullCycle()}
            onRefreshLogs={(lvl) => void handleRefreshLogs(lvl)}
            onNotify={notify}
            firebaseEmail={fbUser?.email || fbUser?.displayName || null}
            firebaseConnState={fbConnState}
            firebaseConnDetail={fbConnDetail}
            syncingFirebase={syncingFirebase}
            onFirebaseSignIn={() => void handleFirebaseSignIn()}
            onFirebaseSignOut={() => void handleFirebaseSignOut()}
            onFirebaseTest={() => void runFirebaseCheck()}
            onFirebaseSync={() => void handleFirebaseSync()}
          />
        )}
      </Layout>

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
