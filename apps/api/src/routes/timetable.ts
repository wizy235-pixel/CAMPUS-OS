import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

const timetableInputSchema = z
  .object({
    courseId: z.string().uuid(),
    title: z.string().trim().min(1).max(100),
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: timeSchema,
    endTime: timeSchema,
    location: z.string().trim().max(120).default(''),
    lecturer: z.string().trim().max(120).default(''),
  })
  .refine((value) => value.endTime > value.startTime, {
    path: ['endTime'],
    message: 'End time must be after start time',
  });

const timetablePatchSchema = z
  .object({
    courseId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(100).optional(),
    dayOfWeek: z.number().int().min(1).max(7).optional(),
    startTime: timeSchema.optional(),
    endTime: timeSchema.optional(),
    location: z.string().trim().max(120).optional(),
    lecturer: z.string().trim().max(120).optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
  .refine(
    (value) =>
      !value.startTime ||
      !value.endTime ||
      value.endTime > value.startTime,
    { path: ['endTime'], message: 'End time must be after start time' },
  );

const idSchema = z.string().uuid();

type TimetableRow = {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  courseColor: string;
  title: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  location: string;
  lecturer: string;
  createdAt: Date;
  updatedAt: Date;
};

const timetableSelect = `
  SELECT
    timetable_entries.id,
    timetable_entries.course_id AS "courseId",
    courses.code AS "courseCode",
    courses.title AS "courseTitle",
    courses.color AS "courseColor",
    timetable_entries.title,
    timetable_entries.day_of_week AS "dayOfWeek",
    to_char(timetable_entries.start_time, 'HH24:MI') AS "startTime",
    to_char(timetable_entries.end_time, 'HH24:MI') AS "endTime",
    timetable_entries.location,
    timetable_entries.lecturer,
    timetable_entries.created_at AS "createdAt",
    timetable_entries.updated_at AS "updatedAt"
  FROM timetable_entries
  JOIN courses
    ON courses.id = timetable_entries.course_id
   AND courses.user_id = timetable_entries.user_id
`;

export const timetableRouter = Router();

timetableRouter.use(requireAuth);

timetableRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<TimetableRow>(
    `${timetableSelect}
     WHERE timetable_entries.user_id = $1
     ORDER BY timetable_entries.day_of_week, timetable_entries.start_time`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

timetableRouter.get('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_timetable_id' });
    return;
  }

  const { rows } = await pool.query<TimetableRow>(
    `${timetableSelect}
     WHERE timetable_entries.id = $1 AND timetable_entries.user_id = $2`,
    [parsedId.data, authenticatedUserId(request)],
  );
  const entry = rows[0];
  if (!entry) {
    response.status(404).json({ error: 'timetable_entry_not_found' });
    return;
  }
  response.json(entry);
});

timetableRouter.post('/', async (request, response) => {
  const parsed = timetableInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const userId = authenticatedUserId(request);
  const { courseId, title, dayOfWeek, startTime, endTime, location, lecturer } = parsed.data;
  try {
    const { rows } = await pool.query<TimetableRow>(
      `WITH inserted AS (
         INSERT INTO timetable_entries
           (id, user_id, course_id, title, day_of_week, start_time, end_time, location, lecturer)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *
       )
       ${timetableSelect.replace(
         'FROM timetable_entries',
         'FROM inserted AS timetable_entries',
       )}
       WHERE timetable_entries.id = $1`,
      [randomUUID(), userId, courseId, title, dayOfWeek, startTime, endTime, location, lecturer],
    );
    const entry = rows[0];
    if (!entry) {
      throw new Error('Timetable insert did not return the created entry');
    }
    response.status(201).json(entry);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

timetableRouter.patch('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  const parsedBody = timetablePatchSchema.safeParse(request.body);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_timetable_id' });
    return;
  }
  if (!parsedBody.success) {
    sendValidationError(response, parsedBody.error);
    return;
  }

  const { courseId, title, dayOfWeek, startTime, endTime, location, lecturer } = parsedBody.data;
  try {
    const { rows } = await pool.query<TimetableRow>(
      `WITH updated AS (
         UPDATE timetable_entries
         SET course_id = COALESCE($3, course_id),
             title = COALESCE($4, title),
             day_of_week = COALESCE($5, day_of_week),
             start_time = COALESCE($6, start_time),
             end_time = COALESCE($7, end_time),
             location = COALESCE($8, location),
             lecturer = COALESCE($9, lecturer),
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING *
       )
       ${timetableSelect.replace(
         'FROM timetable_entries',
         'FROM updated AS timetable_entries',
       )}
       WHERE timetable_entries.id = $1`,
      [
        parsedId.data,
        authenticatedUserId(request),
        courseId,
        title,
        dayOfWeek,
        startTime,
        endTime,
        location,
        lecturer,
      ],
    );
    const entry = rows[0];
    if (!entry) {
      response.status(404).json({ error: 'timetable_entry_not_found' });
      return;
    }
    response.json(entry);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

timetableRouter.delete('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_timetable_id' });
    return;
  }

  const result = await pool.query(
    'DELETE FROM timetable_entries WHERE id = $1 AND user_id = $2 RETURNING id',
    [parsedId.data, authenticatedUserId(request)],
  );
  if (result.rowCount === 0) {
    response.status(404).json({ error: 'timetable_entry_not_found' });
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
