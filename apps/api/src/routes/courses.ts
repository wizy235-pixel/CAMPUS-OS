import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const courseInputSchema = z.object({
  code: z.string().trim().min(1).max(24).transform((value) => value.toUpperCase()),
  title: z.string().trim().min(1).max(120),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#4a8fff'),
  creditUnits: z.number().finite().min(0.01).max(30).nullable().optional(),
  lecturer: z.string().trim().max(120).default(''),
});

const coursePatchSchema = courseInputSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0);

const idSchema = z.string().uuid();

type CourseRow = {
  id: string;
  code: string;
  title: string;
  color: string;
  creditUnits: string | null;
  lecturer: string;
  createdAt: Date;
  updatedAt: Date;
};

const courseSelect = `
  SELECT id, code, title, color, credit_units AS "creditUnits", lecturer,
    created_at AS "createdAt", updated_at AS "updatedAt"
  FROM courses
`;

export const coursesRouter = Router();

coursesRouter.use(requireAuth);

coursesRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<CourseRow>(
    `${courseSelect}
     WHERE user_id = $1
     ORDER BY code ASC`,
    [authenticatedUserId(request)],
  );
  response.json(rows.map(formatCourse));
});

coursesRouter.get('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_course_id' });
    return;
  }

  const { rows } = await pool.query<CourseRow>(
    `${courseSelect} WHERE id = $1 AND user_id = $2`,
    [parsedId.data, authenticatedUserId(request)],
  );
  const course = rows[0];
  if (!course) {
    response.status(404).json({ error: 'course_not_found' });
    return;
  }
  response.json(formatCourse(course));
});

coursesRouter.post('/', async (request, response) => {
  const parsed = courseInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const userId = authenticatedUserId(request);
  const { code, title, color, creditUnits, lecturer } = parsed.data;
  try {
    const { rows } = await pool.query<CourseRow>(
      `INSERT INTO courses (id, user_id, code, title, color, credit_units, lecturer)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, code, title, color, credit_units AS "creditUnits", lecturer,
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [randomUUID(), userId, code, title, color, creditUnits ?? null, lecturer],
    );
    const course = rows[0];
    if (!course) {
      throw new Error('Course insert did not return the created course');
    }
    response.status(201).json(formatCourse(course));
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'course_code_already_exists' });
      return;
    }
    throw error;
  }
});

coursesRouter.patch('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  const parsedBody = coursePatchSchema.safeParse(request.body);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_course_id' });
    return;
  }
  if (!parsedBody.success) {
    sendValidationError(response, parsedBody.error);
    return;
  }

  try {
    const { rows } = await pool.query<CourseRow>(
      `UPDATE courses
       SET code = COALESCE($3, code),
           title = COALESCE($4, title),
         color = COALESCE($5, color),
         credit_units = CASE WHEN $6::boolean THEN $7::numeric ELSE credit_units END,
         lecturer = COALESCE($8, lecturer),
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, code, title, color, credit_units AS "creditUnits", lecturer,
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        parsedId.data,
        authenticatedUserId(request),
        parsedBody.data.code,
        parsedBody.data.title,
        parsedBody.data.color,
        parsedBody.data.creditUnits !== undefined,
        parsedBody.data.creditUnits ?? null,
        parsedBody.data.lecturer,
      ],
    );
    const course = rows[0];
    if (!course) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    response.json(formatCourse(course));
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'course_code_already_exists' });
      return;
    }
    throw error;
  }
});

coursesRouter.delete('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_course_id' });
    return;
  }

  const result = await pool.query(
    'DELETE FROM courses WHERE id = $1 AND user_id = $2 RETURNING id',
    [parsedId.data, authenticatedUserId(request)],
  );
  if (result.rowCount === 0) {
    response.status(404).json({ error: 'course_not_found' });
    return;
  }

  response.json({ deleted: true });
});

function formatCourse(course: CourseRow) {
  return {
    ...course,
    creditUnits: course.creditUnits === null ? null : Number(course.creditUnits),
  };
}

function isPostgresError(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}
