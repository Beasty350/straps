import crypto from 'crypto';
import speakeasy from 'speakeasy';

const AUTH_APP_STEP = 30; // what Google Authenticator used

function otpKey(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set');
  return s;
}

// Random 6-digit code, new on every call
export function generateOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

// Only the hash is stored; it is bound to the email so a code can't be replayed for another account
export function hashOtp(email: string, code: string): string {
  return crypto
    .createHmac('sha256', otpKey())
    .update(`${email.trim().toLowerCase()}:${String(code).trim()}`)
    .digest('hex');
}

export function otpMatches(email: string, code: string, hash?: string | null): boolean {
  if (!hash) return false;
  const a = Buffer.from(hashOtp(email, code));
  const b = Buffer.from(hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Legacy: lets old users still use their Authenticator app as a fallback
export function verifyAuthenticatorCode(secret: string, token: string): boolean {
  return speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token: String(token).trim(),
    step: AUTH_APP_STEP,
    digits: 6,
    window: 1,
  });
}