import type { Request, Response, NextFunction } from 'express';
import { getOrCreateDbUser, getDbUserByUid } from '../db/repository.ts';
import { verifyAuthToken, verifyGuestToken } from '../server/auth.ts';

/**
 * Authentication middleware.
 *
 * Signed-in users send `Authorization: Bearer <token>`; the token is verified
 * server-side (JWT signature via Neon Auth's JWKS, or session lookup).
 * Guests send `x-guest-token`, an HMAC-signed id unique to each visitor.
 */

export interface AuthContextUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  isDemo: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthContextUser;
}

export const requireAuthOrDemo = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const guestHeader = req.headers['x-guest-token'];

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const identity = await verifyAuthToken(token);
    if (!identity) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }

    try {
      const dbUser = await getOrCreateDbUser({
        uid: identity.uid,
        email: identity.email || `${identity.uid}@users.vellum.local`,
        emailVerified: identity.emailVerified,
        displayName: identity.name || identity.email?.split('@')[0] || 'Creator',
        avatarUrl: '',
      });

      if (dbUser.status === 'suspended') {
        return res.status(403).json({ error: 'Account is suspended. Contact an administrator.' });
      }

      req.authUser = {
        uid: dbUser.uid,
        email: dbUser.email,
        displayName: dbUser.displayName,
        role: dbUser.role === 'admin' ? 'admin' : 'user',
        status: 'active',
        isDemo: false,
      };
      return next();
    } catch (error) {
      console.error('User sync error:', (error as Error).message);
      return res.status(503).json({ error: 'Service temporarily unavailable. Please try again.' });
    }
  }

  if (typeof guestHeader === 'string' && guestHeader) {
    const guestUid = verifyGuestToken(guestHeader);
    if (!guestUid) {
      return res.status(401).json({ error: 'Your guest session is invalid. Please reopen the studio.', code: 'guest_invalid' });
    }
    try {
      const guest = await getOrCreateDbUser({
        uid: guestUid,
        email: `${guestUid}@guest.vellum.local`,
        emailVerified: false,
        displayName: 'Guest',
        avatarUrl: '/src/assets/images/avatar_creative_director_1795323621597.jpg',
        forceRole: 'user',
      });
      if (guest.status === 'suspended') {
        return res.status(403).json({ error: 'This guest workspace has been suspended.' });
      }
      req.authUser = {
        uid: guest.uid,
        email: guest.email,
        displayName: guest.displayName,
        role: 'user',
        status: 'active',
        isDemo: true,
      };
      return next();
    } catch (error) {
      console.error('Guest sync error:', (error as Error).message);
      return res.status(503).json({ error: 'Service temporarily unavailable. Please try again.' });
    }
  }

  return res.status(401).json({ error: 'Sign in or open the studio as a guest to continue.' });
};

export const requireAuthenticatedUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Authentication required.' });
  }
  return requireAuthOrDemo(req, res, next);
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.authUser || req.authUser.isDemo) {
    return res.status(403).json({ error: 'Forbidden: Administrator role required.' });
  }
  const latest = await getDbUserByUid(req.authUser.uid);
  if (!latest || latest.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: Administrator privileges are required for this action.' });
  }
  return next();
};
