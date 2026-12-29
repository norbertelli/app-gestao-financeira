import crypto from 'node:crypto';

const SESSION_ISSUER = 'finflow-local';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

// Use SESSION_SECRET from environment when configured; otherwise generate an in-memory secret per server lifecycle
const SESSION_SECRET: string =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface LocalSessionPayload {
  uid: string;
  email: string;
  role: string;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signSessionToken(payload: LocalSessionPayload): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerPart = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const bodyPart = base64UrlEncode(
    JSON.stringify({
      iss: SESSION_ISSUER,
      sub: payload.uid,
      email: payload.email,
      role: payload.role,
      iat: nowSec,
      exp: nowSec + SESSION_TTL_SECONDS,
    })
  );
  const signingInput = `${headerPart}.${bodyPart}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(signingInput)
    .digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): LocalSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerPart, bodyPart, sigPart] = parts;
  if (!headerPart || !bodyPart || !sigPart) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerPart));
    if (header?.alg !== 'HS256' || header?.typ !== 'JWT') {
      return null;
    }

    const signingInput = `${headerPart}.${bodyPart}`;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', SESSION_SECRET).update(signingInput).digest()
    );

    const a = Buffer.from(sigPart, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const claims = JSON.parse(base64UrlDecode(bodyPart));
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      claims?.iss !== SESSION_ISSUER ||
      typeof claims?.sub !== 'string' ||
      !claims.sub ||
      typeof claims?.exp !== 'number' ||
      claims.exp <= nowSec
    ) {
      return null;
    }

    return {
      uid: claims.sub,
      email: typeof claims.email === 'string' ? claims.email : '',
      role: typeof claims.role === 'string' ? claims.role : 'user',
    };
  } catch {
    return null;
  }
}
