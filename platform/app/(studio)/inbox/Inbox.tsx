'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import type { Channel, Conversation, Message } from '@/lib/types';

type Filter = 'all' | 'messenger' | 'instagram' | 'comments' | 'webchat';
type Status = 'open' | 'closed';

const TABS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'messenger', label: 'Messenger' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'comments', label: 'Comments' },
  { id: 'webchat', label: 'Website' },
];

const HOUR = 3600_000;

function displayName(c: Conversation): string {
  const contact = c.contact;
  if (contact?.name) return contact.name;
  if (contact?.username) return `@${contact.username}`;
  return c.channel?.kind === 'webchat' ? 'Website visitor' : 'Customer';
}

function channelTag(c: Conversation): { label: string; css: string } {
  const kind = c.channel?.kind ?? 'messenger';
  if (c.kind === 'comment') return { label: kind === 'instagram' ? 'IG comment' : 'FB comment', css: kind };
  if (kind === 'instagram') return { label: 'Instagram', css: kind };
  if (kind === 'webchat') return { label: 'Website', css: kind };
  return { label: 'Messenger', css: kind };
}

function ago(iso: string | null): string {
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function clock(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}

export function Inbox({ shopId, userId }: { shopId: string; userId: string }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [status, setStatus] = useState<Status>('open');
  const [list, setList] = useState<Conversation[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [channels, setChannels] = useState<Pick<Channel, 'id' | 'kind' | 'name' | 'status'>[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [thread, setThread] = useState<{ conversation: Conversation; messages: Message[] } | null>(null);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<'public' | 'private'>('public');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const selectedRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  selectedRef.current = selected;

  const loadList = useCallback(async () => {
    try {
      const r = await fetch(`/api/inbox/conversations?filter=${filter}&status=${status}`, { cache: 'no-store' });
      if (r.status === 401) return window.location.assign('/login');
      if (!r.ok) return;
      const data = await r.json();
      setList(data.conversations);
      setCounts(data.counts);
      setChannels(data.channels);
    } catch {
      // Offline for a moment: keep what is on screen and try again on the next tick.
    }
  }, [filter, status]);

  const loadThread = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/inbox/conversations/${id}`, { cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json();
      if (selectedRef.current === id) setThread(data);
    } catch {
      // See loadList.
    }
  }, []);

  const refresh = useCallback(() => {
    loadList();
    if (selectedRef.current) loadThread(selectedRef.current);
  }, [loadList, loadThread]);

  // Reload when the tab or filter changes.
  useEffect(() => {
    setList(null);
    loadList();
  }, [loadList]);

  // Live updates: Supabase Realtime tells us when something changed; a slow timer is the safety net.
  useEffect(() => {
    const supabase = browserClient();
    const channel = supabase
      ?.channel(`inbox-${shopId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `shop_id=eq.${shopId}` }, () => refresh())
      .subscribe((state) => setLive(state === 'SUBSCRIBED'));
    return () => {
      if (channel) supabase?.removeChannel(channel);
    };
  }, [shopId, refresh]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const timer = setInterval(tick, live ? 30_000 : 5_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [live, refresh]);

  // A link such as /inbox?c=<thread id> (used by the training screen) opens that thread directly.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('c');
    if (id && /^[0-9a-f-]{36}$/i.test(id)) {
      setSelected(id);
      loadThread(id);
    }
  }, [loadThread]);

  const messageCount = thread?.messages.length ?? 0;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messageCount, selected]);

  function open(id: string) {
    setSelected(id);
    setThread(null);
    setDraft('');
    setMode('public');
    setError(null);
    loadThread(id);
    setList((rows) => rows?.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)) ?? rows);
  }

  async function send() {
    if (!thread || !draft.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const r = await fetch(`/api/inbox/conversations/${thread.conversation.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: draft, mode }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) setDraft('');
      else setError(data.error ?? 'The reply could not be sent.');
    } catch {
      setError('No connection. Check the internet and try again.');
    }
    setSending(false);
    refresh();
  }

  async function setThreadStatus(next: Status) {
    if (!thread) return;
    await fetch(`/api/inbox/conversations/${thread.conversation.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    });
    setSelected(null);
    setThread(null);
    loadList();
  }

  const broken = channels.filter((c) => c.status === 'needs_reconnect');
  const conv = thread?.conversation;
  const isComment = conv?.kind === 'comment';
  const kind = conv?.channel?.kind;
  const sinceCustomer = conv?.last_customer_message_at ? Date.now() - Date.parse(conv.last_customer_message_at) : null;
  const metaMessage = !isComment && (kind === 'messenger' || kind === 'instagram');
  const tooOld = metaMessage && (sinceCustomer === null || sinceCustomer > 7 * 24 * HOUR);
  const late = metaMessage && !tooOld && sinceCustomer !== null && sinceCustomer > 24 * HOUR;

  return (
    <>
      {broken.length > 0 && (
        <div className="banner" role="alert">
          <span>
            <strong>{broken.map((c) => c.name).join(', ')}</strong> lost its connection. New messages are not arriving.
          </span>
          <Link href="/channels">Reconnect</Link>
        </div>
      )}
      <div className="inbox" data-open={selected ? 'true' : 'false'}>
        <section className="list" aria-label="Conversations">
          <div className="listhead">
            <div className="top">
              <h1>Inbox</h1>
              <span className={`live mono${live ? ' on' : ''}`} title={live ? 'Updates arrive instantly' : 'Checking every few seconds'}>
                <i />
                {live ? 'Live' : 'Auto-refresh'}
              </span>
            </div>
            <div className="tabs" role="group" aria-label="Channel">
              {TABS.map((tab) => (
                <button key={tab.id} className="tab" aria-pressed={filter === tab.id} onClick={() => setFilter(tab.id)}>
                  {tab.label}
                  {counts[tab.id] > 0 && <span className="n mono">{counts[tab.id]}</span>}
                </button>
              ))}
            </div>
            <div className="statusrow" role="group" aria-label="Status">
              <button aria-pressed={status === 'open'} onClick={() => setStatus('open')}>Open</button>
              <button aria-pressed={status === 'closed'} onClick={() => setStatus('closed')}>Closed</button>
            </div>
          </div>
          <div className="items">
            {list === null && <div className="empty">Loading…</div>}
            {list?.length === 0 && (
              <div className="empty">
                <strong>{status === 'open' ? 'No open conversations' : 'Nothing closed yet'}</strong>
                {status === 'open' && (
                  <span>
                    New messages and comments appear here on their own. <Link href="/channels">Check your channels</Link>
                  </span>
                )}
              </div>
            )}
            {list?.map((c) => {
              const tag = channelTag(c);
              return (
                <button key={c.id} className={`item${c.unread_count > 0 ? ' unread' : ''}`} aria-current={selected === c.id} onClick={() => open(c.id)}>
                  <span className="l1">
                    <span className="name">{displayName(c)}</span>
                    <span className="mono muted">{ago(c.last_message_at)}</span>
                  </span>
                  <span className="preview">{c.last_message_preview}</span>
                  <span className="l3">
                    <span className={`tag mono ${tag.css}`}>{tag.label}</span>
                    {c.unread_count > 0 && <span className="tag count mono">{c.unread_count} new</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="thread" aria-label="Conversation">
          {!selected && (
            <div className="empty" style={{ margin: 'auto' }}>
              <strong>Pick a conversation</strong>
              <span>Messenger, Instagram, comments and website chat all land in this one list.</span>
            </div>
          )}
          {selected && !conv && <div className="empty" style={{ margin: 'auto' }}>Loading…</div>}
          {conv && thread && (
            <>
              <header className="threadhead">
                <button className="btn back" onClick={() => setSelected(null)} aria-label="Back to the list">←</button>
                <div className="who">
                  <strong>{displayName(conv)}</strong>
                  <span className="sub">
                    <span className={`tag mono ${channelTag(conv).css}`}>{channelTag(conv).label}</span>
                    {conv.channel?.name && <span>{conv.channel.name}</span>}
                    {conv.post_url && (
                      <a href={conv.post_url} target="_blank" rel="noreferrer">View post</a>
                    )}
                  </span>
                </div>
                {conv.status === 'open' ? (
                  <button className="btn" onClick={() => setThreadStatus('closed')}>Close</button>
                ) : (
                  <button className="btn" onClick={() => setThreadStatus('open')}>Reopen</button>
                )}
              </header>

              <div className="msgs">
                {thread.messages.map((m) => {
                  const removed = Boolean(m.deleted_at);
                  const css = ['msg', m.direction, m.status === 'failed' ? 'failed' : '', removed ? 'removed' : ''].join(' ');
                  const by =
                    m.direction === 'in'
                      ? null
                      : m.sent_by === userId
                        ? 'You'
                        : m.sent_by
                          ? 'Team'
                          : 'Sent from Meta';
                  return (
                    <div key={m.id} className={css}>
                      <div className="bubble">
                        {removed ? 'Removed by the customer' : m.body}
                        {!removed &&
                          m.attachments?.map((a, i) =>
                            a.url && a.type === 'image' ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={i} src={a.url} alt="Photo from the customer" loading="lazy" />
                            ) : a.url ? (
                              <div key={i}><a href={a.url} target="_blank" rel="noreferrer">Open {a.type}</a></div>
                            ) : (
                              <div key={i}>[{a.type}]</div>
                            ),
                          )}
                      </div>
                      <span className="meta mono">
                        {by && <span>{by}</span>}
                        {m.reply_mode && <span>{m.reply_mode === 'private' ? 'Private message' : 'Public reply'}</span>}
                        <span>{m.status === 'failed' ? 'Not sent' : clock(m.created_at)}</span>
                      </span>
                      {m.status === 'failed' && m.error && <span className="err">{m.error}</span>}
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              <div className="composer">
                {isComment && (
                  <div className="modes" role="group" aria-label="How to reply">
                    <button className="tab" aria-pressed={mode === 'public'} onClick={() => setMode('public')}>Public reply</button>
                    <button className="tab" aria-pressed={mode === 'private'} onClick={() => setMode('private')}>Private message</button>
                    <span className="hint">
                      {mode === 'public'
                        ? 'Everyone who sees the post can read this.'
                        : 'Goes to their inbox. Meta allows one per comment, within 7 days.'}
                    </span>
                  </div>
                )}
                {late && <p className="hint warn">More than 24 hours since their last message. Meta may refuse this reply.</p>}
                {tooOld && <p className="hint warn">More than 7 days since their last message. Meta lets you reply once they write again.</p>}
                {error && <p className="notice error" role="alert">{error}</p>}
                <div className="line">
                  <textarea
                    aria-label="Reply"
                    placeholder={isComment && mode === 'public' ? 'Write a public reply…' : 'Write a reply…'}
                    rows={1}
                    value={draft}
                    maxLength={2000}
                    disabled={tooOld}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
                    }}
                  />
                  <button className="btn accent" onClick={send} disabled={sending || !draft.trim() || tooOld}>
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
