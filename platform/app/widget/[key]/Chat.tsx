'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import './widget.css';

interface ChatMessage {
  id: string;
  direction: 'in' | 'out';
  body: string | null;
  created_at: string;
}

/** The visitor's secret token. Kept in this browser so they see the same chat when they come back. */
function visitorToken(): string {
  const fresh = () => crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  try {
    const saved = localStorage.getItem('aisalesman_visitor');
    if (saved) return saved;
    const token = fresh();
    localStorage.setItem('aisalesman_visitor', token);
    return token;
  } catch {
    // Storage blocked (private mode, strict settings): the chat works until the page closes.
    return fresh();
  }
}

export function Chat({ widgetKey }: { widgetKey: string }) {
  const [info, setInfo] = useState<{ shop: string; greeting: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = useRef('');
  const bottom = useRef<HTMLDivElement>(null);
  const api = `/api/webchat/${encodeURIComponent(widgetKey)}`;

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const seen = new Set(current.map((m) => m.id));
      const added = incoming.filter((m) => !seen.has(m.id));
      return added.length ? [...current, ...added].sort((a, b) => a.created_at.localeCompare(b.created_at)) : current;
    });
  }, []);

  const poll = useCallback(async () => {
    try {
      const r = await fetch(`${api}/messages`, { headers: { 'X-Visitor-Token': token.current }, cache: 'no-store' });
      if (r.ok) merge((await r.json()).messages ?? []);
    } catch {
      // Try again on the next tick.
    }
  }, [api, merge]);

  useEffect(() => {
    token.current = visitorToken();
    fetch(api, { cache: 'no-store' })
      .then(async (r) => (r.ok ? setInfo(await r.json()) : setMissing(true)))
      .catch(() => setMissing(true));
    poll();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, 3000);
    return () => clearInterval(timer);
  }, [api, poll]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const r = await fetch(`${api}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Visitor-Token': token.current },
        body: JSON.stringify({ text }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.message) {
        merge([data.message]);
        setDraft('');
      } else {
        setError(data.error ?? 'Your message was not sent. Try again.');
      }
    } catch {
      setError('No connection. Check the internet and try again.');
    }
    setSending(false);
  }

  if (missing) {
    return <main className="wc"><p className="wc-off">This chat is not available right now.</p></main>;
  }

  return (
    <main className="wc">
      <header className="wc-head">
        <strong>{info?.shop ?? ' '}</strong>
        <span>We reply here</span>
      </header>
      <div className="wc-msgs" aria-live="polite">
        {info && <div className="wc-msg out"><div className="wc-bubble">{info.greeting}</div></div>}
        {messages.map((m) => (
          // "in" is the visitor's own message (incoming for the shop), so it sits on the right here.
          <div key={m.id} className={`wc-msg ${m.direction === 'in' ? 'me' : 'out'}`}>
            <div className="wc-bubble">{m.body}</div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {error && <p className="wc-error" role="alert">{error}</p>}
      <form
        className="wc-form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          aria-label="Your message"
          placeholder="Type your message…"
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button disabled={sending || !draft.trim()}>{sending ? '…' : 'Send'}</button>
      </form>
    </main>
  );
}
