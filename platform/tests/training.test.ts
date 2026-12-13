import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askForJson } from '@/lib/ai/claude';
import { listThreads, readThread, type Account, type HistoryMessage, type ThreadRef } from '@/lib/meta/history';
import { accountOf, runImportSlice, type ImportJob, type ImportStore } from '@/lib/training/importer';
import { ANSWER_SCHEMA, buildUserPrompt, estimateCost, redact, SYSTEM_PROMPT, toDrafts, type Pair } from '@/lib/training/learn';
import { classifyTopic } from '@/lib/training/topics';
import type { Channel } from '@/lib/types';

// ------------------------------------------------------------------ a stand-in for Meta's Graph API
type Handler = (url: URL, init: RequestInit) => { status?: number; json: unknown };
let handler: Handler = () => ({ json: {} });
let requests: URL[] = [];
beforeEach(() => {
  requests = [];
  process.env.META_APP_SECRET = 'app-secret';
  process.env.META_GRAPH_VERSION = 'v26.0';
  vi.stubGlobal('fetch', async (input: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(input));
    requests.push(url);
    const { status = 200, json } = handler(url, init);
    return new Response(JSON.stringify(json), { status });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ANTHROPIC_API_KEY;
});

const PAGE: Account = { platform: 'messenger', pageId: 'PAGE1', selfId: 'PAGE1' };
const IG: Account = { platform: 'instagram', pageId: 'PAGE1', selfId: 'IG1', selfUsername: 'shop.bd' };

describe('sorting questions into topics', () => {
  const cases: [string, string][] = [
    ['Price koto?', 'price'],
    ['pp', 'price'],
    ['এটার দাম কত?', 'price'],
    ['200 taka kom hobe na?', 'discount'],
    ['কিছু কম হবে?', 'discount'],
    ['Size M ache?', 'size'],
    ['XL hobe?', 'size'],
    ['সাইজ কি কি আছে', 'size'],
    ['Lal color ta ache?', 'availability'],
    ['stock e ache?', 'availability'],
    ['এটা কি আছে?', 'availability'],
    ['Delivery charge koto?', 'delivery'],
    ['Dhakar baire koto din lagbe?', 'delivery'],
    ['ডেলিভারি চার্জ কত', 'delivery'],
    ['bkash e payment kora jabe?', 'payment'],
    ['Cash on delivery ache?', 'payment'],
    ['বিকাশ নাম্বার দিন', 'payment'],
    ['Wrong size eseche, exchange korte chai', 'return'],
    ['রিটার্ন করা যাবে?', 'return'],
    ['Amar parcel kobe pabo?', 'order_status'],
    ['Order ta ekhono paini', 'order_status'],
    ['আমার পার্সেল কবে পাবো', 'order_status'],
    ['Ami eta nibo', 'order'],
    ['অর্ডার করতে চাই', 'order'],
    ['Apnader showroom kothay?', 'location'],
    ['দোকানের ঠিকানা দিন', 'location'],
    ['Assalamu alaikum apu', 'smalltalk'],
    ['Thanks', 'smalltalk'],
    ['ধন্যবাদ', 'smalltalk'],
    ['Hi\nHello', 'smalltalk'],
    ['Apu ekta kotha chilo', 'other'],
    ['', 'other'],
  ];
  it.each(cases)('%s → %s', (question, topic) => {
    expect(classifyTopic(question)).toBe(topic);
  });
  it('lets the more specific need win when a message touches two topics', () => {
    expect(classifyTopic('Hi apu\nPrice koto? delivery charge koto?')).toBe('delivery');
    expect(classifyTopic('price thik ache, kintu size vul eseche, return korbo')).toBe('return');
  });
});

describe('reading the list of past chats', () => {
  it('asks Meta for the right platform and picks out the customer', async () => {
    handler = () => ({
      json: {
        data: [
          { id: 't_1', updated_time: '2026-12-01T10:00:00+0000', participants: { data: [{ id: 'PSID1', name: 'Rina Begum' }, { id: 'PAGE1', name: 'Shop' }] } },
          { id: 't_2', updated_time: '2026-11-20T10:00:00+0000', participants: { data: [{ id: 'PAGE1', name: 'Shop' }, { id: 'PSID2', name: 'Mim' }] } },
        ],
        paging: { cursors: { after: 'CURSOR2' }, next: 'https://graph.facebook.com/next' },
      },
    });
    const page = await listThreads(PAGE, 'TOKEN', 'CURSOR1');
    expect(requests[0].pathname).toBe('/v26.0/PAGE1/conversations');
    expect(requests[0].searchParams.get('platform')).toBe('messenger');
    expect(requests[0].searchParams.get('after')).toBe('CURSOR1');
    expect(requests[0].searchParams.get('access_token')).toBeNull();
    expect(page.next).toBe('CURSOR2');
    expect(page.threads).toEqual([
      { external_id: 't_1', customer_external_id: 'PSID1', customer_name: 'Rina Begum', customer_username: null, updated_time: '2026-12-01T10:00:00.000Z' },
      { external_id: 't_2', customer_external_id: 'PSID2', customer_name: 'Mim', customer_username: null, updated_time: '2026-11-20T10:00:00.000Z' },
    ]);
  });

  it('recognises our own Instagram account by id or username, and stops at the last page', async () => {
    handler = () => ({
      json: { data: [{ id: 'ig_t1', updated_time: '2026-12-01T10:00:00+0000', participants: { data: [{ id: '999', username: 'shop.bd' }, { id: 'IGSID5', username: 'sadia.i' }] } }], paging: { cursors: { after: 'X' } } },
    });
    const page = await listThreads(IG, 'TOKEN');
    expect(requests[0].searchParams.get('platform')).toBe('instagram');
    expect(page.threads[0]).toMatchObject({ customer_external_id: 'IGSID5', customer_username: 'sadia.i' });
    expect(page.next).toBeNull();
  });
});

describe('reading one past chat', () => {
  const message = (id: string, from: string, text: string | undefined, time: string, extra: object = {}) => ({ id, from: { id: from }, message: text, created_time: time, ...extra });

  it('returns messages oldest first with the right direction, skipping empty ones and ones before the period', async () => {
    handler = () => ({
      json: {
        data: [
          message('m4', 'PAGE1', '1,850 taka', '2026-11-01T10:05:00+0000'),
          message('m3', 'PSID1', undefined, '2026-11-01T10:02:00+0000', { attachments: { data: [{ mime_type: 'image/jpeg', image_data: { url: 'https://cdn.example/p.jpg' } }] } }),
          message('m2', 'PSID1', 'Price koto?', '2026-11-01T10:00:00+0000'),
          message('m_empty', 'PSID1', '', '2026-11-01T09:59:00+0000'),
          message('m1', 'PSID1', 'old question', '2025-01-01T10:00:00+0000'),
        ],
      },
    });
    const messages = await readThread(PAGE, 'TOKEN', 't_1', '2026-06-01T00:00:00Z');
    expect(requests[0].pathname).toBe('/v26.0/t_1/messages');
    expect(messages.map((m) => [m.external_id, m.direction, m.body])).toEqual([
      ['m2', 'in', 'Price koto?'],
      ['m3', 'in', null],
      ['m4', 'out', '1,850 taka'],
    ]);
    expect(messages[1].attachments).toEqual([{ type: 'image', url: 'https://cdn.example/p.jpg' }]);
    expect(messages[0].created_at).toBe('2026-11-01T10:00:00.000Z');
  });

  it("keeps what it has when Meta refuses messages older than the 20 it shares", async () => {
    let calls = 0;
    handler = () => {
      calls++;
      if (calls === 1) return { json: { data: [message('m9', 'PSID1', 'latest', '2026-11-02T10:00:00+0000')], paging: { cursors: { after: 'older' }, next: 'x' } } };
      return { status: 400, json: { error: { message: 'This message has been deleted', code: 100 } } };
    };
    const messages = await readThread(PAGE, 'TOKEN', 't_1', '2026-01-01T00:00:00Z');
    expect(calls).toBe(2);
    expect(messages.map((m) => m.external_id)).toEqual(['m9']);
  });

  it('fails when even the first page is refused', async () => {
    handler = () => ({ status: 400, json: { error: { message: 'No permission', code: 200 } } });
    await expect(readThread(PAGE, 'TOKEN', 't_1', '2026-01-01T00:00:00Z')).rejects.toThrow('No permission');
  });
});

// ------------------------------------------------------------------ the import, with a database stand-in
function fakeStore(job: ImportJob, channel: Partial<Channel> = {}, token: string | null = 'TOKEN') {
  const state = {
    job,
    threads: new Map<string, ThreadRef & { status: string; error?: string | null }>(),
    filed: [] as { thread_key: string; contact: { name: string | null }; messages: HistoryMessage[] }[],
    pairs: [] as { id: string; question: string; topic: string | null }[],
    locked: false,
    broken: null as string | null,
    stopped: false,
  };
  const store: ImportStore = {
    async claimJob() {
      if (state.locked || !['queued', 'scanning', 'reading', 'organizing'].includes(state.job.status)) return null;
      if (state.job.retry_at && Date.parse(state.job.retry_at) > Date.now()) return null;
      state.locked = true;
      return { ...state.job };
    },
    async channel() {
      return { channel: { id: 'c1', shop_id: 's1', kind: 'messenger', external_id: 'PAGE1', name: 'Page', status: 'active', status_detail: null, meta: {}, created_at: '', ...channel } as Channel, token };
    },
    async saveJob(_id, patch) {
      const { locked_until, ...rest } = patch;
      Object.assign(state.job, rest);
      if (locked_until === null) state.locked = false;
    },
    async isActive() {
      return !state.stopped;
    },
    async addThreads(_job, threads) {
      for (const t of threads) if (!state.threads.has(t.external_id)) state.threads.set(t.external_id, { ...t, status: 'pending' });
    },
    async countThreads() {
      return state.threads.size;
    },
    async pendingThreads(_job, limit) {
      return [...state.threads.values()].filter((t) => t.status === 'pending').slice(0, limit);
    },
    async finishThread(_job, id, error) {
      Object.assign(state.threads.get(id)!, { status: error ? 'failed' : 'done', error });
    },
    async ingestHistory(payload) {
      state.filed.push(payload);
      for (const m of payload.messages) if (m.direction === 'in' && m.body) state.pairs.push({ id: m.external_id, question: m.body, topic: null });
      return payload.messages.length;
    },
    async unsortedPairs(_shop, limit) {
      return state.pairs.filter((p) => p.topic === null).slice(0, limit);
    },
    async setTopics(_shop, rows) {
      for (const r of rows) state.pairs.find((p) => p.id === r.id)!.topic = r.topic;
    },
    async markChannelBroken(_id, detail) {
      state.broken = detail;
    },
  };
  return { store, state };
}

const newJob = (): ImportJob => ({
  id: 'j1', shop_id: 's1', channel_id: 'c1', status: 'queued', since: '2026-06-01T00:00:00Z', scan_cursor: null, scan_pages: 0,
  total_threads: 0, done_threads: 0, failed_threads: 0, messages_imported: 0, error: null, retry_at: null, created_at: '2026-12-13T00:00:00Z', finished_at: null,
});

/** Meta with two pages of chats (three recent, then one page that is entirely too old) and messages per chat. */
function metaWithHistory(options: { failThread?: string; rateLimitOn?: string; expired?: boolean } = {}): Handler {
  return (url) => {
    if (options.expired) return { status: 400, json: { error: { message: 'Error validating access token', code: 190 } } };
    if (url.pathname.endsWith('/conversations')) {
      const after = url.searchParams.get('after');
      const thread = (id: string, psid: string, name: string, time: string) => ({ id, updated_time: time, participants: { data: [{ id: psid, name }, { id: 'PAGE1' }] } });
      if (!after) return { json: { data: [thread('t1', 'P1', 'Rina', '2026-12-01T00:00:00+0000'), thread('t2', 'P2', 'Mim', '2026-11-01T00:00:00+0000')], paging: { cursors: { after: 'p2' }, next: 'x' } } };
      if (after === 'p2') return { json: { data: [thread('t3', 'P3', 'Sadia', '2026-07-01T00:00:00+0000'), thread('t_old', 'P4', 'Old', '2025-01-01T00:00:00+0000')], paging: { cursors: { after: 'p3' }, next: 'x' } } };
      if (after === 'p3') return { json: { data: [thread('t_older', 'P5', 'Older', '2024-01-01T00:00:00+0000')], paging: { cursors: { after: 'p4' }, next: 'x' } } };
      throw new Error('the scan should have stopped before this page');
    }
    const threadId = url.pathname.split('/')[2];
    if (threadId === options.rateLimitOn) return { status: 400, json: { error: { message: 'Application request limit reached', code: 4 } } };
    if (threadId === options.failThread) return { status: 400, json: { error: { message: 'Unsupported get request', code: 100 } } };
    const who = { t1: 'P1', t2: 'P2', t3: 'P3' }[threadId] ?? 'PX';
    return {
      json: {
        data: [
          { id: `${threadId}_b`, from: { id: 'PAGE1' }, message: 'Ji, 1,850 taka', created_time: '2026-11-01T10:05:00+0000' },
          { id: `${threadId}_a`, from: { id: who }, message: threadId === 't2' ? 'Delivery charge koto?' : 'Price koto?', created_time: '2026-11-01T10:00:00+0000' },
        ],
      },
    };
  };
}

async function runToEnd(store: ImportStore, max = 20) {
  for (let i = 0; i < max; i++) if (!(await runImportSlice(store, 's1', { budgetMs: 50_000 }))) return i;
  throw new Error('import did not finish');
}

describe('importing past chats in the background', () => {
  it('finds the chats in the period, files their messages, sorts the questions and finishes', async () => {
    handler = metaWithHistory();
    const { store, state } = fakeStore(newJob());
    await runToEnd(store);

    expect(state.job.status).toBe('done');
    expect(state.job).toMatchObject({ total_threads: 3, done_threads: 3, failed_threads: 0, messages_imported: 6, scan_pages: 3 });
    expect([...state.threads.keys()]).toEqual(['t1', 't2', 't3']); // the two chats from before the period were skipped
    expect(state.filed.map((f) => [f.thread_key, f.contact.name, f.messages.map((m) => m.direction).join('')])).toEqual([
      ['P1', 'Rina', 'inout'],
      ['P2', 'Mim', 'inout'],
      ['P3', 'Sadia', 'inout'],
    ]);
    expect(state.pairs.map((p) => p.topic)).toEqual(['price', 'delivery', 'price']);
    expect(state.job.finished_at).toBeTruthy();
    expect(state.locked).toBe(false);
  });

  it('works in small slices and picks up exactly where it stopped', async () => {
    handler = metaWithHistory();
    const { store, state } = fakeStore(newJob());
    let clock = 0;
    const tick = () => runImportSlice(store, 's1', { budgetMs: 10, now: () => (clock += 6) }); // room for about one step per slice
    const seen: string[] = [];
    for (let i = 0; i < 40 && (await tick()); i++) seen.push(`${state.job.status}:${state.job.done_threads}`);
    expect(state.job.status).toBe('done');
    expect(state.job.done_threads).toBe(3);
    expect(state.filed).toHaveLength(3); // nothing was read twice
    expect(new Set(seen).size).toBeGreaterThan(4); // progress was saved between slices
  });

  it('does nothing while another worker holds the job', async () => {
    handler = metaWithHistory();
    const { store, state } = fakeStore(newJob());
    state.locked = true;
    expect(await runImportSlice(store, 's1')).toBeNull();
    expect(requests).toHaveLength(0);
  });

  it('skips one unreadable chat and carries on', async () => {
    handler = metaWithHistory({ failThread: 't2' });
    const { store, state } = fakeStore(newJob());
    await runToEnd(store);
    expect(state.job).toMatchObject({ status: 'done', done_threads: 2, failed_threads: 1 });
    expect(state.threads.get('t2')).toMatchObject({ status: 'failed', error: 'Unsupported get request' });
  });

  it('pauses when Meta says slow down, keeps its progress, and can continue later', async () => {
    handler = metaWithHistory({ rateLimitOn: 't2' });
    const { store, state } = fakeStore(newJob());
    await runImportSlice(store, 's1', { budgetMs: 50_000 });
    expect(state.job.status).toBe('reading');
    expect(state.job.done_threads).toBe(1);
    expect(Date.parse(state.job.retry_at!)).toBeGreaterThan(Date.now() + 4 * 60_000);
    expect(state.job.error).toMatch(/slow down/);
    expect(await runImportSlice(store, 's1')).toBeNull(); // not before the wait is over

    state.job.retry_at = null;
    handler = metaWithHistory();
    await runToEnd(store);
    expect(state.job).toMatchObject({ status: 'done', done_threads: 3 });
  });

  it('stops with a reconnect message when the page token has expired', async () => {
    handler = metaWithHistory({ expired: true });
    const { store, state } = fakeStore(newJob());
    await runImportSlice(store, 's1');
    expect(state.job.status).toBe('failed');
    expect(state.job.error).toMatch(/Reconnect/);
    expect(state.broken).toBeTruthy();
  });

  it('explains when Meta does not allow reading past chats at all', async () => {
    handler = () => ({ status: 400, json: { error: { message: '(#200) Requires pages_messaging permission', code: 200 } } });
    const { store, state } = fakeStore(newJob());
    await runImportSlice(store, 's1');
    expect(state.job.status).toBe('failed');
    expect(state.job.error).toContain('pages_messaging');
  });

  it('fails cleanly without a token, and stops when the user pressed Stop', async () => {
    const noToken = fakeStore(newJob(), {}, null);
    await runImportSlice(noToken.store, 's1');
    expect(noToken.state.job.status).toBe('failed');
    expect(requests).toHaveLength(0);

    handler = metaWithHistory();
    const stopped = fakeStore(newJob());
    stopped.state.stopped = true;
    await runImportSlice(stopped.store, 's1');
    expect(requests).toHaveLength(0);
  });

  it('reads Instagram chats through the linked Page', () => {
    expect(accountOf({ kind: 'instagram', external_id: 'IG1', meta: { page_id: 'PAGE1', username: 'shop.bd' } } as unknown as Channel)).toEqual(IG);
    expect(accountOf({ kind: 'instagram', external_id: 'IG1', meta: {} } as unknown as Channel)).toBeNull();
    expect(accountOf({ kind: 'webchat', external_id: 'wk', meta: {} } as unknown as Channel)).toBeNull();
  });
});

// ------------------------------------------------------------------ drafting answers
const PAIRS: Pair[] = [
  { id: 'p1', question: 'Delivery charge koto?', answer: 'Dhaka te 70, baire 130 taka. Call 01712345678', asked_at: '2026-12-01T10:00:00Z' },
  { id: 'p2', question: 'ডেলিভারি চার্জ কত? amar mail rina@example.com', answer: 'ঢাকার ভিতরে ৭০ টাকা', asked_at: '2026-11-20T10:00:00Z' },
  { id: 'p3', question: 'koto din lagbe', answer: '2-3 din. TrxID 9BX7K2LM4Q', asked_at: '2026-11-01T10:00:00Z' },
];

describe('preparing chats for the AI', () => {
  it('removes phone numbers, emails and transaction ids but keeps prices', () => {
    expect(redact('Call 01712345678 or +880 1712-345678')).toBe('Call [phone] or [phone]');
    expect(redact('mail rina@example.com')).toBe('mail [email]');
    expect(redact('TrxID 9BX7K2LM4Q')).toBe('TrxID [number]');
    expect(redact('Price 1,850 taka, 2-3 din, size 42')).toBe('Price 1,850 taka, 2-3 din, size 42');
    expect(redact('Sizes 42 44 46 48 50 52 ache')).toBe('Sizes 42 44 46 48 50 52 ache');
    expect(redact('bkash 01712 345 678')).toBe('bkash [phone]');
  });

  it('builds a prompt with numbered, dated, redacted pairs', () => {
    const prompt = buildUserPrompt('Power Ladies', 'delivery', PAIRS);
    expect(prompt).toContain('Shop: Power Ladies');
    expect(prompt).toContain('Topic: Delivery');
    expect(prompt).toContain('#1 (2026-12-01)\nCustomer: Delivery charge koto?\nStaff: Dhaka te 70, baire 130 taka. Call [phone]');
    expect(prompt).toContain('#3 (2026-11-01)');
    expect(prompt).not.toMatch(/01712345678|rina@example\.com|9BX7K2LM4Q/);
  });

  it('estimates on the high side and grows with the amount of text', () => {
    const small = estimateCost([{ topic: 'delivery', characters: 3000 }]);
    const large = estimateCost([{ topic: 'delivery', characters: 3000 }, { topic: 'price', characters: 30000 }]);
    expect(small.inputTokens).toBe(Math.ceil((3000 + SYSTEM_PROMPT.length) / 3));
    expect(large.usd).toBeGreaterThan(small.usd);
    expect(small.usd).toBeLessThan(0.01);
  });
});

describe("checking the AI's drafts", () => {
  it('links each draft to the chats behind it', () => {
    const drafts = toDrafts({ answers: [{ question: 'Delivery charge koto?', answer: 'Dhaka te 70, baire 130 taka.', note: '', examples: [1, 2, 2] }] }, PAIRS);
    expect(drafts).toEqual([{ question: 'Delivery charge koto?', answer: 'Dhaka te 70, baire 130 taka.', note: null, evidence_count: 2, example_pair_ids: ['p1', 'p2'] }]);
  });

  it('drops drafts with no real evidence, empty text, or leftover personal-detail markers', () => {
    const drafts = toDrafts(
      {
        answers: [
          { question: 'Invented?', answer: 'No evidence', note: '', examples: [] },
          { question: 'Out of range?', answer: 'Points at nothing', note: '', examples: [99] },
          { question: '', answer: 'No question', note: '', examples: [1] },
          { question: 'Phone?', answer: 'Call [phone]', note: '', examples: [1] },
          { question: 'Koto din lagbe?', answer: '2-3 din', note: 'Only one chat', examples: [3] },
        ],
      },
      PAIRS,
    );
    expect(drafts.map((d) => d.question)).toEqual(['Koto din lagbe?']);
    expect(drafts[0].note).toBe('Only one chat');
  });

  it('survives answers in an unexpected shape, and keeps at most eight', () => {
    expect(toDrafts(null, PAIRS)).toEqual([]);
    expect(toDrafts({ answers: 'nope' }, PAIRS)).toEqual([]);
    const many = { answers: Array.from({ length: 12 }, (_, i) => ({ question: `Q${i}`, answer: 'A', note: '', examples: [1] })) };
    expect(toDrafts(many, PAIRS)).toHaveLength(8);
  });
});

describe('calling the AI service', () => {
  it('sends the prompt with the schema and reads the JSON answer', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-test';
    let sent: { url: URL; init: RequestInit } | null = null;
    handler = (url, init) => {
      sent = { url, init };
      return { json: { content: [{ type: 'thinking', thinking: '…' }, { type: 'text', text: '{"answers":[]}' }], stop_reason: 'end_turn', usage: { input_tokens: 1200, output_tokens: 80 } } };
    };
    const result = await askForJson<{ answers: unknown[] }>({ system: SYSTEM_PROMPT, user: 'pairs', schema: ANSWER_SCHEMA });
    expect(result).toEqual({ data: { answers: [] }, usage: { input_tokens: 1200, output_tokens: 80 } });
    expect(sent!.url.href).toBe('https://api.anthropic.com/v1/messages');
    const headers = sent!.init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-test');
    const body = JSON.parse(String(sent!.init.body));
    expect(body.model).toBe('claude-haiku-5-5');
    expect(body.output_config.format).toEqual({ type: 'json_schema', schema: ANSWER_SCHEMA });
    expect(body.messages).toEqual([{ role: 'user', content: 'pairs' }]);
  });

  it('reports a missing key, a service error, and a cut-off answer in plain words', async () => {
    await expect(askForJson({ system: 's', user: 'u', schema: {} })).rejects.toThrow(/not switched on/);
    expect(requests).toHaveLength(0);

    process.env.ANTHROPIC_API_KEY = 'sk-test';
    handler = () => ({ status: 401, json: { error: { message: 'invalid x-api-key' } } });
    await expect(askForJson({ system: 's', user: 'u', schema: {} })).rejects.toThrow('invalid x-api-key');
    handler = () => ({ json: { content: [{ type: 'text', text: '{"answers":[' }], stop_reason: 'max_tokens' } });
    await expect(askForJson({ system: 's', user: 'u', schema: {} })).rejects.toThrow(/cut off/);
  });
});
