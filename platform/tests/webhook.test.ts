import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalize, type IngestEvent } from '@/lib/meta/normalize';
import { appSecretProof, verifySignature } from '@/lib/meta/signature';

const ingest = (payload: unknown) => normalize(payload) as IngestEvent[];

describe('webhook signature', () => {
  const secret = 'app-secret';
  const body = JSON.stringify({ object: 'page', entry: [] });
  const good = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

  it('accepts a body signed with the app secret', () => {
    expect(verifySignature(body, good, secret)).toBe(true);
  });
  it('rejects a changed body, a wrong secret, and missing or malformed headers', () => {
    expect(verifySignature(body + ' ', good, secret)).toBe(false);
    expect(verifySignature(body, good, 'other-secret')).toBe(false);
    expect(verifySignature(body, null, secret)).toBe(false);
    expect(verifySignature(body, 'sha1=abc', secret)).toBe(false);
    expect(verifySignature(body, 'sha256=zz', secret)).toBe(false);
    expect(verifySignature(body, good, '')).toBe(false);
  });
  it('builds the appsecret_proof Meta expects', () => {
    expect(appSecretProof('token', secret)).toBe(createHmac('sha256', secret).update('token').digest('hex'));
  });
});

describe('Messenger messages', () => {
  const payload = (message: object, sender = 'PSID1', recipient = 'PAGE1') => ({
    object: 'page',
    entry: [{ id: 'PAGE1', time: 1765620000000, messaging: [{ sender: { id: sender }, recipient: { id: recipient }, timestamp: 1765620000000, message }] }],
  });

  it('files a customer text message', () => {
    const [e] = ingest(payload({ mid: 'm_1', text: 'Price koto?' }));
    expect(e).toMatchObject({
      channel_kind: 'messenger',
      channel_external_id: 'PAGE1',
      kind: 'message',
      thread_key: 'PSID1',
      contact: { external_id: 'PSID1' },
      message: { external_id: 'm_1', direction: 'in', sender: 'customer', body: 'Price koto?' },
    });
    expect(e.message.created_at).toBe(new Date(1765620000000).toISOString());
  });

  it('files a photo with no text', () => {
    const [e] = ingest(payload({ mid: 'm_2', attachments: [{ type: 'image', payload: { url: 'https://cdn.example/p.jpg' } }] }));
    expect(e.message.body).toBeNull();
    expect(e.message.attachments).toEqual([{ type: 'image', url: 'https://cdn.example/p.jpg' }]);
  });

  it('files an echo (a reply sent from Meta Business Suite) as outgoing, in the customer thread', () => {
    const [e] = ingest(payload({ mid: 'm_3', text: 'Ji, ache', is_echo: true }, 'PAGE1', 'PSID1'));
    expect(e.thread_key).toBe('PSID1');
    expect(e.message).toMatchObject({ direction: 'out', sender: 'staff' });
  });

  it('ignores read receipts, deliveries and empty messages', () => {
    expect(normalize({ object: 'page', entry: [{ id: 'PAGE1', messaging: [{ sender: { id: 'P' }, recipient: { id: 'PAGE1' }, read: { watermark: 1 } }] }] })).toEqual([]);
    expect(normalize(payload({ mid: 'm_4' }))).toEqual([]);
  });

  it('shows a button tap as its label', () => {
    const [e] = ingest({ object: 'page', entry: [{ id: 'PAGE1', messaging: [{ sender: { id: 'PSID1' }, recipient: { id: 'PAGE1' }, timestamp: 1765620000000, postback: { title: 'Get started', payload: 'START', mid: 'm_pb' } }] }] });
    expect(e.message).toMatchObject({ external_id: 'm_pb', body: 'Get started', direction: 'in' });
  });

  it('reads messages from the standby channel too', () => {
    const [e] = ingest({ object: 'page', entry: [{ id: 'PAGE1', standby: [{ sender: { id: 'PSID2' }, recipient: { id: 'PAGE1' }, timestamp: 1765620000000, message: { mid: 'm_s', text: 'hello' } }] }] });
    expect(e.thread_key).toBe('PSID2');
  });
});

describe('Instagram messages', () => {
  const payload = (message: object, sender = 'IGSID1', recipient = 'IG1') => ({
    object: 'instagram',
    entry: [{ id: 'IG1', time: 1765620000, messaging: [{ sender: { id: sender }, recipient: { id: recipient }, timestamp: 1765620000000, message }] }],
  });

  it('files a customer message on the Instagram channel', () => {
    const [e] = ingest(payload({ mid: 'ig_1', text: 'Available?' }));
    expect(e).toMatchObject({ channel_kind: 'instagram', channel_external_id: 'IG1', thread_key: 'IGSID1', message: { direction: 'in' } });
  });
  it('turns an unsent message into a removal', () => {
    expect(normalize(payload({ mid: 'ig_1', is_deleted: true }))).toEqual([
      { type: 'amend', channel_kind: 'instagram', channel_external_id: 'IG1', external_id: 'ig_1', deleted: true },
    ]);
  });
  it('treats a message from the account itself as outgoing even without the echo flag', () => {
    const [e] = ingest(payload({ mid: 'ig_2', text: 'Thanks' }, 'IG1', 'IGSID1'));
    expect(e.thread_key).toBe('IGSID1');
    expect(e.message.direction).toBe('out');
  });
});

