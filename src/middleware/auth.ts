import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/localAuth.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { getOrCreateUser, SUPER_ADMIN_EMAIL } from '../db/users.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticação ausente.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Token de autenticação inválido.' });
  }

  // 1. Check PostgreSQL-backed local session token first
  const localClaims = verifySessionToken(token);
  if (localClaims) {
    try {
      const [dbUser] = await db
        .select({
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
          photoURL: users.photoURL,
          role: users.role,
        })
        .from(users)
        .where(eq(users.uid, localClaims.uid))
        .limit(1);

      if (!dbUser) {
        return res.status(401).json({ error: 'Sessão inválida ou usuário removido.' });
      }

      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        photoURL: dbUser.photoURL,
        role: dbUser.role,
      };
      return next();
    } catch (err) {
      console.error('Local auth user lookup failed:', err);
      return res.status(500).json({ error: 'Erro ao validar a sessão.' });
    }
  }

  // 2. Fallback to Firebase ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateUser({
      uid: decoded.uid,
      email: decoded.email ?? '',
      displayName: decoded.name ?? null,
      photoURL: decoded.picture ?? null,
    });

    req.user = {
      uid: dbUser.uid,
      email: dbUser.email,
      displayName: dbUser.displayName,
      photoURL: dbUser.photoURL,
      role: dbUser.role,
    };

    return next();
  } catch (err) {
    console.error('Authentication verification failed:', err);
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Autenticação necessária.' });
  }

  const emailLower = (req.user.email || '').toLowerCase();
  const isAdmin =
    req.user.role === 'admin' ||
    req.user.role === 'super_admin' ||
    emailLower === SUPER_ADMIN_EMAIL;

  if (!isAdmin) {
    return res.status(403).json({ error: 'Permissão de administrador necessária.' });
  }

  return next();
}
