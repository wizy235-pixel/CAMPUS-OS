import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import {
  authenticatedSessionId,
  authenticatedUserId,
  clearSessionCookie,
  requireAuth,
} from '../middleware/auth.js';
import { hashPassword, verifyPassword } from '../security/authCrypto.js';
import { sendValidationError } from '../http/validation.js';

const preferencesSchema = z.object({
  assignmentNotifications: z.boolean().optional(),
  timetableNotifications: z.boolean().optional(),
  accountNotifications: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  shareProfile: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
});

const feedbackSchema = z.object({
  kind: z.enum(['feedback', 'issue', 'help']),
  message: z.string().trim().min(10).max(4000),
});

type PreferenceRow = {
  assignmentNotifications: boolean;
  timetableNotifications: boolean;
  accountNotifications: boolean;
  reducedMotion: boolean;
  shareProfile: boolean;
  updatedAt: Date;
};

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/preferences', async (request, response) => {
  const userId = authenticatedUserId(request);
  await pool.query(
    'INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
    [userId],
  );
  const { rows } = await pool.query<PreferenceRow>(
    `SELECT assignment_notifications AS "assignmentNotifications",
       timetable_notifications AS "timetableNotifications",
       account_notifications AS "accountNotifications",
       reduced_motion AS "reducedMotion", share_profile AS "shareProfile",
       updated_at AS "updatedAt"
     FROM user_preferences WHERE user_id = $1`,
    [userId],
  );
  response.json(rows[0]);
});

settingsRouter.patch('/preferences', async (request, response) => {
  const parsed = preferencesSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const value = parsed.data;
  const userId = authenticatedUserId(request);
  await pool.query(
    'INSERT INTO user_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
    [userId],
  );
  const { rows } = await pool.query<PreferenceRow>(
    `UPDATE user_preferences
     SET assignment_notifications = COALESCE($2, assignment_notifications),
         timetable_notifications = COALESCE($3, timetable_notifications),
         account_notifications = COALESCE($4, account_notifications),
         reduced_motion = COALESCE($5, reduced_motion),
         share_profile = COALESCE($6, share_profile),
         updated_at = NOW()
     WHERE user_id = $1
     RETURNING assignment_notifications AS "assignmentNotifications",
       timetable_notifications AS "timetableNotifications",
       account_notifications AS "accountNotifications",
       reduced_motion AS "reducedMotion", share_profile AS "shareProfile",
       updated_at AS "updatedAt"`,
    [userId, value.assignmentNotifications, value.timetableNotifications,
      value.accountNotifications, value.reducedMotion, value.shareProfile],
  );
  response.json(rows[0]);
});

settingsRouter.get('/sessions', async (request, response) => {
  const { rows } = await pool.query(
    `SELECT id, user_agent AS "userAgent", host(remote_address) AS "remoteAddress",
       created_at AS "createdAt", expires_at AS "expiresAt"
     FROM user_sessions
     WHERE user_id = $1 AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [authenticatedUserId(request)],
  );
  response.json(rows.map((session) => ({
    ...session,
    current: session.id === authenticatedSessionId(request),
  })));
});

settingsRouter.delete('/sessions/:id', async (request, response) => {
  const id = z.string().uuid().safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ error: 'invalid_session_id' });
    return;
  }
  const result = await pool.query(
    'DELETE FROM user_sessions WHERE id = $1 AND user_id = $2 RETURNING id',
    [id.data, authenticatedUserId(request)],
  );
  if (!result.rowCount) {
    response.status(404).json({ error: 'session_not_found' });
    return;
  }
  const isCurrentSession = id.data === authenticatedSessionId(request);
  if (isCurrentSession) {
    clearSessionCookie(response);
  }
  response.json({ deleted: true, currentSession: isCurrentSession });
});

settingsRouter.put('/password', async (request, response) => {
  const parsed = passwordSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const userId = authenticatedUserId(request);
  const { rows } = await pool.query<{ passwordHash: string }>(
    'SELECT password_hash AS "passwordHash" FROM users WHERE id = $1',
    [userId],
  );
  const user = rows[0];
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    response.status(401).json({ error: 'current_password_incorrect' });
    return;
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    response.status(400).json({ error: 'new_password_must_be_different' });
    return;
  }
  await pool.query(
    'UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1',
    [userId, await hashPassword(parsed.data.newPassword)],
  );
  await pool.query(
    'DELETE FROM user_sessions WHERE user_id = $1 AND id <> $2',
    [userId, authenticatedSessionId(request)],
  );
  response.json({ passwordChanged: true, otherSessionsRevoked: true });
});

settingsRouter.get('/feedback', async (request, response) => {
  const { rows } = await pool.query(
    `SELECT id, kind, message, created_at AS "createdAt"
     FROM user_feedback WHERE user_id = $1 ORDER BY created_at DESC`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

settingsRouter.post('/feedback', async (request, response) => {
  const parsed = feedbackSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const { rows } = await pool.query(
    `INSERT INTO user_feedback (id, user_id, kind, message)
     VALUES ($1, $2, $3, $4)
     RETURNING id, kind, message, created_at AS "createdAt"`,
    [randomUUID(), authenticatedUserId(request), parsed.data.kind, parsed.data.message],
  );
  response.status(201).json(rows[0]);
});
