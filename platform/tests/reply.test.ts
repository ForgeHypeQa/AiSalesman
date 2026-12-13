import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deliverReply, ReplyError } from '@/lib/inbox/reply';
import { createState, readState } from '@/lib/meta/state';
import { visitorId } from '@/lib/webchat/visitor';

const HOUR = 3600_000;
const NOW = Date.parse('2026-12-13T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * HOUR).toISOString();

interface Call {
  url: URL;
  method: string;
  headers: Record<string, string>;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}
let calls: Call[] = [];
let answer: { status: number; json: unknown } = { status: 200, json: { message_id: 'm_out', id: 'c_out' } };

beforeEach(() => {
  calls = [];
  answer = { status: 200, json: { message_id: 'm_out', id: 'c_out' } };
  process.env.META_APP_SECRET = 'app-secret';
  process.env.META_GRAPH_VERSION = 'v26.0';
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    calls.push({ url: new URL(url), method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify(answer.json), { status: answer.status });
  });
});
afterEach(() => vi.unstubAllGlobals());

const messenger = { kind: 'messenger' as const, external_id: 'PAGE1', meta: {} };
const instagram = { kind: 'instagram' as const, external_id: 'IG1', meta: { page_id: 'PAGE1' } };
const dm = (hours: number) => ({ kind: 'message' as const, thread_key: 'PSID1', last_customer_message_at: hoursAgo(hours) });
const commentThread = { kind: 'comment' as const, thread_key: 'POST:USER', last_customer_message_at: hoursAgo(1) };

describe('sending a reply', () => {
  it('sends a Messenger message through the Page, with the token in a header and a proof', async () => {
    const out = await deliverReply({ conversation: dm(1), channel: messenger, token: 'PAGE_TOKEN', text: 'Ji, ache', contactExternalId: 'PSID1', now: NOW });
    expect(out).toEqual({ externalId: 'm_out', replyMode: null });
    expect(calls).toHaveLength(1);
    expect(calls[0].url.origin + calls[0].url.pathname).toBe('https://graph.facebook.com/v26.0/PAGE1/messages');
    expect(calls[0].headers.Authorization).toBe('Bearer PAGE_TOKEN');
    expect(calls[0].url.searchParams.get('access_token')).toBeNull();
    expect(calls[0].url.searchParams.get('appsecret_proof')).toMatch(/^[a-f0-9]{64}$/);
    expect(calls[0].body).toEqual({ recipient: { id: 'PSID1' }, message: { text: 'Ji, ache' }, messaging_type: 'RESPONSE' });
  });

  it('sends an Instagram message through the linked Page', async () => {
    await deliverReply({ conversation: dm(2), channel: instagram, token: 'T', text: 'Hi', contactExternalId: 'IGSID1', now: NOW });
    expect(calls[0].url.pathname).toBe('/v26.0/PAGE1/messages');
    expect(calls[0].body).toEqual({ recipient: { id: 'IGSID1' }, message: { text: 'Hi' } });
  });

  it('uses the human-agent tag between 24 hours and 7 days', async () => {
    await deliverReply({ conversation: dm(30), channel: messenger, token: 'T', text: 'Sorry for the delay', contactExternalId: 'PSID1', now: NOW });
    expect(calls[0].body).toMatchObject({ messaging_type: 'MESSAGE_TAG', tag: 'HUMAN_AGENT' });
  });

  it('refuses after 7 days without calling Meta', async () => {
    await expect(deliverReply({ conversation: dm(8 * 24), channel: messenger, token: 'T', text: 'x', contactExternalId: 'PSID1', now: NOW })).rejects.toThrow(/7 days/);
    expect(calls).toHaveLength(0);
  });

  it('replies publicly under a Facebook comment', async () => {
    const out = await deliverReply({ conversation: commentThread, channel: messenger, token: 'T', text: 'Inbox korun', mode: 'public', contactExternalId: 'USER', lastCommentId: 'POST_C1', now: NOW });
    expect(out).toEqual({ externalId: 'c_out', replyMode: 'public' });
    expect(calls[0].url.pathname).toBe('/v26.0/POST_C1/comments');
    expect(calls[0].body).toEqual({ message: 'Inbox korun' });
  });

  it('replies publicly under an Instagram comment with the Instagram endpoint', async () => {
    await deliverReply({ conversation: commentThread, channel: instagram, token: 'T', text: 'Thanks', mode: 'public', contactExternalId: 'IGU', lastCommentId: 'IGC1', now: NOW });
    expect(calls[0].url.pathname).toBe('/v26.0/IGC1/replies');
  });

  it('sends a private reply to a commenter by comment id', async () => {
    const out = await deliverReply({ conversation: commentThread, channel: instagram, token: 'T', text: 'Details pathalam', mode: 'private', contactExternalId: 'IGU', lastCommentId: 'IGC1', now: NOW });
    expect(out.replyMode).toBe('private');
    expect(calls[0].url.pathname).toBe('/v26.0/PAGE1/messages');
    expect(calls[0].body).toEqual({ recipient: { comment_id: 'IGC1' }, message: { text: 'Details pathalam' } });
  });

  it('sends nothing to Meta for website chat', async () => {
    const out = await deliverReply({ conversation: dm(1), channel: { kind: 'webchat', external_id: 'wk_x', meta: {} }, token: null, text: 'Hello', contactExternalId: 'v_1', now: NOW });
    expect(out).toEqual({ externalId: null, replyMode: null });
    expect(calls).toHaveLength(0);
  });

  it('asks for a reconnect when the token has expired', async () => {
    answer = { status: 400, json: { error: { message: 'Error validating access token', code: 190 } } };
    const error = await deliverReply({ conversation: dm(1), channel: messenger, token: 'OLD', text: 'x', contactExternalId: 'PSID1', now: NOW }).catch((e) => e);
    expect(error).toBeInstanceOf(ReplyError);
    expect(error.needsReconnect).toBe(true);
  });

  it("passes on Meta's own reason for other refusals", async () => {
    answer = { status: 400, json: { error: { message: '(#10) This message is sent outside of allowed window.', code: 10 } } };
    const error = await deliverReply({ conversation: dm(1), channel: messenger, token: 'T', text: 'x', contactExternalId: 'PSID1', now: NOW }).catch((e) => e);
    expect(error.message).toContain('outside of allowed window');
    expect(error.needsReconnect).toBe(false);
  });

  it('explains a missing token or missing linked Page', async () => {
    await expect(deliverReply({ conversation: dm(1), channel: messenger, token: null, text: 'x', contactExternalId: 'P', now: NOW })).rejects.toThrow(/not connected/);
    await expect(deliverReply({ conversation: dm(1), channel: { kind: 'instagram', external_id: 'IG1', meta: {} }, token: 'T', text: 'x', contactExternalId: 'P', now: NOW })).rejects.toThrow(/linked Facebook Page/);
    await expect(deliverReply({ conversation: commentThread, channel: messenger, token: 'T', text: 'x', contactExternalId: 'P', lastCommentId: null, now: NOW })).rejects.toThrow(/no comment/);
  });
});