describe('Facebook comments', () => {
  const change = (value: object) => ({ object: 'page', entry: [{ id: 'PAGE1', time: 1765620000, changes: [{ field: 'feed', value }] }] });
  const comment = {
    item: 'comment',
    verb: 'add',
    comment_id: 'POST9_C1',
    post_id: 'PAGE1_POST9',
    parent_id: 'PAGE1_POST9',
    from: { id: 'USER7', name: 'Nusrat Jahan' },
    message: 'Size M ache?',
    created_time: 1765620000,
    post: { permalink_url: 'https://www.facebook.com/page/posts/9' },
  };

  it('opens one thread per customer per post', () => {
    const [e] = ingest(change(comment));
    expect(e).toMatchObject({
      channel_kind: 'messenger',
      kind: 'comment',
      thread_key: 'PAGE1_POST9:USER7',
      post_url: 'https://www.facebook.com/page/posts/9',
      contact: { external_id: 'USER7', name: 'Nusrat Jahan' },
      message: { external_id: 'POST9_C1', direction: 'in', body: 'Size M ache?' },
    });
    expect(e.message.created_at).toBe(new Date(1765620000 * 1000).toISOString());
  });

  it("files the page's own reply against the comment it answers", () => {
    const [e] = ingest(change({ ...comment, comment_id: 'POST9_C2', parent_id: 'POST9_C1', from: { id: 'PAGE1', name: 'Shop' }, message: 'Ji' }));
    expect(e.thread_key).toBeUndefined();
    expect(e.parent_external_id).toBe('POST9_C1');
    expect(e.message).toMatchObject({ direction: 'out', sender: 'staff', reply_mode: 'public' });
  });

  it("skips the page's own top-level comment, likes and new posts", () => {
    expect(normalize(change({ ...comment, from: { id: 'PAGE1' } }))).toEqual([]);
    expect(normalize(change({ item: 'reaction', verb: 'add', post_id: 'PAGE1_POST9' }))).toEqual([]);
    expect(normalize(change({ item: 'status', verb: 'add', post_id: 'PAGE1_POST9' }))).toEqual([]);
  });

  it('passes on edits and removals', () => {
    expect(normalize(change({ ...comment, verb: 'edited', message: 'Size L ache?' }))).toEqual([
      { type: 'amend', channel_kind: 'messenger', channel_external_id: 'PAGE1', external_id: 'POST9_C1', body: 'Size L ache?', deleted: false },
    ]);
    expect(normalize(change({ ...comment, verb: 'remove' }))).toEqual([
      { type: 'amend', channel_kind: 'messenger', channel_external_id: 'PAGE1', external_id: 'POST9_C1', deleted: true },
    ]);
  });
});

describe('Instagram comments', () => {
  const change = (value: object, field = 'comments') => ({ object: 'instagram', entry: [{ id: 'IG1', time: 1765620000, changes: [{ field, value }] }] });

  it('opens a comment thread keyed by post and customer', () => {
    const [e] = ingest(change({ id: 'IGC1', text: 'Price?', from: { id: 'IGU5', username: 'sadia.i' }, media: { id: 'MEDIA3', media_product_type: 'FEED' } }));
    expect(e).toMatchObject({
      channel_kind: 'instagram',
      kind: 'comment',
      thread_key: 'MEDIA3:IGU5',
      contact: { external_id: 'IGU5', username: 'sadia.i' },
      message: { external_id: 'IGC1', body: 'Price?', direction: 'in' },
    });
  });
  it("files the account's own reply against its parent", () => {
    const [e] = ingest(change({ id: 'IGC2', text: 'Inbox please', parent_id: 'IGC1', from: { id: 'IG1', username: 'shop' }, media: { id: 'MEDIA3' } }));
    expect(e.parent_external_id).toBe('IGC1');
    expect(e.message.direction).toBe('out');
  });
  it('labels live comments', () => {
    const [e] = ingest(change({ id: 'IGC3', text: 'hi', from: { id: 'IGU5' }, media: { id: 'LIVE1' } }, 'live_comments'));
    expect(e.title).toBe('Comment on an Instagram Live');
  });
});

describe('unknown input', () => {
  it('returns nothing for shapes it does not know', () => {
    for (const p of [null, 'x', {}, { object: 'page' }, { object: 'whatsapp_business_account', entry: [{ id: '1' }] }, { object: 'page', entry: [{}] }]) {
      expect(normalize(p)).toEqual([]);
    }
  });
  it('handles several entries and events in one delivery', () => {
    const events = normalize({
      object: 'page',
      entry: [
        { id: 'PAGE1', messaging: [{ sender: { id: 'A' }, recipient: { id: 'PAGE1' }, timestamp: 1, message: { mid: 'm1', text: 'a' } }, { sender: { id: 'B' }, recipient: { id: 'PAGE1' }, timestamp: 2, message: { mid: 'm2', text: 'b' } }] },
        { id: 'PAGE2', messaging: [{ sender: { id: 'C' }, recipient: { id: 'PAGE2' }, timestamp: 3, message: { mid: 'm3', text: 'c' } }] },
      ],
    });
    expect(events).toHaveLength(3);
    expect((events[2] as IngestEvent).channel_external_id).toBe('PAGE2');
  });
});
