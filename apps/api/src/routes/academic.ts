import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { sendValidationError } from '../http/validation.js';

const idSchema = z.string().uuid();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
const gradeLabelSchema = z.string().trim().min(1).max(16)
  .regex(/^[A-Za-z0-9][A-Za-z0-9+.-]*$/)
  .transform((value) => value.toUpperCase());

const termFieldsSchema = z.object({
  name: z.string().trim().min(1).max(100),
  startsOn: dateSchema.nullable().optional(),
  endsOn: dateSchema.nullable().optional(),
});

const termInputSchema = termFieldsSchema.refine(
  (value) => !value.startsOn || !value.endsOn || value.endsOn >= value.startsOn,
  { path: ['endsOn'], message: 'End date must be on or after the start date' },
);
const termPatchSchema = termFieldsSchema.partial()
  .refine((value) => Object.keys(value).length > 0)
  .refine(
    (value) => !value.startsOn || !value.endsOn || value.endsOn >= value.startsOn,
    { path: ['endsOn'], message: 'End date must be on or after the start date' },
  );

const gradeScaleSchema = z.object({
  entries: z.array(z.object({
    label: gradeLabelSchema,
    points: z.number().finite().nonnegative().max(9999.999),
  })).max(40),
}).refine(({ entries }) => new Set(entries.map(({ label }) => label)).size === entries.length, {
  path: ['entries'],
  message: 'Grade labels must be unique',
});

const academicRecordInputSchema = z.object({
  termId: z.string().uuid(),
  courseCode: z.string().trim().min(1).max(24).transform((value) => value.toUpperCase()),
  courseTitle: z.string().trim().min(1).max(120),
  creditUnits: z.number().finite().min(0.01).max(30),
  gradeLabel: gradeLabelSchema,
});
const academicRecordPatchSchema = academicRecordInputSchema.partial()
  .refine((value) => Object.keys(value).length > 0);

type TermRow = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type GradeRow = { id: string; label: string; points: string; createdAt: Date };
type RecordRow = {
  id: string;
  termId: string;
  courseCode: string;
  courseTitle: string;
  creditUnits: string;
  gradeLabel: string;
  gradePoints: string;
  createdAt: Date;
  updatedAt: Date;
};

const termSelect = `
  SELECT id, name, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
    to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
    created_at AS "createdAt", updated_at AS "updatedAt"
  FROM academic_terms
`;
const recordSelect = `
  SELECT records.id, records.term_id AS "termId",
    records.course_code AS "courseCode", records.course_title AS "courseTitle",
    records.credit_units AS "creditUnits", records.grade_label AS "gradeLabel",
    grades.grade_points AS "gradePoints",
    records.created_at AS "createdAt", records.updated_at AS "updatedAt"
  FROM academic_records AS records
  JOIN grade_scale_entries AS grades
    ON grades.user_id = records.user_id
   AND grades.grade_label = records.grade_label
`;

export const academicRouter = Router();
academicRouter.use(requireAuth);

academicRouter.get('/terms', async (request, response) => {
  const { rows } = await pool.query<TermRow>(
    `${termSelect} WHERE user_id = $1 ORDER BY starts_on DESC NULLS LAST, created_at DESC`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

academicRouter.post('/terms', async (request, response) => {
  const parsed = termInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  try {
    const { rows } = await pool.query<TermRow>(
      `INSERT INTO academic_terms (id, user_id, name, starts_on, ends_on)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
         to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [randomUUID(), authenticatedUserId(request), parsed.data.name,
        parsed.data.startsOn ?? null, parsed.data.endsOn ?? null],
    );
    response.status(201).json(rows[0]);
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'academic_term_already_exists' });
      return;
    }
    throw error;
  }
});

academicRouter.patch('/terms/:id', async (request, response) => {
  const id = idSchema.safeParse(request.params.id);
  const parsed = termPatchSchema.safeParse(request.body);
  if (!id.success) {
    response.status(400).json({ error: 'invalid_academic_term_id' });
    return;
  }
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const { name, startsOn, endsOn } = parsed.data;
  if (startsOn && endsOn && endsOn < startsOn) {
    response.status(400).json({ error: 'invalid_academic_term_dates' });
    return;
  }
  try {
    const { rows } = await pool.query<TermRow>(
      `UPDATE academic_terms
       SET name = COALESCE($3, name),
           starts_on = CASE WHEN $4::boolean THEN $5::date ELSE starts_on END,
           ends_on = CASE WHEN $6::boolean THEN $7::date ELSE ends_on END,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id, name, to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
         to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [id.data, authenticatedUserId(request), name, startsOn !== undefined,
        startsOn ?? null, endsOn !== undefined, endsOn ?? null],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'academic_term_not_found' });
      return;
    }
    response.json(rows[0]);
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'academic_term_already_exists' });
      return;
    }
    if (isPostgresError(error, '23514')) {
      response.status(400).json({ error: 'invalid_academic_term_dates' });
      return;
    }
    throw error;
  }
});