describe('connect state', () => {
  beforeEach(() => {
    process.env.STATE_SECRET = 'state-secret';
  });
  it('round-trips for the same browser', () => {
    const { state, nonce } = createState('shop-1', 'user-1');
    expect(readState(state, nonce)).toMatchObject({ shop: 'shop-1', user: 'user-1' });
  });
  it('rejects a different browser, a changed value, and an expired one', () => {
    const { state, nonce } = createState('shop-1', 'user-1');
    expect(readState(state, 'other-nonce')).toBeNull();
    expect(readState(state, undefined)).toBeNull();
    const [body, sig] = state.split('.');
    const forged = Buffer.from(JSON.stringify({ shop: 'shop-2', user: 'user-1', nonce, exp: Date.now() + 60000 })).toString('base64url');
    expect(readState(`${forged}.${sig}`, nonce)).toBeNull();
    expect(readState(`${body}.x`, nonce)).toBeNull();
    expect(readState(null, nonce)).toBeNull();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 16 * 60_000);
    expect(readState(state, nonce)).toBeNull();
    vi.useRealTimers();
  });
});

describe('website visitor token', () => {
  it('hashes a valid token and never returns the token itself', () => {
    const token = 'a'.repeat(64);
    const id = visitorId(token)!;
    expect(id).toMatch(/^v_[a-f0-9]{40}$/);
    expect(id).not.toContain(token);
    expect(visitorId(token)).toBe(id);
    expect(visitorId('b'.repeat(64))).not.toBe(id);
  });
  it('rejects missing, short or odd tokens', () => {
    expect(visitorId(null)).toBeNull();
    expect(visitorId('short')).toBeNull();
    expect(visitorId('x'.repeat(30) + ' <script>')).toBeNull();
  });
});
