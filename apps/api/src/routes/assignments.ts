import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const assignmentInputSchema = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  dueAt: z.string().datetime({ offset: true }),
});

const assignmentPatchSchema = z
  .object({
    courseId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(160).optional(),
    dueAt: z.string().datetime({ offset: true }).optional(),
    completed: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

const idSchema = z.string().uuid();

type AssignmentRow = {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  courseColor: string;
  title: string;
  dueAt: Date;
  completed: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const assignmentSelect = `
  SELECT
    assignments.id,
    assignments.course_id AS "courseId",
    courses.code AS "courseCode",
    courses.title AS "courseTitle",
    courses.color AS "courseColor",
    assignments.title,
    assignments.due_at AS "dueAt",
    assignments.completed,
    assignments.created_at AS "createdAt",
    assignments.updated_at AS "updatedAt"
  FROM assignments
  JOIN courses
    ON courses.id = assignments.course_id
   AND courses.user_id = assignments.user_id
`;

export const assignmentsRouter = Router();

assignmentsRouter.use(requireAuth);

assignmentsRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<AssignmentRow>(
    `${assignmentSelect}
     WHERE assignments.user_id = $1
     ORDER BY assignments.completed ASC, assignments.due_at ASC`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

assignmentsRouter.get('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_assignment_id' });
    return;
  }

  const { rows } = await pool.query<AssignmentRow>(
    `${assignmentSelect}
     WHERE assignments.id = $1 AND assignments.user_id = $2`,
    [parsedId.data, authenticatedUserId(request)],
  );
  const assignment = rows[0];
  if (!assignment) {
    response.status(404).json({ error: 'assignment_not_found' });
    return;
  }
  response.json(assignment);
});

assignmentsRouter.post('/', async (request, response) => {
  const parsed = assignmentInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const userId = authenticatedUserId(request);
  const { courseId, title, dueAt } = parsed.data;
  try {
    const { rows } = await pool.query<AssignmentRow>(
      `WITH inserted AS (
         INSERT INTO assignments (id, course_id, user_id, title, due_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, course_id, user_id, title, due_at, completed, created_at, updated_at
       )
       ${assignmentSelect.replace('FROM assignments', 'FROM inserted AS assignments')}
       WHERE assignments.id = $1`,
      [randomUUID(), courseId, userId, title, dueAt],
    );
    const assignment = rows[0];
    if (!assignment) {
      throw new Error('Assignment insert did not return the created assignment');
    }
    response.status(201).json(assignment);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

assignmentsRouter.patch('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  const parsedBody = assignmentPatchSchema.safeParse(request.body);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_assignment_id' });
    return;
  }
  if (!parsedBody.success) {
    sendValidationError(response, parsedBody.error);
    return;
  }

  const { courseId, title, dueAt, completed } = parsedBody.data;
  try {
    const { rows } = await pool.query<AssignmentRow>(
      `WITH updated AS (
         UPDATE assignments
         SET course_id = COALESCE($3, course_id),
             title = COALESCE($4, title),
             due_at = COALESCE($5, due_at),
             completed = COALESCE($6, completed),
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING id, course_id, user_id, title, due_at, completed, created_at, updated_at
       )
       ${assignmentSelect.replace('FROM assignments', 'FROM updated AS assignments')}
       WHERE assignments.id = $1`,
      [
        parsedId.data,
        authenticatedUserId(request),
        courseId,
        title,
        dueAt,
        completed,
      ],
    );
    const assignment = rows[0];
    if (!assignment) {
      response.status(404).json({ error: 'assignment_not_found' });
      return;
    }
    response.json(assignment);
  } catch (error) {
    if (isPostgresError(error, '23503')) {
      response.status(404).json({ error: 'course_not_found' });
      return;
    }
    throw error;
  }
});

assignmentsRouter.delete('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_assignment_id' });
    return;
  }

  const result = await pool.query(
    'DELETE FROM assignments WHERE id = $1 AND user_id = $2 RETURNING id',
    [parsedId.data, authenticatedUserId(request)],
  );
  if (result.rowCount === 0) {
    response.status(404).json({ error: 'assignment_not_found' });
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
