import { graphVersion } from '@/lib/env';
import { appSecretProof } from '@/lib/meta/signature';

/** Calls to Meta's Graph API: sending replies, reading profiles, and the Facebook Login exchange. */

export class GraphError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: number,
    public subcode?: number,
  ) {
    super(message);
    this.name = 'GraphError';
  }
  /** The page token stopped working (password change, app removed, admin lost access). */
  get needsReconnect(): boolean {
    return this.code === 190 || this.code === 102;
  }
  /** Meta is asking us to slow down. The work should pause and continue later. */
  get rateLimited(): boolean {
    return this.status === 429 || [4, 17, 32, 613, 80006].includes(this.code ?? -1);
  }
}

const base = () => `https://graph.facebook.com/${graphVersion()}`;

interface CallOptions {
  method?: 'GET' | 'POST';
  token?: string;
  query?: Record<string, string>;
  body?: unknown;
}

export async function call<T>(path: string, { method = 'GET', token, query = {}, body }: CallOptions = {}): Promise<T> {
  const url = new URL(base() + path);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    const secret = process.env.META_APP_SECRET;
    if (secret) url.searchParams.set('appsecret_proof', appSecretProof(token, secret));
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const json = (await response.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_subcode?: number } };
  if (!response.ok || json.error) {
    const e = json.error ?? {};
    throw new GraphError(e.message ?? `Meta answered ${response.status}`, response.status, e.code, e.error_subcode);
  }
  return json as T;
}

// ---------------------------------------------------------------- sending

export interface SendOptions {
  pageId: string;
  token: string;
  text: string;
}

/** Sends a Messenger or Instagram direct message. `humanAgent` extends the reply window from 24 hours to 7 days. */
export async function sendMessage(o: SendOptions & { recipientId: string; platform: 'messenger' | 'instagram'; humanAgent?: boolean }) {
  const body: Record<string, unknown> = { recipient: { id: o.recipientId }, message: { text: o.text } };
  if (o.humanAgent) {
    body.messaging_type = 'MESSAGE_TAG';
    body.tag = 'HUMAN_AGENT';
  } else if (o.platform === 'messenger') {
    body.messaging_type = 'RESPONSE';
  }
  const r = await call<{ message_id: string }>(`/${o.pageId}/messages`, { method: 'POST', token: o.token, body });
  return r.message_id;
}

/** Sends one direct message to the person who wrote a comment (Meta allows one per comment, within 7 days). */
export async function sendPrivateReply(o: SendOptions & { commentId: string }) {
  const r = await call<{ message_id: string }>(`/${o.pageId}/messages`, {
    method: 'POST',
    token: o.token,
    body: { recipient: { comment_id: o.commentId }, message: { text: o.text } },
  });
  return r.message_id;
}

/** Replies publicly under a comment. Facebook and Instagram use different endpoints for the same thing. */
export async function replyToComment(o: { platform: 'messenger' | 'instagram'; commentId: string; token: string; text: string }) {
  const edge = o.platform === 'instagram' ? 'replies' : 'comments';
  const r = await call<{ id: string }>(`/${o.commentId}/${edge}`, {
    method: 'POST',
    token: o.token,
    body: { message: o.text },
  });
  return r.id;
}

// ---------------------------------------------------------------- profiles

/** Looks up a customer's name and photo. Best effort: Meta does not share this for every customer. */
export async function getProfile(platform: 'messenger' | 'instagram', userId: string, token: string) {
  const fields = platform === 'instagram' ? 'name,username,profile_pic' : 'first_name,last_name,profile_pic';
  const p = await call<{ name?: string; username?: string; first_name?: string; last_name?: string; profile_pic?: string }>(
    `/${userId}`,
    { token, query: { fields } },
  );
  const name = p.name ?? [p.first_name, p.last_name].filter(Boolean).join(' ');
  return { name: name || null, username: p.username ?? null, avatar_url: p.profile_pic ?? null };
}

// ---------------------------------------------------------------- Facebook Login for Business

export const LOGIN_SCOPES = [
  'pages_show_list',
  'pages_messaging',
  'pages_manage_metadata',
  'pages_read_engagement',
  'pages_read_user_content',
  'pages_manage_engagement',
  'instagram_basic',
  'instagram_manage_messages',
  'instagram_manage_comments',
  'business_management',
];

export function loginUrl(redirectUri: string, state: string): string {
  const url = new URL(`https://www.facebook.com/${graphVersion()}/dialog/oauth`);
  url.searchParams.set('client_id', process.env.META_APP_ID ?? '');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('response_type', 'code');
  const configId = process.env.META_LOGIN_CONFIG_ID;
  if (configId) url.searchParams.set('config_id', configId);
  else url.searchParams.set('scope', LOGIN_SCOPES.join(','));
  return url.toString();
}

/** Trades the one-time code from Facebook for a long-lived user token. */
export async function exchangeCode(code: string, redirectUri: string): Promise<string> {
  const app = { client_id: process.env.META_APP_ID ?? '', client_secret: process.env.META_APP_SECRET ?? '' };
  const short = await call<{ access_token: string }>('/oauth/access_token', {
    query: { ...app, redirect_uri: redirectUri, code },
  });
  const long = await call<{ access_token: string }>('/oauth/access_token', {
    query: { ...app, grant_type: 'fb_exchange_token', fb_exchange_token: short.access_token },
  });
  return long.access_token;
}

export interface ConnectedPage {
  id: string;
  name: string;
  access_token: string;
  instagram?: { id: string; username?: string; name?: string };
}

/** Lists the Pages the person ticked in the Facebook dialog, with each Page's own token and linked Instagram account. */
export async function listPages(userToken: string): Promise<ConnectedPage[]> {
  const pages: ConnectedPage[] = [];
  let after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const query: Record<string, string> = {
      fields: 'id,name,access_token,instagram_business_account{id,username,name}',
      limit: '100',
    };
    if (after) query.after = after;
    const r = await call<{
      data: { id: string; name: string; access_token?: string; instagram_business_account?: { id: string; username?: string; name?: string } }[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>('/me/accounts', { token: userToken, query });
    for (const p of r.data ?? []) {
      if (!p.access_token) continue;
      pages.push({ id: p.id, name: p.name, access_token: p.access_token, instagram: p.instagram_business_account });
    }
    after = r.paging?.next ? r.paging.cursors?.after : undefined;
    if (!after) break;
  }
  return pages;
}

/** Tells Meta to start sending this Page's messages and comments to our webhook. */
export async function subscribePage(pageId: string, pageToken: string) {
  await call(`/${pageId}/subscribed_apps`, {
    method: 'POST',
    token: pageToken,
    query: { subscribed_fields: 'messages,messaging_postbacks,message_echoes,feed' },
  });
}
