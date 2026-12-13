import { requireShop } from '@/lib/auth';
import { appUrl, metaConfigured } from '@/lib/env';
import type { Channel } from '@/lib/types';
import { headers } from 'next/headers';
import { CopyButton } from './CopyButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Channels · AiSalesman' };

const ERRORS: Record<string, string> = {
  cancelled: 'Facebook was not connected because the request was cancelled.',
  expired: 'That took too long, so the request expired. Start the connection again.',
  no_pages: 'No Facebook Page was selected. Start again and tick the page for this shop.',
  failed: 'Facebook did not complete the connection. Try again in a minute.',
  not_allowed: 'Only the shop owner or a manager can connect channels.',
  meta_not_set_up: 'Facebook and Instagram are not switched on for this app yet.',
};

const KIND_LABEL = { messenger: 'Facebook Page', instagram: 'Instagram', webchat: 'Website chat' } as const;

export default async function ChannelsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, shop } = await requireShop();
  const query = await searchParams;
  const { data } = await supabase.from('channels').select('*').eq('shop_id', shop.id).order('created_at');
  const channels = (data ?? []) as Channel[];
  const social = channels.filter((c) => c.kind !== 'webchat');
  const widget = channels.find((c) => c.kind === 'webchat');

  const host = (await headers()).get('host');
  const hosted = process.env.APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const origin = hosted ? appUrl() : `${/^(localhost|127\.)/.test(host ?? '') ? 'http' : 'https'}://${host}`;
  const embed = widget ? `<script src="${origin}/widget.js" data-key="${widget.external_id}" async></script>` : '';
  const metaReady = metaConfigured();
  const canConnect = shop.role !== 'agent';

  const connected = Number(query.connected ?? 0);
  const taken = Number(query.taken ?? 0);

  return (
    <div className="page">
      <h1>Channels</h1>

      {query.welcome && <p className="notice ok">Your shop is ready. Connect a channel below and messages start arriving in the inbox.</p>}
      {connected > 0 && <p className="notice ok" role="status">Connected {connected} {connected === 1 ? 'channel' : 'channels'}. New messages and comments now arrive in the inbox, and past chats are being read for <a href="/training">AI training</a>.</p>}
      {taken > 0 && (
        <p className="notice error" role="alert">
          {taken === 1 ? 'One page is' : `${taken} pages are`} already connected to another shop on AiSalesman, so {taken === 1 ? 'it was' : 'they were'} skipped. Disconnect there first.
        </p>
      )}
      {query.error && <p className="notice error" role="alert">{ERRORS[query.error] ?? 'Something went wrong. Try again.'}</p>}

      <section className="section">
        <h2>Facebook and Instagram</h2>
        <p className="muted">Messenger chats, Instagram messages and comments on your posts, all in one inbox.</p>
        <ol className="steps">
          <li>Sign in to Facebook with the account that manages the page.</li>
          <li>Tick only the page (and its Instagram account) for this shop.</li>
          <li>Keep every permission switched on, or messages will not arrive.</li>
        </ol>
        <div>
          {metaReady && canConnect ? (
            <a className="btn accent" href="/api/meta/connect">{social.length ? 'Connect another page' : 'Connect Facebook and Instagram'}</a>
          ) : (
            <span className="btn accent" aria-disabled="true">Connect Facebook and Instagram</span>
          )}
        </div>
        {!metaReady && (
          <p className="notice">
            Waiting for the Meta app details. Once the app ID, app secret and verify token are added to this deployment, this button switches on.
          </p>
        )}
        {metaReady && !canConnect && <p className="muted">Ask the shop owner or a manager to connect a page.</p>}
        {social.length > 0 && (
          <div className="rows">
            {social.map((c) => (
              <div className="row" key={c.id}>
                <div>
                  <strong>{c.name ?? c.external_id}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{KIND_LABEL[c.kind]}</div>
                </div>
                {c.status === 'needs_reconnect' ? (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <span className="pill warn mono">Connection lost</span>
                    {metaReady && canConnect && <a className="btn" href="/api/meta/connect">Reconnect</a>}
                  </div>
                ) : (
                  <span className="pill mono">Connected</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {widget && (
        <section className="section">
          <h2>Website chat</h2>
          <p className="muted">
            Adds a chat button to your website. Paste this line just before <code>&lt;/body&gt;</code> on every page.
          </p>
          <pre className="code">{embed}</pre>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <CopyButton text={embed} />
            <a className="btn" href={`/widget/${widget.external_id}`} target="_blank" rel="noreferrer">Try the chat window</a>
          </div>
        </section>
      )}

      {canConnect && (
        <section className="section">
          <h2>For the Meta app setup</h2>
          <p className="muted">Paste this address into the Meta app&apos;s webhook settings (Messenger and Instagram products).</p>
          <pre className="code">{origin}/api/webhooks/meta</pre>
          <div><CopyButton text={`${origin}/api/webhooks/meta`} label="Copy address" /></div>
        </section>
      )}
    </div>
  );
}
