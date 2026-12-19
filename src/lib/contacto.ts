export const CONTACT_RECIPIENT = 'zairenlab@gmail.com';
export const CONTACT_ACTION = 'zairen_contact';
export const MAX_CONTACT_BODY_BYTES = 12_288;
export const CONTACT_ORIGIN_LIMIT = 4;
export const CONTACT_GLOBAL_LIMIT = 35;
export const CONTACT_WINDOW_MS = 60 * 60 * 1000;

export interface ContactInput {
  email: string;
  message: string;
  token: string;
  submission: string;
}

export function parseContactInput(value: unknown): ContactInput | null {
  if (!value || typeof value !== 'object') return null;
  const { email, message, token, submission } = value as Partial<ContactInput>;
  if ([email, message, token, submission].some((item) => typeof item !== 'string')) return null;
  if (typeof email !== 'string' || typeof message !== 'string' || typeof token !== 'string' || typeof submission !== 'string') return null;
  const replyTo = email.trim();
  const text = message.trim();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(replyTo) || replyTo.length > 254) return null;
  if (text.length < 10 || text.length > 2000 || !token || token.length > 2048) return null;
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(submission)) return null;
  return { email: replyTo, message: text, token, submission: submission.toLowerCase() };
}

export async function readContactInput(request: Request): Promise<ContactInput | null> {
  if (Number(request.headers.get('Content-Length')) > MAX_CONTACT_BODY_BYTES || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let raw = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_CONTACT_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
    return parseContactInput(JSON.parse(raw + decoder.decode()));
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function contactResponse(status: number, message: string): Response {
  return Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } });
}
