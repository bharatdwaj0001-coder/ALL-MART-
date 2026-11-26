import { NextFunction, Request, Response } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { distributors, retailers, users } from '../db/schema.ts';

const INITIAL_ADMIN_EMAIL = 'bharatdwaj0001@gmail.com';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  status: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
  retailer?: typeof retailers.$inferSelect | null;
  distributor?: typeof distributors.$inferSelect | null;
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<{
  user: DbUser;
  retailer: typeof retailers.$inferSelect | null;
  distributor: typeof distributors.$inferSelect | null;
}> {
  const email = (decoded.email || '').toLowerCase();
  const fullName = decoded.name || email.split('@')[0] || 'ALL MART User';
  const defaultRole = email === INITIAL_ADMIN_EMAIL ? 'admin' : 'retailer';

  const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);

  let userRecord: DbUser;
  if (existing.length === 0) {
    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        fullName,
        role: defaultRole,
        status: 'active',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    userRecord = inserted[0];
  } else {
    userRecord = existing[0];
    if (email === INITIAL_ADMIN_EMAIL && userRecord.role !== 'admin') {
      const updated = await db
        .update(users)
        .set({ role: 'admin', email })
        .where(eq(users.id, userRecord.id))
        .returning();
      userRecord = updated[0];
    }
  }

  const [retRows, distRows] = await Promise.all([
    db.select().from(retailers).where(eq(retailers.userId, userRecord.id)).limit(1),
    db.select().from(distributors).where(eq(distributors.userId, userRecord.id)).limit(1),
  ]);

  return {
    user: userRecord,
    retailer: retRows[0] ?? null,
    distributor: distRows[0] ?? null,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const synced = await syncFirebaseUser(decoded);

    if (synced.user.status === 'suspended') {
      return res.status(403).json({ error: 'This account has been suspended by marketplace administration.' });
    }

    req.firebaseUser = decoded;
    req.dbUser = synced.user;
    req.retailer = synced.retailer;
    req.distributor = synced.distributor;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const synced = await syncFirebaseUser(decoded);
    if (synced.user.status !== 'suspended') {
      req.firebaseUser = decoded;
      req.dbUser = synced.user;
      req.retailer = synced.retailer;
      req.distributor = synced.distributor;
    }
  } catch {
    // Public fallback when token is stale
  }
  next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator permission required.' });
  }
  next();
};
