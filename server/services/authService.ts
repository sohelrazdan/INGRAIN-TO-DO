import crypto from 'crypto';
import type express from 'express';
import type { EmployeeRecord, EmployeeRole, PublicEmployee } from '../types.ts';
import { DataService, toPublicEmployee } from './dataService.ts';

export const SESSION_COOKIE_NAME = 'itask_session';
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const PIN_LOCKOUT_MAX_ATTEMPTS = 5;
export const PIN_LOCKOUT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

const SCRYPT_OPTIONS = { N: 4096, r: 8, p: 1 };

export interface AuthenticatedRequest extends express.Request {
  sessionTokenHash?: string;
  currentUser?: PublicEmployee;
}

export function isValidPin(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}

export function hashPin(pin: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64, SCRYPT_OPTIONS).toString('hex');
  return { salt, hash };
}

export function verifyPin(pin: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(pin, salt, 64, SCRYPT_OPTIONS);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(value);
      } catch {
        map[key] = value;
      }
    }
  }
  return map;
}

/**
 * Isolated PIN-only authentication and session service.
 * Decoupled from React UI and database implementation so it works identically
 * with the local JSON store or a future Windows Node.js + Express + SQLite backend.
 */
export class AuthService {
  private readonly dataService: DataService;
  private readonly failuresByIp = new Map<string, { count: number; lockedUntil: number }>();

  constructor(dataService: DataService) {
    this.dataService = dataService;
    this.bootstrapFromEnvIfConfigured();
  }

