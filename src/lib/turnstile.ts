export async function verifyStoreTurnstile(
  secret: string,
  token: unknown,
  hostname: string,
  clientIp?: string,
): Promise<boolean> {
  if (!secret || typeof token !== 'string' || !token || token.length > 2048) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (clientIp) body.set('remoteip', clientIp);
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const result: { success?: boolean; hostname?: string } = await response.json();
    return result.success === true && result.hostname === hostname;
  } catch {
    return false;
  }
}
