import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';

/**
 * Signed "state" for the Facebook Login round trip. It carries which shop started the
 * connection and expires after 15 minutes, so the callback cannot be replayed or forged.
 */
export interface ConnectState {
  shop: string;
  user: string;
  nonce: string;
  exp: number;
}

const sign = (data: string) => createHmac('sha256', env('STATE_SECRET')).update(data).digest('base64url');

export function createState(shop: string, user: string): { state: string; nonce: string } {
  const nonce = randomBytes(16).toString('hex');
  const body = Buffer.from(JSON.stringify({ shop, user, nonce, exp: Date.now() + 15 * 60_000 } satisfies ConnectState)).toString('base64url');
  return { state: `${body}.${sign(body)}`, nonce };
}

export function readState(state: string | null, cookieNonce: string | undefined): ConnectState | null {
  if (!state) return null;
  const [body, signature] = state.split('.');
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString()) as ConnectState;
    if (parsed.exp < Date.now() || !cookieNonce || parsed.nonce !== cookieNonce) return null;
    return parsed;
  } catch {
    return null;
  }
}
