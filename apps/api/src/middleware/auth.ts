import type { Request, RequestHandler, Response } from 'express';
import { config } from '../config/env.js';
import { pool } from '../db/pool.js';
import { hashSessionToken } from '../security/authCrypto.js';

declare module 'express-serve-static-core' {
  interface Request {
    campusUserId?: string;
    campusSessionId?: string;
  }
}

export const sessionCookieName = 'campusos_session';

export function setSessionCookie(response: Response, token: string) {
  const secure = config.NODE_ENV === 'production' ? '; Secure' : '';
  response.append(
    'Set-Cookie',
    `${sessionCookieName}=${token}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=1209600${secure}`,
  );
}

export function clearSessionCookie(response: Response) {
  const secure = config.NODE_ENV === 'production' ? '; Secure' : '';
  response.append(
    'Set-Cookie',
    `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0${secure}`,
  );
}

export const requireAuth: RequestHandler = async (request, response, next) => {
  const token = sessionTokenFromRequest(request);
  if (!token) {
    response.status(401).json({ error: 'authentication_required' });
    return;
  }

  try {
    const { rows } = await pool.query<{ userId: string; sessionId: string }>(
      `SELECT user_id AS "userId", id AS "sessionId"
       FROM user_sessions
       WHERE token_hash = $1 AND expires_at > NOW()`,
      [hashSessionToken(token)],
    );
    const session = rows[0];
    if (!session) {
      clearSessionCookie(response);
      response.status(401).json({ error: 'authentication_required' });
      return;
    }

    request.campusUserId = session.userId;
    request.campusSessionId = session.sessionId;
    next();
  } catch (error) {
    next(error);
  }
};

export function authenticatedUserId(request: Request): string {
  if (!request.campusUserId) {
    throw new Error('Authenticated route is missing its user identity');
  }
  return request.campusUserId;
}

export function authenticatedSessionId(request: Request): string {
  if (!request.campusSessionId) {
    throw new Error('Authenticated route is missing its session identity');
  }
  return request.campusSessionId;
}

export function sessionTokenFromRequest(request: Request): string | null {
  const cookies = request.headers.cookie?.split(';') ?? [];
  const cookie = cookies
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`));
  const token = cookie?.slice(sessionCookieName.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
