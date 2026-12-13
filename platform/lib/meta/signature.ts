import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Checks the X-Hub-Signature-256 header Meta adds to every webhook delivery.
 * The signature is an HMAC-SHA256 of the exact request body, keyed with the app secret,
 * so only Meta (or someone holding the app secret) can produce a valid one.
 */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !header.startsWith('sha256=') || !appSecret) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody, 'utf8').digest();
  let given: Buffer;
  try {
    given = Buffer.from(header.slice('sha256='.length), 'hex');
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** appsecret_proof: proves to Meta that a call made with a token really comes from our server. */
export function appSecretProof(accessToken: string, appSecret: string): string {
  return createHmac('sha256', appSecret).update(accessToken).digest('hex');
}
