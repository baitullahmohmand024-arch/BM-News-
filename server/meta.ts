import type { MetaConnection, MetaPageOption, SocialPost } from '../src/types/news.ts';
import { addLog, db, getPostById } from './db.ts';

const GRAPH_VERSION = 'v21.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;

const DEV_APP_URL =
  process.env.APP_URL ||
  'https://ais-dev-e4ps22yrd4n5nnfub575bu-563665835493.asia-southeast1.run.app';
const SHARED_APP_URL =
  'https://ais-pre-e4ps22yrd4n5nnfub575bu-563665835493.asia-southeast1.run.app';

export function getMetaCallbackUrls() {
  const base = DEV_APP_URL.replace(/\/+$/, '');
  const shared = SHARED_APP_URL.replace(/\/+$/, '');
  return {
    redirectUri: `${base}/api/meta/callback`,
    devCallbackUrl: `${base}/api/meta/callback`,
    sharedCallbackUrl: `${shared}/api/meta/callback`,
  };
}

interface StoredMetaRow {
  page_id: string | null;
  page_name: string | null;
  page_category: string | null;
  page_link: string | null;
  page_access_token: string | null;
  user_access_token: string | null;
  followers_count: number | null;
  token_expires_at: string | null;
  available_pages_json: string;
  last_verified_at: string | null;
  last_error: string | null;
}

function getStoredMetaRow(): StoredMetaRow | undefined {
  return db.prepare('SELECT * FROM meta_connection WHERE id = 1').get() as StoredMetaRow | undefined;
}

function getActiveCredentials(): {
  source: 'oauth' | 'env' | 'none';
  pageId: string | null;
  accessToken: string | null;
  row?: StoredMetaRow;
} {
  const row = getStoredMetaRow();
  if (row?.page_id && row?.page_access_token) {
    return { source: 'oauth', pageId: row.page_id, accessToken: row.page_access_token, row };
  }
  if (process.env.META_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN) {
    return {
      source: 'env',
      pageId: process.env.META_PAGE_ID.trim(),
      accessToken: process.env.META_PAGE_ACCESS_TOKEN.trim(),
      row,
    };
  }
  return { source: 'none', pageId: null, accessToken: null, row };
}

export function getMetaConnectionStatus(): MetaConnection {
  const { devCallbackUrl, sharedCallbackUrl } = getMetaCallbackUrls();
  const oauthConfigured = Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  const creds = getActiveCredentials();
  const row = creds.row;

  if (creds.source === 'none') {
    return {
      connected: false,
      source: 'none',
      oauthConfigured,
      tokenStatus: 'unconfigured',
      availablePages: [],
      lastError: row?.last_error ?? null,
      devCallbackUrl,
      sharedCallbackUrl,
    };
  }

  let tokenStatus: MetaConnection['tokenStatus'] = 'valid';
  if (row?.last_error) {
    tokenStatus = 'error';
  }
  if (row?.token_expires_at) {
    const expMs = Date.parse(row.token_expires_at);
    if (Number.isFinite(expMs)) {
      const daysLeft = (expMs - Date.now()) / (1000 * 3600 * 24);
      if (daysLeft <= 0) tokenStatus = 'expired';
      else if (daysLeft <= 7) tokenStatus = 'expiring_soon';
    }
  }

  let availablePages: MetaPageOption[] = [];
  try {
    const parsed = JSON.parse(row?.available_pages_json || '[]') as Array<{
      id: string;
      name: string;
      category?: string;
    }>;
    availablePages = parsed.map((p) => ({ id: p.id, name: p.name, category: p.category }));
  } catch {
    availablePages = [];
  }

  return {
    connected: tokenStatus !== 'expired',
    source: creds.source,
    oauthConfigured,
    pageId: creds.pageId,
    pageName: row?.page_name || (creds.source === 'env' ? `Page ${creds.pageId}` : null),
    pageCategory: row?.page_category ?? null,
    pageLink: row?.page_link ?? null,
    followersCount: row?.followers_count ?? null,
    tokenExpiresAt: row?.token_expires_at ?? null,
    tokenStatus,
    lastVerifiedAt: row?.last_verified_at ?? null,
    lastError: row?.last_error ?? null,
    availablePages,
    devCallbackUrl,
    sharedCallbackUrl,
  };
}