academicRouter.delete('/terms/:id', async (request, response) => {
  const id = idSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ error: 'invalid_academic_term_id' });
    return;
  }
  const result = await pool.query(
    'DELETE FROM academic_terms WHERE id = $1 AND user_id = $2 RETURNING id',
    [id.data, authenticatedUserId(request)],
  );
  if (!result.rowCount) {
    response.status(404).json({ error: 'academic_term_not_found' });
    return;
  }
  response.json({ deleted: true });
});

academicRouter.get('/grade-scale', async (request, response) => {
  const { rows } = await pool.query<GradeRow>(
    `SELECT id, grade_label AS label, grade_points AS points, created_at AS "createdAt"
     FROM grade_scale_entries WHERE user_id = $1 ORDER BY grade_label`,
    [authenticatedUserId(request)],
  );
  response.json(rows.map(({ points, ...entry }) => ({ ...entry, points: Number(points) })));
});

academicRouter.put('/grade-scale', async (request, response) => {
  const parsed = gradeScaleSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const userId = authenticatedUserId(request);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'DELETE FROM grade_scale_entries WHERE user_id = $1 AND NOT (grade_label = ANY($2::varchar[]))',
      [userId, parsed.data.entries.map(({ label }) => label)],
    );
    for (const entry of parsed.data.entries) {
      await client.query(
        `INSERT INTO grade_scale_entries (id, user_id, grade_label, grade_points)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, grade_label)
         DO UPDATE SET grade_points = EXCLUDED.grade_points`,
        [randomUUID(), userId, entry.label, entry.points],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to roll back the grade-scale update', rollbackError);
    }
    if (isPostgresError(error, '23503')) {
      response.status(409).json({ error: 'grade_labels_in_use' });
      return;
    }
    throw error;
  } finally {
    client.release();
  }
  const { rows } = await pool.query<GradeRow>(
    `SELECT id, grade_label AS label, grade_points AS points, created_at AS "createdAt"
     FROM grade_scale_entries WHERE user_id = $1 ORDER BY grade_label`,
    [userId],
  );
  response.json(rows.map(({ points, ...entry }) => ({ ...entry, points: Number(points) })));
});

academicRouter.get('/records', async (request, response) => {
  const { rows } = await pool.query<RecordRow>(
    `${recordSelect} WHERE records.user_id = $1
     ORDER BY records.created_at DESC, records.course_code`,
    [authenticatedUserId(request)],
  );
  response.json(rows.map(formatRecord));
});

academicRouter.post('/records', async (request, response) => {
  const parsed = academicRecordInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const value = parsed.data;
  try {
    const { rows } = await pool.query<RecordRow>(
      `WITH inserted AS (
         INSERT INTO academic_records
           (id, user_id, term_id, course_code, course_title, credit_units, grade_label)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *
       )
       ${recordSelect.replace('FROM academic_records AS records', 'FROM inserted AS records')}
       WHERE records.id = $1`,
      [randomUUID(), authenticatedUserId(request), value.termId, value.courseCode,
        value.courseTitle, value.creditUnits, value.gradeLabel],
    );
    response.status(201).json(formatRecord(rows[0]!));
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'academic_record_course_already_exists' });
      return;
    }
    if (isPostgresError(error, '23503')) {
      response.status(400).json({ error: 'academic_term_or_grade_not_found' });
      return;
    }
    throw error;
  }
});

