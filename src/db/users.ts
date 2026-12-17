import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export const SUPER_ADMIN_EMAIL = 'norberto.bertelli.nb@gmail.com';

export interface UserRecordInput {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  phone?: string | null;
  role?: 'admin' | 'user';
}

export async function getOrCreateUser(input: UserRecordInput) {
  try {
    const cleanEmail = (input.email || '').trim().toLowerCase();
    const defaultRole =
      cleanEmail === SUPER_ADMIN_EMAIL || input.role === 'admin' ? 'admin' : 'user';

    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.uid, input.uid))
      .limit(1);

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const shouldUpgradeAdmin = cleanEmail === SUPER_ADMIN_EMAIL && existing.role !== 'admin';

      if (shouldUpgradeAdmin || (input.phone && input.phone !== existing.phone)) {
        const [updated] = await db
          .update(users)
          .set({
            email: input.email || existing.email,
            displayName: input.displayName || existing.displayName,
            photoURL: input.photoURL || existing.photoURL,
            phone: input.phone ?? existing.phone,
            role: shouldUpgradeAdmin ? 'admin' : existing.role,
            updatedAt: new Date(),
          })
          .where(eq(users.uid, input.uid))
          .returning();
        return updated;
      }

      return existing;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email || '',
        displayName: input.displayName || 'Usuário FinFlow',
        photoURL: input.photoURL || '',
        phone: input.phone || null,
        role: defaultRole,
        hasInitializedData: false,
        subscriptionPlan: defaultRole === 'admin' ? 'ENTERPRISE' : 'FREE',
        subscriptionStatus: 'ACTIVE',
        isPro: defaultRole === 'admin',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email || '',
          displayName: input.displayName || 'Usuário FinFlow',
          photoURL: input.photoURL || '',
          updatedAt: new Date(),
        },
      })
      .returning();

    return created;
  } catch (error) {
    throw new Error('Failed to load or create user profile', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    email?: string;
    displayName?: string;
    photoURL?: string;
    phone?: string;
    hasInitializedData?: boolean;
    lastSeededAt?: string;
    lastZeroedAt?: string;
  }
) {
  try {
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (updates.email !== undefined) patch.email = updates.email;
    if (updates.displayName !== undefined) patch.displayName = updates.displayName;
    if (updates.photoURL !== undefined) patch.photoURL = updates.photoURL;
    if (updates.phone !== undefined) patch.phone = updates.phone;
    if (updates.hasInitializedData !== undefined) patch.hasInitializedData = updates.hasInitializedData;
    if (updates.lastSeededAt !== undefined) patch.lastSeededAt = updates.lastSeededAt;
    if (updates.lastZeroedAt !== undefined) patch.lastZeroedAt = updates.lastZeroedAt;

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.uid, uid))
      .returning();

    return updated;
  } catch (error) {
    throw new Error('Failed to update user profile', { cause: error });
  }
}
