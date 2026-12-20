import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const noteInputSchema = z.object({
  courseId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(90),
  subject: z.string().trim().max(40).default(''),
  body: z.string().trim().min(1).max(10_000),
});

const notePatchSchema = noteInputSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0);

const idSchema = z.string().uuid();

type NoteRow = {
  id: string;
  courseId: string | null;
  title: string;
  subject: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
};

const noteSelect = `
  SELECT id, course_id AS "courseId", title, subject, body,
    created_at AS "createdAt", updated_at AS "updatedAt"
  FROM study_notes
`;

export const notesRouter = Router();

notesRouter.use(requireAuth);

notesRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<NoteRow>(
    `${noteSelect}
     WHERE user_id = $1
     ORDER BY updated_at DESC, title ASC`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

notesRouter.get('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_note_id' });
    return;
  }

  const { rows } = await pool.query<NoteRow>(
    `${noteSelect} WHERE id = $1 AND user_id = $2`,
    [parsedId.data, authenticatedUserId(request)],
  );
  const note = rows[0];
  if (!note) {
    response.status(404).json({ error: 'note_not_found' });
    return;
  }
  response.json(note);
});

notesRouter.post('/', async (request, response) => {
  const parsed = noteInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const { courseId, title, subject, body } = parsed.data;
  try {
    const { rows } = await pool.query<NoteRow>(
      `INSERT INTO study_notes (id, user_id, course_id, title, subject, body)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, course_id AS "courseId", title, subject, body,
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        randomUUID(),
        authenticatedUserId(request),
        courseId ?? null,
        title,
        subject,
        body,
      ],
    );
    const note = rows[0];
    if (!note) {
      throw new Error('Study note insert did not return the created note');
    }
    response.status(201).json(note);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

notesRouter.patch('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  const parsedBody = notePatchSchema.safeParse(request.body);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_note_id' });
    return;
  }
  if (!parsedBody.success) {
    sendValidationError(response, parsedBody.error);
    return;
  }

  const { courseId, title, subject, body } = parsedBody.data;
  try {
    const { rows } = await pool.query<NoteRow>(
      `UPDATE study_notes
       SET course_id = CASE WHEN $3 THEN $4::UUID ELSE course_id END,
           title = COALESCE($5, title),
           subject = COALESCE($6, subject),
           body = COALESCE($7, body),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, course_id AS "courseId", title, subject, body,
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        parsedId.data,
        authenticatedUserId(request),
        courseId !== undefined,
        courseId ?? null,
        title,
        subject,
        body,
      ],
    );
    const note = rows[0];
    if (!note) {
      response.status(404).json({ error: 'note_not_found' });
      return;
    }
    response.json(note);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

notesRouter.delete('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_note_id' });
    return;
  }

  const result = await pool.query(
    'DELETE FROM study_notes WHERE id = $1 AND user_id = $2 RETURNING id',
    [parsedId.data, authenticatedUserId(request)],
  );
  if (result.rowCount === 0) {
    response.status(404).json({ error: 'note_not_found' });
    return;
  }
  response.json({ deleted: true });
});

function isPostgresError(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}