  /**
   * Optional environment-based first-run Admin bootstrap (only if no employees exist yet).
   * Never uses hardcoded PINs.
   */
  private bootstrapFromEnvIfConfigured() {
    if (this.dataService.hasAnyEmployees()) return;
    const envPin = process.env.ITASK_ADMIN_PIN?.trim();
    const envName = process.env.ITASK_ADMIN_NAME?.trim() || 'Administrator';
    if (isValidPin(envPin)) {
      const { salt, hash } = hashPin(envPin);
      const now = new Date().toISOString();
      this.dataService.createEmployee({
        id: `emp_${crypto.randomBytes(6).toString('hex')}`,
        name: envName.slice(0, 100),
        role: 'Admin',
        active: true,
        pinSalt: salt,
        pinHash: hash,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  /**
   * Constant-scan lookup across all employees so timing does not reveal
   * employee ordering or whether an account exists.
   */
  public findEmployeeByPin(pin: string): EmployeeRecord | null {
    if (!isValidPin(pin)) return null;
    const records = this.dataService.listEmployeeRecords();
    let matched: EmployeeRecord | null = null;
    for (const emp of records) {
      if (verifyPin(pin, emp.pinSalt, emp.pinHash)) {
        matched = emp;
      }
    }
    return matched;
  }

  /**
   * Prevents duplicate PINs across all employees (active and inactive).
   */
  public isPinInUse(pin: string, excludeEmployeeId?: string): boolean {
    if (!isValidPin(pin)) return false;
    const records = this.dataService.listEmployeeRecords();
    let duplicate = false;
    for (const emp of records) {
      if (excludeEmployeeId && emp.id === excludeEmployeeId) continue;
      if (verifyPin(pin, emp.pinSalt, emp.pinHash)) {
        duplicate = true;
      }
    }
    return duplicate;
  }

  public getClientIp(req: express.Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
  }

  public getLockoutStatus(ip: string): { locked: boolean; retryAfterSeconds: number; attemptsUsed: number } {
    const now = Date.now();
    const entry = this.failuresByIp.get(ip);
    if (!entry) {
      return { locked: false, retryAfterSeconds: 0, attemptsUsed: 0 };
    }
    if (entry.lockedUntil > 0) {
      if (now >= entry.lockedUntil) {
        this.failuresByIp.delete(ip);
        return { locked: false, retryAfterSeconds: 0, attemptsUsed: 0 };
      }
      return {
        locked: true,
        retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
        attemptsUsed: entry.count,
      };
    }
    return { locked: false, retryAfterSeconds: 0, attemptsUsed: entry.count };
  }

  public recordFailure(ip: string): { locked: boolean; remainingAttempts: number; retryAfterSeconds: number } {
    const now = Date.now();
    const existing = this.failuresByIp.get(ip);
    const nextCount = existing && (existing.lockedUntil === 0 || now < existing.lockedUntil) ? existing.count + 1 : 1;

    if (nextCount >= PIN_LOCKOUT_MAX_ATTEMPTS) {
      const lockedUntil = now + PIN_LOCKOUT_WINDOW_MS;
      this.failuresByIp.set(ip, { count: nextCount, lockedUntil });
      return {
        locked: true,
        remainingAttempts: 0,
        retryAfterSeconds: Math.ceil(PIN_LOCKOUT_WINDOW_MS / 1000),
      };
    }

    this.failuresByIp.set(ip, { count: nextCount, lockedUntil: 0 });
    return {
      locked: false,
      remainingAttempts: PIN_LOCKOUT_MAX_ATTEMPTS - nextCount,
      retryAfterSeconds: 0,
    };
  }

  public clearFailures(ip: string): void {
    this.failuresByIp.delete(ip);
  }

  public createSession(userId: string, role: EmployeeRole): { token: string; tokenHash: string; expiresAt: number } {
    const now = Date.now();
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const expiresAt = now + SESSION_TTL_MS;
    this.dataService.saveSession({
      tokenHash,
      userId,
      role,
      createdAt: now,
      expiresAt,
    });
    return { token, tokenHash, expiresAt };
  }

  private isHttpsRequest(req: express.Request): boolean {
    const proto = req.headers['x-forwarded-proto'];
    if (typeof proto === 'string') {
      return proto.split(',')[0].trim().toLowerCase() === 'https';
    }
    return Boolean(req.secure);
  }

  public setSessionCookie(req: express.Request, res: express.Response, token: string): void {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
    const secure = this.isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      `Max-Age=${maxAgeSec}`,
      'HttpOnly',
      secure ? 'Secure' : '',
      secure ? 'SameSite=None' : 'SameSite=Lax',
      secure ? 'Partitioned' : '',
    ].filter(Boolean);
    res.append('Set-Cookie', parts.join('; '));
  }

  public clearSessionCookie(req: express.Request, res: express.Response): void {
    const secure = this.isHttpsRequest(req);
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'Max-Age=0',
      'HttpOnly',
      secure ? 'Secure' : '',
      secure ? 'SameSite=None' : 'SameSite=Lax',
      secure ? 'Partitioned' : '',
    ].filter(Boolean);
    res.append('Set-Cookie', parts.join('; '));
  }

  public extractToken(req: express.Request): { token: string; viaCookie: boolean } | null {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.slice(7).trim();
      if (token.length >= 32 && token.length <= 128) {
        return { token, viaCookie: false };
      }
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (cookieToken && cookieToken.length >= 32 && cookieToken.length <= 128) {
      return { token: cookieToken, viaCookie: true };
    }
    return null;
  }

  private passesCsrfCheck(req: express.Request): boolean {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
    if (req.headers['x-requested-with'] === 'iTask') return true;

    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (origin && host) {
      try {
        const parsed = new URL(origin);
        if (parsed.host.toLowerCase() === host.split(',')[0].trim().toLowerCase()) {
          return true;
        }
      } catch {
        return false;
      }
    }
    return false;
  }

  public resolveAuthenticatedUser(req: express.Request): { user: PublicEmployee; tokenHash: string } | null {
    const extracted = this.extractToken(req);
    if (!extracted) return null;

    const tokenHash = hashSessionToken(extracted.token);
    const session = this.dataService.findSessionByTokenHash(tokenHash);
    if (!session || Date.now() > session.expiresAt) {
      if (session) this.dataService.deleteSessionByTokenHash(tokenHash);
      return null;
    }

    const employee = this.dataService.findEmployeeById(session.userId);
    if (!employee || !employee.active) {
      this.dataService.deleteSessionByTokenHash(tokenHash);
      return null;
    }

    return { user: toPublicEmployee(employee), tokenHash };
  }

  public revokeToken(token: string): void {
    this.dataService.deleteSessionByTokenHash(hashSessionToken(token));
  }

  public revokeAllForUser(userId: string, keepTokenHash?: string): void {
    this.dataService.deleteSessionsForUser(userId, keepTokenHash);
  }

  public requireAuth = (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    const extracted = this.extractToken(req);
    if (!extracted) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (extracted.viaCookie && !this.passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Request origin verification failed.' });
      return;
    }

    const tokenHash = hashSessionToken(extracted.token);
    const session = this.dataService.findSessionByTokenHash(tokenHash);
    if (!session || Date.now() > session.expiresAt) {
      if (session) this.dataService.deleteSessionByTokenHash(tokenHash);
      this.clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired. Please enter your PIN again.' });
      return;
    }

    const employee = this.dataService.findEmployeeById(session.userId);
    if (!employee || !employee.active) {
      this.dataService.deleteSessionByTokenHash(tokenHash);
      this.clearSessionCookie(req, res);
      res.status(401).json({ error: 'Account is inactive. Please contact your administrator.' });
      return;
    }

    req.sessionTokenHash = tokenHash;
    req.currentUser = toPublicEmployee(employee);
    next();
  };

  public requireAdmin = (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    if (!req.currentUser || req.currentUser.role !== 'Admin') {
      res.status(403).json({ error: 'Administrator permission required.' });
      return;
    }
    next();
  };
}
