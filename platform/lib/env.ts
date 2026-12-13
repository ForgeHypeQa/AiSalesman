/** Reads a required environment variable, with a clear error when it is missing. */
export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See platform/.env.example.`);
  return value;
}

// NEXT_PUBLIC_ values must be read with the full literal name so Next.js can inline them.
export const supabaseUrl = () =>
  process.env.NEXT_PUBLIC_SUPABASE_URL || env('NEXT_PUBLIC_SUPABASE_URL');
export const supabasePublicKey = () =>
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
export const supabaseSecretKey = () =>
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env('SUPABASE_SECRET_KEY');

export const graphVersion = () => process.env.META_GRAPH_VERSION || 'v26.0';

/** True once the three Meta values are set; until then the Connect button explains what is missing. */
export const metaConfigured = () =>
  Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_VERIFY_TOKEN);

/** Public address of this app, used for links that leave the app (Facebook redirect, embed code). */
export function appUrl(request?: Request): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const fixed = process.env.APP_URL || (vercel ? `https://${vercel}` : '');
  if (fixed) return fixed.replace(/\/$/, '');
  if (request) return new URL(request.url).origin;
  return 'http://localhost:3000';
}
