export const prerender = false;

import type { APIRoute } from 'astro';
import { verifyStoreTurnstile } from '../../lib/turnstile';

export const POST: APIRoute = async ({ request, url, locals }) => {
  const secret = locals.runtime?.env?.CLOUDFLARE_TURNSTILE_SECRET_KEY
    ?? import.meta.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
  if (!secret) return Response.json({ success: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

  const body = await request.json().catch(() => null);
  const clientIp = request.headers.get('CF-Connecting-IP') ?? undefined;
  const success = await verifyStoreTurnstile(secret, body?.token, url.hostname, clientIp);
  return Response.json({ success }, { status: success ? 200 : 403, headers: { 'Cache-Control': 'no-store' } });
};
