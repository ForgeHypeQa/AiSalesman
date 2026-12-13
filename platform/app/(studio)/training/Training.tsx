'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { topicLabel } from '@/lib/training/topics';

interface Job {
  id: string;
  status: 'queued' | 'scanning' | 'reading' | 'organizing' | 'done' | 'failed' | 'cancelled';
  since: string;
  total_threads: number;
  done_threads: number;
  failed_threads: number;
  messages_imported: number;
  error: string | null;
  retry_at: string | null;
  finished_at: string | null;
}
interface ChannelRow {
  id: string;
  kind: 'messenger' | 'instagram';
  name: string | null;
  status: string;
  job: Job | null;
}
interface TopicRow {
  topic: string;
  questions: number;
  answered: number;
  median_response_seconds: number | null;
}
interface Overview {
  pairs: number;
  answered: number;
  unsorted: number;
  threads: number;
  median_response_seconds: number | null;
  topics: TopicRow[];
  answers: Record<string, number>;
}
interface Data {
  overview: Overview;
  channels: ChannelRow[];
  ai: { ready: boolean };
  canManage: boolean;
  background: boolean;
}
interface PairRow {
  id: string;
  conversation_id: string;
  kind: 'message' | 'comment';
  question: string;
  answer: string | null;
  answered_by: string | null;
  asked_at: string;
  response_seconds: number | null;
}
interface Answer {
  id: string;
  topic: string;
  question: string;
  answer: string;
  draft_answer: string;
  note: string | null;
  status: 'draft' | 'approved' | 'rejected';
  evidence_count: number;
}
interface Estimate {
  ready: boolean;
  topics: { topic: string; pairs: number }[];
  pairs: number;
  estimate: { inputTokens: number; outputTokens: number; usd: number };
}

const ACTIVE = ['queued', 'scanning', 'reading', 'organizing'];
const num = (n: number) => n.toLocaleString('en');

function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  if (seconds < 60) return 'under 1 min';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.round(seconds / 360) / 10} h`;
  return `${Math.round(seconds / 8640) / 10} days`;
}
const day = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const money = (usd: number) => (usd < 0.01 ? 'under $0.01' : `about $${usd.toFixed(2)}`);

function jobLine(job: Job): string {
  const waiting = job.retry_at && Date.parse(job.retry_at) > Date.now();
  if (ACTIVE.includes(job.status) && waiting) {
    return `Meta asked us to slow down. Continues by itself around ${new Date(job.retry_at!).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
  }
  switch (job.status) {
    case 'queued':
      return 'Starting…';
    case 'scanning':
      return `Finding past chats… ${num(job.total_threads)} found so far`;
    case 'reading':
      return `Reading chats: ${num(job.done_threads + job.failed_threads)} of ${num(job.total_threads)}`;
    case 'organizing':
      return 'Sorting the questions by topic…';
    case 'done':
      return `Read ${num(job.done_threads)} chats and ${num(job.messages_imported)} messages${job.finished_at ? `, ${day(job.finished_at)}` : ''}.`;
    case 'cancelled':
      return `Stopped after ${num(job.done_threads)} chats. What was read is kept.`;
    default:
      return job.error ?? 'The import stopped.';
  }
}

