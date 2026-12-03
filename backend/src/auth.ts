import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const RUNTIME_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || RUNTIME_SECRET;
}

export type AdminRole = 'super_admin' | 'store_admin';

export interface AdminUserRecord {
  id_admin: number;
  username: string;
  nama_lengkap: string;
  role: AdminRole;
  id_umkm: number | null;
  password_hash: string;
  created_at: string;
}

export interface AuthTokenPayload {
  sub: number;
  username: string;
  nama_lengkap: string;
  role: AdminRole;
  id_umkm: number | null;
  nama_umkm: string | null;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHex, 'hex');
  if (derivedBuffer.length !== originalBuffer.length) return false;
  return crypto.timingSafeEqual(derivedBuffer, originalBuffer);
}

export function verifyPasscodeEnv(candidate: string, configured: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'exp'>): string {
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Partial<AuthTokenPayload>;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    const role: AdminRole = parsed.role === 'store_admin' ? 'store_admin' : 'super_admin';
    const id_umkm =
      role === 'store_admin' && typeof parsed.id_umkm === 'number' && parsed.id_umkm > 0
        ? parsed.id_umkm
        : null;
    if (role === 'store_admin' && id_umkm === null) {
      return null;
    }
    return {
      sub: typeof parsed.sub === 'number' ? parsed.sub : 0,
      username: typeof parsed.username === 'string' ? parsed.username : '',
      nama_lengkap: typeof parsed.nama_lengkap === 'string' ? parsed.nama_lengkap : '',
      role,
      id_umkm,
      nama_umkm: typeof parsed.nama_umkm === 'string' ? parsed.nama_umkm : null,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  admin?: AuthTokenPayload;
}

export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi admin diperlukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifyAuthToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau sudah kedaluwarsa.' });
    return;
  }
  req.admin = verified;
  next();
}

export function requireSuperAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  requireAdminAuth(req, res, () => {
    if (req.admin?.role !== 'super_admin') {
      res.status(403).json({ error: 'Akses khusus Super Admin.' });
      return;
    }
    next();
  });
}