academicRouter.patch('/records/:id', async (request, response) => {
  const id = idSchema.safeParse(request.params.id);
  const parsed = academicRecordPatchSchema.safeParse(request.body);
  if (!id.success) {
    response.status(400).json({ error: 'invalid_academic_record_id' });
    return;
  }
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }
  const value = parsed.data;
  try {
    const { rows } = await pool.query<RecordRow>(
      `WITH updated AS (
         UPDATE academic_records
         SET term_id = COALESCE($3, term_id),
             course_code = COALESCE($4, course_code),
             course_title = COALESCE($5, course_title),
             credit_units = COALESCE($6, credit_units),
             grade_label = COALESCE($7, grade_label),
             updated_at = NOW()
         WHERE id = $1 AND user_id = $2
         RETURNING *
       )
       ${recordSelect.replace('FROM academic_records AS records', 'FROM updated AS records')}
       WHERE records.id = $1`,
      [id.data, authenticatedUserId(request), value.termId, value.courseCode,
        value.courseTitle, value.creditUnits, value.gradeLabel],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'academic_record_not_found' });
      return;
    }
    response.json(formatRecord(rows[0]));
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'academic_record_course_already_exists' });
      return;
    }
    if (isPostgresError(error, '23503')) {
      response.status(400).json({ error: 'academic_term_or_grade_not_found' });
      return;
    }
    throw error;
  }
});

academicRouter.delete('/records/:id', async (request, response) => {
  const id = idSchema.safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ error: 'invalid_academic_record_id' });
    return;
  }
  const result = await pool.query(
    'DELETE FROM academic_records WHERE id = $1 AND user_id = $2 RETURNING id',
    [id.data, authenticatedUserId(request)],
  );
  if (!result.rowCount) {
    response.status(404).json({ error: 'academic_record_not_found' });
    return;
  }
  response.json({ deleted: true });
});

academicRouter.get('/summary', async (request, response) => {
  const userId = authenticatedUserId(request);
  const [overall, byTerm] = await Promise.all([
    pool.query<{ gpa: string | null; credits: string }>(
      `SELECT SUM(records.credit_units * grades.grade_points)
                / NULLIF(SUM(records.credit_units), 0) AS gpa,
              COALESCE(SUM(records.credit_units), 0) AS credits
       FROM academic_records AS records
       JOIN grade_scale_entries AS grades
         ON grades.user_id = records.user_id AND grades.grade_label = records.grade_label
       WHERE records.user_id = $1`,
      [userId],
    ),
    pool.query<{ termId: string; termName: string; gpa: string | null; credits: string }>(
      `SELECT terms.id AS "termId", terms.name AS "termName",
              SUM(records.credit_units * grades.grade_points)
                / NULLIF(SUM(records.credit_units), 0) AS gpa,
              COALESCE(SUM(records.credit_units), 0) AS credits
       FROM academic_terms AS terms
       LEFT JOIN academic_records AS records
         ON records.term_id = terms.id AND records.user_id = terms.user_id
       LEFT JOIN grade_scale_entries AS grades
         ON grades.user_id = records.user_id AND grades.grade_label = records.grade_label
       WHERE terms.user_id = $1
       GROUP BY terms.id, terms.name, terms.starts_on
       ORDER BY terms.starts_on DESC NULLS LAST, terms.name`,
      [userId],
    ),
  ]);
  response.json({
    cgpa: overall.rows[0]?.gpa === null ? null : Number(overall.rows[0]?.gpa),
    totalCredits: Number(overall.rows[0]?.credits ?? 0),
    terms: byTerm.rows.map(({ gpa, credits, ...term }) => ({
      ...term,
      gpa: gpa === null ? null : Number(gpa),
      credits: Number(credits),
    })),
  });
});

function formatRecord(row: RecordRow) {
  return {
    ...row,
    creditUnits: Number(row.creditUnits),
    gradePoints: Number(row.gradePoints),
  };
}

function isPostgresError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