export function buildMetaOAuthUrl(state: string): string {
  const appId = process.env.META_APP_ID;
  if (!appId || !process.env.META_APP_SECRET) {
    throw new Error(
      'META_APP_ID and META_APP_SECRET are not set. Add them in Settings > Secrets to enable Facebook OAuth.'
    );
  }
  const { redirectUri } = getMetaCallbackUrls();
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
    scope: 'pages_show_list,pages_read_engagement,pages_manage_posts',
  });
  return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
}

export async function completeMetaOAuthCallback(code: string): Promise<{ pageName: string; pageId: string }> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error('META_APP_ID and META_APP_SECRET are required to complete OAuth.');
  }
  const { redirectUri } = getMetaCallbackUrls();

  // 1. Exchange code for short-lived user access token
  const tokenParams = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    client_secret: appSecret,
    code,
  });
  const tokenResp = await fetch(`${GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`);
  const tokenJson = (await tokenResp.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: { message: string; code?: number };
  };
  if (!tokenResp.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error?.message || 'Failed to exchange Meta authorization code.');
  }

  // 2. Exchange for long-lived user access token (~60 days)
  let longToken = tokenJson.access_token;
  let expiresAt: string | null = tokenJson.expires_in
    ? new Date(Date.now() + tokenJson.expires_in * 1000).toISOString()
    : null;

  const llParams = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: tokenJson.access_token,
  });
  const llResp = await fetch(`${GRAPH_BASE}/oauth/access_token?${llParams.toString()}`);
  if (llResp.ok) {
    const llJson = (await llResp.json()) as { access_token?: string; expires_in?: number };
    if (llJson.access_token) {
      longToken = llJson.access_token;
      if (llJson.expires_in) {
        expiresAt = new Date(Date.now() + llJson.expires_in * 1000).toISOString();
      }
    }
  }

  // 3. Retrieve Facebook Pages the user manages (returns non-expiring Page tokens when requested with long-lived user token)
  const pagesResp = await fetch(
    `${GRAPH_BASE}/me/accounts?fields=id,name,category,access_token,link,followers_count&access_token=${encodeURIComponent(longToken)}`
  );
  const pagesJson = (await pagesResp.json()) as {
    data?: Array<{
      id: string;
      name: string;
      category?: string;
      access_token: string;
      link?: string;
      followers_count?: number;
    }>;
    error?: { message: string };
  };

  if (!pagesResp.ok || !pagesJson.data || pagesJson.data.length === 0) {
    throw new Error(
      pagesJson.error?.message ||
        'No manageable Facebook Pages were returned. Make sure you granted pages_show_list and pages_manage_posts permissions.'
    );
  }

  const primary = pagesJson.data[0];
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO meta_connection (
      id, page_id, page_name, page_category, page_link, page_access_token, user_access_token,
      followers_count, token_expires_at, available_pages_json, last_verified_at, last_error, updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    ON CONFLICT(id) DO UPDATE SET
      page_id = excluded.page_id,
      page_name = excluded.page_name,
      page_category = excluded.page_category,
      page_link = excluded.page_link,
      page_access_token = excluded.page_access_token,
      user_access_token = excluded.user_access_token,
      followers_count = excluded.followers_count,
      token_expires_at = excluded.token_expires_at,
      available_pages_json = excluded.available_pages_json,
      last_verified_at = excluded.last_verified_at,
      last_error = NULL,
      updated_at = excluded.updated_at
  `).run(
    primary.id,
    primary.name,
    primary.category ?? null,
    primary.link ?? null,
    primary.access_token,
    longToken,
    primary.followers_count ?? null,
    expiresAt,
    JSON.stringify(pagesJson.data),
    nowIso,
    nowIso
  );

  addLog({
    stage: 'publish',
    level: 'info',
    message: `Connected Facebook Page "${primary.name}" (${primary.id}) via official Meta Graph API.`,
  });

  return { pageName: primary.name, pageId: primary.id };
}

export function selectMetaPage(pageId: string): MetaConnection {
  const row = getStoredMetaRow();
  if (!row) throw new Error('No Meta OAuth session stored.');
  const pages = JSON.parse(row.available_pages_json || '[]') as Array<{
    id: string;
    name: string;
    category?: string;
    access_token: string;
    link?: string;
    followers_count?: number;
  }>;
  const target = pages.find((p) => p.id === pageId);
  if (!target) throw new Error('Requested Facebook Page was not found in authorized pages.');

  db.prepare(`
    UPDATE meta_connection
    SET page_id = ?, page_name = ?, page_category = ?, page_link = ?, page_access_token = ?, followers_count = ?, last_error = NULL, updated_at = ?
    WHERE id = 1
  `).run(
    target.id,
    target.name,
    target.category ?? null,
    target.link ?? null,
    target.access_token,
    target.followers_count ?? null,
    new Date().toISOString()
  );

  return getMetaConnectionStatus();
}

export function disconnectMetaPage(): MetaConnection {
  db.prepare('DELETE FROM meta_connection WHERE id = 1').run();
  addLog({
    stage: 'publish',
    level: 'info',
    message: 'Disconnected Facebook Page OAuth session.',
  });
  return getMetaConnectionStatus();
}

export async function verifyMetaConnection(): Promise<MetaConnection> {
  const creds = getActiveCredentials();
  if (creds.source === 'none' || !creds.pageId || !creds.accessToken) {
    throw new Error(
      'Facebook Page is not connected. Configure META_APP_ID & META_APP_SECRET (or META_PAGE_ID & META_PAGE_ACCESS_TOKEN) in Settings > Secrets.'
    );
  }

  const url = `${GRAPH_BASE}/${encodeURIComponent(creds.pageId)}?fields=id,name,category,link,followers_count&access_token=${encodeURIComponent(creds.accessToken)}`;
  const resp = await fetch(url);
  const data = (await resp.json()) as {
    id?: string;
    name?: string;
    category?: string;
    link?: string;
    followers_count?: number;
    error?: { message: string; code?: number; error_subcode?: number };
  };

  const nowIso = new Date().toISOString();
  if (!resp.ok || data.error) {
    const isExpired = data.error?.code === 190;
    const errText = isExpired
      ? `Meta token expired or invalid (Error 190): ${data.error?.message}. Please reconnect your Facebook Page.`
      : `Meta Graph API error${data.error?.code ? ` (${data.error.code})` : ''}: ${data.error?.message || resp.statusText}`;

    db.prepare(`
      INSERT INTO meta_connection (id, page_id, last_verified_at, last_error, updated_at)
      VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET last_verified_at = excluded.last_verified_at, last_error = excluded.last_error, updated_at = excluded.updated_at
    `).run(creds.pageId, nowIso, errText, nowIso);

    addLog({ stage: 'publish', level: 'error', message: 'Meta connection verification failed.', details: errText });
    throw new Error(errText);
  }

  db.prepare(`
    INSERT INTO meta_connection (id, page_id, page_name, page_category, page_link, followers_count, last_verified_at, last_error, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, NULL, ?)
    ON CONFLICT(id) DO UPDATE SET
      page_name = excluded.page_name,
      page_category = excluded.page_category,
      page_link = excluded.page_link,
      followers_count = excluded.followers_count,
      last_verified_at = excluded.last_verified_at,
      last_error = NULL,
      updated_at = excluded.updated_at
  `).run(
    data.id || creds.pageId,
    data.name || null,
    data.category || null,
    data.link || null,
    data.followers_count ?? null,
    nowIso,
    nowIso
  );

  addLog({
    stage: 'publish',
    level: 'info',
    message: `Verified Meta Graph API connection for "${data.name || creds.pageId}".`,
  });

  return getMetaConnectionStatus();
}

/**
 * Publishes a saved SocialPost to the connected Facebook Page via the official Meta Graph API.
 * Strictly enforces duplicate prevention via storyHash and NEVER fakes a successful publish.
 */
export async function publishPostToFacebook(postId: string, overrideGraphicDataUrl?: string | null): Promise<SocialPost> {
  const post = getPostById(postId);
  if (!post) throw new Error('Post not found.');

  // Strict duplicate prevention check
  const existingPublished = db
    .prepare("SELECT id, fb_post_id FROM posts WHERE story_hash = ? AND status = 'published' AND id != ?")
    .get(post.storyHash, post.id) as { id: string; fb_post_id: string | null } | undefined;

  if (existingPublished) {
    const dupErr = `Duplicate publish blocked: this story hash (${post.storyHash}) was already published as Facebook post ${existingPublished.fb_post_id || existingPublished.id}.`;
    addLog({ stage: 'publish', level: 'warning', message: dupErr });
    throw new Error(dupErr);
  }

  const creds = getActiveCredentials();
  if (creds.source === 'none' || !creds.pageId || !creds.accessToken) {
    const msg =
      'Cannot publish: no Facebook Page is connected. Connect your Page in the Facebook Connection screen or set META_PAGE_ID and META_PAGE_ACCESS_TOKEN in Settings > Secrets.';
    db.prepare('UPDATE posts SET status = ?, error_message = ?, updated_at = ? WHERE id = ?').run(
      'failed',
      msg,
      new Date().toISOString(),
      post.id
    );
    addLog({ stage: 'publish', level: 'error', message: `Publish failed for "${post.headline}".`, details: msg });
    throw new Error(msg);
  }

  db.prepare("UPDATE posts SET status = 'publishing', error_message = NULL, updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    post.id
  );

  const hashtagLine = post.hashtags.length ? `\n\n${post.hashtags.join(' ')}` : '';
  const sourceLine = post.sourceUrl && !post.caption.includes(post.sourceUrl)
    ? `\n\nRead original report: ${post.sourceUrl}`
    : '';
  const fullMessage = `${post.headline}\n\n${post.caption}${sourceLine}${hashtagLine}`.trim();

  const graphicToUpload = overrideGraphicDataUrl || post.graphicDataUrl;

  try {
    let fbPostId = '';

    if (graphicToUpload && graphicToUpload.startsWith('data:image/')) {
      const match = graphicToUpload.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) throw new Error('Invalid graphic image data URL.');
      const mimeType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      const ext = mimeType.includes('png') ? 'png' : 'jpg';

      const form = new FormData();
      form.append('source', new Blob([buffer], { type: mimeType }), `bm-news-${post.id}.${ext}`);
      form.append('caption', fullMessage);
      form.append('published', 'true');
      form.append('access_token', creds.accessToken);

      const resp = await fetch(`${GRAPH_BASE}/${encodeURIComponent(creds.pageId)}/photos`, {
        method: 'POST',
        body: form,
      });
      const data = (await resp.json()) as {
        id?: string;
        post_id?: string;
        error?: { message: string; code?: number };
      };
      if (!resp.ok || data.error) {
        const prefix = data.error?.code === 190 ? 'Expired/Invalid Token (Error 190): ' : '';
        throw new Error(`${prefix}${data.error?.message || `HTTP ${resp.status}`}`);
      }
      fbPostId = data.post_id || data.id || '';
    } else {
      const body = new URLSearchParams({
        message: fullMessage,
        access_token: creds.accessToken,
      });
      if (post.sourceUrl && post.sourceUrl.startsWith('http')) {
        body.set('link', post.sourceUrl);
      }

      const resp = await fetch(`${GRAPH_BASE}/${encodeURIComponent(creds.pageId)}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = (await resp.json()) as {
        id?: string;
        error?: { message: string; code?: number };
      };
      if (!resp.ok || data.error) {
        const prefix = data.error?.code === 190 ? 'Expired/Invalid Token (Error 190): ' : '';
        throw new Error(`${prefix}${data.error?.message || `HTTP ${resp.status}`}`);
      }
      fbPostId = data.id || '';
    }

    const nowIso = new Date().toISOString();
    const permalink = fbPostId ? `https://www.facebook.com/${fbPostId}` : null;

    db.prepare(`
      UPDATE posts
      SET status = 'published', fb_post_id = ?, fb_permalink = ?, error_message = NULL, published_at = ?, updated_at = ?
      WHERE id = ?
    `).run(fbPostId, permalink, nowIso, nowIso, post.id);

    if (post.storyId) {
      db.prepare("UPDATE stories SET status = 'published' WHERE id = ?").run(post.storyId);
    }

    addLog({
      stage: 'publish',
      level: 'info',
      message: `Published "${post.headline}" to Facebook Page.`,
      details: `Meta Post ID: ${fbPostId}`,
    });

    return getPostById(post.id)!;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    db.prepare("UPDATE posts SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?").run(
      errMsg,
      new Date().toISOString(),
      post.id
    );
    addLog({
      stage: 'publish',
      level: 'error',
      message: `Facebook publish error for "${post.headline}".`,
      details: errMsg,
    });
    throw new Error(errMsg);
  }
}
