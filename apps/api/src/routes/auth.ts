import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  hashPassword,
  hashSessionToken,
  newSessionMaterial,
  verifyPassword,
} from '../security/authCrypto.js';
import {
  authenticatedUserId,
  clearSessionCookie,
  requireAuth,
  sessionTokenFromRequest,
  setSessionCookie,
} from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});

type UserRow = {
  id: string;
  name: string;
  email: string;
  studentId: string;
  university: string;
  program: string;
  year: string;
  bio: string;
  faculty: string;
  department: string;
  academicLevel: string;
  campus: string;
  campusLatitude: number | null;
  campusLongitude: number | null;
  createdAt: Date;
  updatedAt: Date;
};

type LoginRow = UserRow & { passwordHash: string };

const userSelect = `
  SELECT
    id,
    name,
    email,
    student_id AS "studentId",
    university,
    program,
    study_year AS year,
    bio,
    faculty,
    department,
    academic_level AS "academicLevel",
    campus,
    campus_latitude AS "campusLatitude",
    campus_longitude AS "campusLongitude",
    created_at AS "createdAt",
    updated_at AS "updatedAt"
  FROM users
`;

const loginUserSelect = `
  SELECT
    id,
    name,
    email,
    student_id AS "studentId",
    university,
    program,
    study_year AS year,
    bio,
    faculty,
    department,
    academic_level AS "academicLevel",
    campus,
    campus_latitude AS "campusLatitude",
    campus_longitude AS "campusLongitude",
    created_at AS "createdAt",
    updated_at AS "updatedAt",
    password_hash AS "passwordHash"
  FROM users
`;

const dummyPasswordHash = hashPassword('campusos-invalid-login-placeholder');

export const authRouter = Router();

authRouter.post('/register', async (request, response) => {
  const parsed = registerSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const { name, email, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  const session = newSessionMaterial();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const { rows } = await client.query<UserRow>(
      `INSERT INTO users (id, name, email, password_hash)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, student_id AS "studentId", university,
         program, study_year AS year, bio, faculty, department,
         academic_level AS "academicLevel", campus,
         campus_latitude AS "campusLatitude", campus_longitude AS "campusLongitude",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [randomUUID(), name, email, passwordHash],
    );
    const user = rows[0];
    if (!user) {
      throw new Error('Registration did not return the created account');
    }

    await client.query(
      `INSERT INTO user_sessions
         (id, user_id, token_hash, expires_at, user_agent, remote_address)
       VALUES ($1, $2, $3, $4, $5, $6::inet)`,
      [
        session.id,
        user.id,
        session.tokenHash,
        session.expiresAt,
        request.get('user-agent')?.slice(0, 256) ?? '',
        request.socket.remoteAddress ?? null,
      ],
    );
    await client.query('COMMIT');
    setSessionCookie(response, session.token);
    response.status(201).json(user);
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to roll back account registration', rollbackError);
    }
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'email_already_registered' });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
});

authRouter.post('/login', async (request, response) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const { email, password } = parsed.data;
  const remoteAddress = request.socket.remoteAddress ?? '::1';
  const attempts = await pool.query<{ attempts: number }>(
    `INSERT INTO auth_login_attempts
       (email, remote_address, window_started_at, attempts)
     VALUES ($1, $2::INET, NOW(), 1)
     ON CONFLICT (email, remote_address) DO UPDATE
     SET window_started_at = CASE
           WHEN auth_login_attempts.window_started_at <= NOW() - INTERVAL '15 minutes'
             THEN NOW()
           ELSE auth_login_attempts.window_started_at
         END,
         attempts = CASE
           WHEN auth_login_attempts.window_started_at <= NOW() - INTERVAL '15 minutes'
             THEN 1
           ELSE auth_login_attempts.attempts + 1
         END
     RETURNING attempts`,
    [email, remoteAddress],
  );
  if ((attempts.rows[0]?.attempts ?? 0) > 10) {
    response.status(429).json({ error: 'too_many_login_attempts' });
    return;
  }

  const { rows } = await pool.query<LoginRow>(
    `${loginUserSelect} WHERE lower(email) = $1`,
    [email],
  );
  const user = rows[0];
  const passwordHash = user?.passwordHash ?? (await dummyPasswordHash);
  const validPassword = await verifyPassword(password, passwordHash);
  if (!user || !validPassword) {
    response.status(401).json({ error: 'invalid_credentials' });
    return;
  }

  const session = newSessionMaterial();
  await pool.query(
    `DELETE FROM user_sessions WHERE user_id = $1 AND expires_at <= NOW()`,
    [user.id],
  );
  await pool.query(
    `INSERT INTO user_sessions
       (id, user_id, token_hash, expires_at, user_agent, remote_address)
     VALUES ($1, $2, $3, $4, $5, $6::inet)`,
    [
      session.id,
      user.id,
      session.tokenHash,
      session.expiresAt,
      request.get('user-agent')?.slice(0, 256) ?? '',
      request.socket.remoteAddress ?? null,
    ],
  );
  await pool.query(
    'DELETE FROM auth_login_attempts WHERE email = $1 AND remote_address = $2::INET',
    [email, remoteAddress],
  );
  setSessionCookie(response, session.token);
  const { passwordHash: _passwordHash, ...publicUser } = user;
  response.json(publicUser);
});

authRouter.post('/logout', async (request, response) => {
  const token = sessionTokenFromRequest(request);
  if (token) {
    await pool.query('DELETE FROM user_sessions WHERE token_hash = $1', [
      hashSessionToken(token),
    ]);
  }
  clearSessionCookie(response);
  response.status(204).end();
});

authRouter.get('/me', requireAuth, async (request, response) => {
  const { rows } = await pool.query<UserRow>(
    `${userSelect} WHERE id = $1`,
    [authenticatedUserId(request)],
  );
  const user = rows[0];
  if (!user) {
    response.status(401).json({ error: 'authentication_required' });
    return;
  }
  response.json(user);
});

function isPostgresError(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}