export function Training() {
  const [data, setData] = useState<Data | null>(null);
  const [months, setMonths] = useState(12);
  const [notice, setNotice] = useState<string | null>(null);

  const [topic, setTopic] = useState<string | null>(null);
  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const [pairs, setPairs] = useState<PairRow[] | null>(null);
  const [pairPage, setPairPage] = useState(0);
  const [morePairs, setMorePairs] = useState(false);

  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [learning, setLearning] = useState<string | null>(null);
  const [tab, setTab] = useState<'draft' | 'approved' | 'rejected'>('draft');
  const [answers, setAnswers] = useState<Answer[] | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const working = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/training', { cache: 'no-store' });
      if (r.status === 401) return window.location.assign('/login');
      if (r.ok) setData(await r.json());
    } catch {
      // Offline for a moment; the next refresh tries again.
    }
  }, []);

  const loadEstimate = useCallback(async () => {
    try {
      const r = await fetch('/api/training/learn', { cache: 'no-store' });
      if (r.ok) setEstimate(await r.json());
    } catch {
      // Not essential.
    }
  }, []);

  const loadAnswers = useCallback(async (status: string) => {
    try {
      const r = await fetch(`/api/training/answers?status=${status}`, { cache: 'no-store' });
      if (r.ok) setAnswers((await r.json()).answers);
    } catch {
      // See load.
    }
  }, []);

  useEffect(() => {
    load();
    loadEstimate();
  }, [load, loadEstimate]);
  useEffect(() => {
    setAnswers(null);
    loadAnswers(tab);
  }, [tab, loadAnswers]);

  // While an import is running, keep asking the server for the next slice of work.
  const jobs = data?.channels.map((c) => c.job).filter((j): j is Job => Boolean(j)) ?? [];
  const running = jobs.some((j) => ACTIVE.includes(j.status));
  const paused = running && jobs.filter((j) => ACTIVE.includes(j.status)).every((j) => j.retry_at && Date.parse(j.retry_at) > Date.now());
  useEffect(() => {
    if (!running) return;
    let stopped = false;
    const loop = async () => {
      while (!stopped) {
        if (!paused && !working.current && document.visibilityState === 'visible') {
          working.current = true;
          try {
            await fetch('/api/training/import/tick', { method: 'POST' });
          } catch {
            // Try again on the next round.
          }
          working.current = false;
          await load();
        }
        await new Promise((resolve) => setTimeout(resolve, paused ? 30_000 : 1200));
      }
    };
    loop();
    return () => {
      stopped = true;
    };
  }, [running, paused, load]);

  // When an import finishes, refresh what depends on it.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) loadEstimate();
    wasRunning.current = running;
  }, [running, loadEstimate]);

  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    setPairs(null);
    setPairPage(0);
    fetch(`/api/training/pairs?topic=${topic}${onlyUnanswered ? '&state=unanswered' : ''}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setPairs(d.pairs ?? []);
        setMorePairs(Boolean(d.more));
      })
      .catch(() => !cancelled && setPairs([]));
    return () => {
      cancelled = true;
    };
  }, [topic, onlyUnanswered]);

  async function showMore() {
    if (!topic) return;
    const next = pairPage + 1;
    const r = await fetch(`/api/training/pairs?topic=${topic}&page=${next}${onlyUnanswered ? '&state=unanswered' : ''}`, { cache: 'no-store' });
    if (!r.ok) return;
    const d = await r.json();
    setPairs((rows) => [...(rows ?? []), ...(d.pairs ?? [])]);
    setMorePairs(Boolean(d.more));
    setPairPage(next);
  }

  async function startImport(channelId: string) {
    setNotice(null);
    const r = await fetch('/api/training/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel_id: channelId, months }),
    });
    if (!r.ok) setNotice((await r.json().catch(() => ({}))).error ?? 'The import could not start.');
    load();
  }

  async function stopImport(jobId: string) {
    await fetch(`/api/training/import/${jobId}/cancel`, { method: 'POST' });
    load();
  }

  async function learn() {
    if (!estimate || learning) return;
    setNotice(null);
    let saved = 0;
    for (const [i, t] of estimate.topics.entries()) {
      setLearning(`${topicLabel(t.topic)} (${i + 1} of ${estimate.topics.length})`);
      try {
        const r = await fetch('/api/training/learn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: t.topic }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setNotice(d.error ?? 'Learning stopped early.');
          break;
        }
        saved += Number(d.saved ?? 0);
      } catch {
        setNotice('No connection. Learning stopped early.');
        break;
      }
    }
    setLearning(null);
    if (saved === 0) setNotice((n) => n ?? 'No new answers were found this time.');
    setTab('draft');
    loadAnswers('draft');
    load();
  }

  async function review(id: string, status: 'approved' | 'rejected' | 'draft', answer?: string) {
    const r = await fetch(`/api/training/answers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, answer }),
    });
    if (!r.ok) {
      setNotice((await r.json().catch(() => ({}))).error ?? 'That answer could not be updated.');
      return;
    }
    setEditing(null);
    setAnswers((rows) => rows?.filter((a) => a.id !== id) ?? rows);
    load();
  }

  if (!data) return <div className="page"><h1>AI training</h1><p className="muted">Loading…</p></div>;

  const o = data.overview;
  const biggest = Math.max(1, ...o.topics.map((t) => t.questions));
  const counts = { draft: o.answers.draft ?? 0, approved: o.answers.approved ?? 0, rejected: o.answers.rejected ?? 0 };

  return (
    <div className="page wide">
      <div>
        <h1>AI training</h1>
        <p className="muted lead">
          Your past chats show how your shop really answers customers. Import them, see what people ask, then approve the answers the AI may use.
        </p>
      </div>
      {notice && <p className="notice error" role="alert">{notice}</p>}

      <section className="section">
        <h2><span className="step mono">1</span> Past chats</h2>
        {data.channels.length === 0 ? (
          <p className="muted">
            No Facebook Page or Instagram account is connected yet. <Link href="/channels">Connect one</Link> and its past chats are imported
            automatically. Chats that arrive from now on are added here by themselves.
          </p>
        ) : (
          <>
            <div className="rows">
              {data.channels.map((c) => {
                const job = c.job;
                const active = job ? ACTIVE.includes(job.status) : false;
                const percent = job && job.total_threads > 0 ? Math.round(((job.done_threads + job.failed_threads) / job.total_threads) * 100) : 0;
                return (
                  <div className="row importrow" key={c.id}>
                    <div className="grow">
                      <strong>{c.name ?? 'Channel'}</strong>
                      <div className="muted small">{c.kind === 'instagram' ? 'Instagram messages' : 'Messenger'}</div>
                      <div className={`small ${job?.status === 'failed' ? 'bad' : ''}`} aria-live="polite">
                        {job ? jobLine(job) : 'Not imported yet.'}
                      </div>
                      {active && job!.status === 'reading' && (
                        <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                          <i style={{ width: `${percent}%` }} />
                        </div>
                      )}
                    </div>
                    {data.canManage &&
                      (active ? (
                        <button className="btn" onClick={() => stopImport(job!.id)}>Stop</button>
                      ) : (
                        <button className="btn primary" onClick={() => startImport(c.id)}>{job ? 'Import again' : 'Import past chats'}</button>
                      ))}
                  </div>
                );
              })}
            </div>
            {data.canManage && (
              <label className="period small">
                How far back
                <select className="input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                  <option value={3}>Last 3 months</option>
                  <option value={6}>Last 6 months</option>
                  <option value={12}>Last 12 months</option>
                </select>
              </label>
            )}
            <p className="muted small">
              {data.background
                ? 'Importing continues in the background; you can leave this page.'
                : 'Keep this page open while importing. If you leave, it continues from where it stopped when you come back.'}{' '}
              Meta shares only the 20 most recent messages of each chat. Importing again never creates duplicates.
            </p>
          </>
        )}
      </section>

      <section className="section">
        <h2><span className="step mono">2</span> What customers ask</h2>
        {o.pairs === 0 ? (
          <p className="muted">Nothing yet. Questions appear here as soon as past chats are imported or new messages arrive.</p>
        ) : (
          <>
            <div className="tiles">
              <div className="tile"><span className="mono muted">Questions found</span><strong>{num(o.pairs)}</strong><span className="muted small">in {num(o.threads)} chats</span></div>
              <div className="tile"><span className="mono muted">Answered</span><strong>{Math.round((o.answered / o.pairs) * 100)}%</strong><span className="muted small">{num(o.pairs - o.answered)} got no reply</span></div>
              <div className="tile"><span className="mono muted">Typical reply time</span><strong>{duration(o.median_response_seconds)}</strong><span className="muted small">half of replies are faster</span></div>
            </div>
            {o.unsorted > 0 && <p className="muted small">{num(o.unsorted)} recent questions are still waiting to be sorted.</p>}
            <div className="topics">
              {o.topics.map((t) => (
                <button key={t.topic} className="topic" aria-pressed={topic === t.topic} onClick={() => setTopic(topic === t.topic ? null : t.topic)}>
                  <span className="l1"><strong>{topicLabel(t.topic)}</strong><span>{num(t.questions)}</span></span>
                  <span className="bar"><i style={{ width: `${Math.max(2, (t.questions / biggest) * 100)}%` }} /></span>
                  <span className="muted small">
                    {Math.round((t.answered / t.questions) * 100)}% answered · typical reply {duration(t.median_response_seconds)}
                  </span>
                </button>
              ))}
            </div>
            {topic && (
              <div className="examples">
                <div className="exhead">
                  <h3>{topicLabel(topic)}: what was asked, and how you answered</h3>
                  <label className="check small">
                    <input type="checkbox" checked={onlyUnanswered} onChange={(e) => setOnlyUnanswered(e.target.checked)} /> Only unanswered
                  </label>
                </div>
                {pairs === null && <p className="muted">Loading…</p>}
                {pairs?.length === 0 && <p className="muted">Nothing here.</p>}
                {pairs?.map((p) => (
                  <div className="qa" key={p.id}>
                    <div className="q"><span className="mono muted">Customer{p.kind === 'comment' ? ' · comment' : ''} · {day(p.asked_at)}</span><p>{p.question}</p></div>
                    {p.answer ? (
                      <div className="a"><span className="mono muted">{p.answered_by === 'ai' ? 'AI' : 'Your team'} · after {duration(p.response_seconds)}</span><p>{p.answer}</p></div>
                    ) : (
                      <div className="a none"><span className="mono">No reply</span></div>
                    )}
                    <Link className="small" href={`/inbox?c=${p.conversation_id}`}>Open chat</Link>
                  </div>
                ))}
                {morePairs && <button className="btn" onClick={showMore}>Show more</button>}
              </div>
            )}
          </>
        )}
      </section>

      <section className="section">
        <h2><span className="step mono">3</span> Answers learned from your chats</h2>
        <p className="muted">
          The AI reads how your team answered and drafts standard answers. Nothing is used with customers until someone here marks it Correct.
        </p>
        {!data.ai.ready ? (
          <p className="notice">AI is not switched on for this deployment yet. Importing and sorting work without it; drafting answers starts once the AI key is added.</p>
        ) : estimate && estimate.topics.length === 0 ? (
          <p className="muted">Not enough answered questions yet. The AI needs at least 3 answered questions on a topic.</p>
        ) : (
          estimate &&
          data.canManage && (
            <div className="learnbar">
              <button className="btn accent" onClick={learn} disabled={Boolean(learning) || running}>
                {learning ? 'Learning…' : counts.draft + counts.approved > 0 ? 'Learn again' : 'Learn answers'}
              </button>
              <span className="small muted" aria-live="polite">
                {learning
                  ? `Studying ${learning}`
                  : `Will study ${num(estimate.pairs)} answered questions in ${estimate.topics.length} topics. AI cost: ${money(estimate.estimate.usd)}. Phone numbers and emails are removed first.`}
              </span>
            </div>
          )
        )}

        <div className="statusrow" role="group" aria-label="Review status">
          <button aria-pressed={tab === 'draft'} onClick={() => setTab('draft')}>To review {counts.draft > 0 && `(${counts.draft})`}</button>
          <button aria-pressed={tab === 'approved'} onClick={() => setTab('approved')}>Approved {counts.approved > 0 && `(${counts.approved})`}</button>
          <button aria-pressed={tab === 'rejected'} onClick={() => setTab('rejected')}>Rejected {counts.rejected > 0 && `(${counts.rejected})`}</button>
        </div>
        {answers === null && <p className="muted">Loading…</p>}
        {answers?.length === 0 && (
          <p className="muted">{tab === 'draft' ? 'Nothing to review right now.' : tab === 'approved' ? 'No approved answers yet.' : 'Nothing rejected.'}</p>
        )}
        {answers?.map((a) => (
          <article className="answer" key={a.id}>
            <div className="l1"><span className="tag mono">{topicLabel(a.topic)}</span><span className="muted small">Seen in {a.evidence_count} {a.evidence_count === 1 ? 'chat' : 'chats'}</span></div>
            <h3>{a.question}</h3>
            {editing?.id === a.id ? (
              <textarea className="input" rows={4} value={editing.text} maxLength={2000} aria-label="Corrected answer" onChange={(e) => setEditing({ id: a.id, text: e.target.value })} />
            ) : (
              <p className="text">{a.answer}</p>
            )}
            {a.note && <p className="small note">Check: {a.note}</p>}
            {a.status !== 'draft' && a.answer !== a.draft_answer && <p className="small muted">Edited by your team. The AI first wrote: “{a.draft_answer}”</p>}
            <div className="actions">
              {editing?.id === a.id ? (
                <>
                  <button className="btn primary" disabled={!editing.text.trim()} onClick={() => review(a.id, 'approved', editing.text)}>Save and approve</button>
                  <button className="btn" onClick={() => setEditing(null)}>Cancel</button>
                </>
              ) : (
                <>
                  {a.status !== 'approved' && <button className="btn primary" onClick={() => review(a.id, 'approved')}>Correct</button>}
                  <button className="btn" onClick={() => setEditing({ id: a.id, text: a.answer })}>Fix</button>
                  {a.status !== 'rejected' && <button className="btn" onClick={() => review(a.id, 'rejected')}>Wrong</button>}
                </>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
