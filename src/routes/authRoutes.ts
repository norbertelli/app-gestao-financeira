import crypto from 'node:crypto';
import { Router } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { SUPER_ADMIN_EMAIL } from '../db/users.ts';
import { hashPassword, verifyPassword, signSessionToken } from '../lib/localAuth.ts';
import { requireAuth } from '../middleware/auth.ts';

const router = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeUser(row: typeof users.$inferSelect) {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    photoURL: row.photoURL,
    phone: row.phone,
    role: row.role,
  };
}

router.post('/register', async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayNameRaw =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
    const phoneRaw =
      typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 30) : '';

    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({
        error: 'A senha deve ter entre 6 e 128 caracteres.',
      });
    }

    const existingRows = await db
      .select({
        uid: users.uid,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(sql`lower(${users.email})`, rawEmail))
      .limit(1);

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const msg = existing.passwordHash
        ? 'Este e-mail já está cadastrado. Vá na aba "Entrar" para fazer login.'
        : 'Este e-mail já está cadastrado com login Google. Clique em "Continuar com Google" para entrar.';
      return res.status(409).json({ error: msg, code: 'auth/email-already-in-use' });
    }

    const uid = `usr_${crypto.randomUUID()}`;
    const role = rawEmail === SUPER_ADMIN_EMAIL ? 'admin' : 'user';
    const passwordHash = hashPassword(password);
    const displayName = displayNameRaw || rawEmail.split('@')[0] || 'Usuário FinFlow';

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: rawEmail,
        passwordHash,
        displayName,
        photoURL: '',
        phone: phoneRaw || null,
        role,
        hasInitializedData: false,
        subscriptionPlan: role === 'admin' ? 'ENTERPRISE' : 'FREE',
        subscriptionStatus: 'ACTIVE',
        isPro: role === 'admin',
      })
      .returning();

    const token = signSessionToken({
      uid: created.uid,
      email: created.email,
      role: created.role,
    });

    return res.status(201).json({
      token,
      user: sanitizeUser(created),
    });
  } catch (err) {
    console.error('POST /api/auth/register error:', err);
    return res.status(500).json({ error: 'Não foi possível criar a conta. Tente novamente.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawEmail || !password) {
      return res.status(400).json({ error: 'Informe seu e-mail e senha para entrar.' });
    }

    const rows = await db
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, rawEmail))
      .limit(1);

    if (rows.length === 0) {
      return res.status(401).json({
        error: 'E-mail ou senha incorretos.',
        code: 'auth/invalid-credential',
      });
    }

    const found = rows[0];
    if (!found.passwordHash || !verifyPassword(password, found.passwordHash)) {
      return res.status(401).json({
        error: found.passwordHash
          ? 'E-mail ou senha incorretos.'
          : 'Esta conta utiliza login com o Google. Clique em "Continuar com Google" para entrar.',
        code: 'auth/invalid-credential',
      });
    }

    const effectiveRole = rawEmail === SUPER_ADMIN_EMAIL ? 'admin' : found.role;
    const token = signSessionToken({
      uid: found.uid,
      email: found.email,
      role: effectiveRole,
    });

    return res.status(200).json({
      token,
      user: {
        ...sanitizeUser(found),
        role: effectiveRole,
      },
    });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return res.status(500).json({ error: 'Não foi possível realizar o login. Tente novamente.' });
  }
});

router.put('/password', requireAuth, async (req, res) => {
  try {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({
        error: 'A nova senha deve ter entre 6 e 128 caracteres.',
      });
    }

    const passwordHash = hashPassword(newPassword);
    await db
      .update(users)
      .set({
        passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, req.user!.uid));

    return res.json({ success: true });
  } catch (err) {
    console.error('PUT /api/auth/password error:', err);
    return res.status(500).json({ error: 'Não foi possível atualizar a senha.' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

export default router;
