import crypto from 'crypto';

function secret() {
  const s = process.env.AUTH_TOKEN_SECRET;
  if (!s) throw new Error('AUTH_TOKEN_SECRET is not set');
  return s;
}

const sign = (body: string) =>
  crypto.createHmac('sha256', secret()).update(body).digest('base64url');

export function signToken(payload: Record<string, any>, ttlMs: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyToken<T = any>(token: string): T | null {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > Date.now() ? (data as T) : null;
  } catch {
    return null;
  }
}

// Binds the update token to the current password, so it dies once the password changes
export const passwordFingerprint = (hash?: string | null) =>
  crypto.createHash('sha256').update(hash || '').digest('hex').slice(0, 16);