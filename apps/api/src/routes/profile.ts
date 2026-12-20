import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { raw, Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';
import { config } from '../config/env.js';

const profilePatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
    studentId: z.string().trim().max(40).optional(),
    university: z.string().trim().max(120).optional(),
    program: z.string().trim().max(120).optional(),
    year: z.string().trim().max(32).optional(),
    bio: z.string().trim().max(500).optional(),
    faculty: z.string().trim().max(120).optional(),
    department: z.string().trim().max(120).optional(),
    academicLevel: z.string().trim().max(40).optional(),
    campus: z.string().trim().max(160).optional(),
    campusLatitude: z.number().finite().min(-90).max(90).nullable().optional(),
    campusLongitude: z.number().finite().min(-180).max(180).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0)
  .refine(
    (value) =>
      (value.campusLatitude === undefined && value.campusLongitude === undefined) ||
      (value.campusLatitude !== undefined && value.campusLongitude !== undefined),
    { path: ['campusLatitude'], message: 'Campus coordinates must be updated together' },
  );

type ProfileRow = {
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

const profileSelect = `
  SELECT id, name, email, student_id AS "studentId", university,
    program, study_year AS year, bio, faculty, department,
    academic_level AS "academicLevel", campus,
    campus_latitude AS "campusLatitude", campus_longitude AS "campusLongitude",
    created_at AS "createdAt", updated_at AS "updatedAt"
  FROM users
`;

const allowedMediaTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const imageMediaTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const uploadLimit = 10 * 1024 * 1024;
const storageDirectory = resolve(
  fileURLToPath(new URL('../../../..', import.meta.url)),
  config.PRIVATE_STORAGE_DIR,
);

export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<ProfileRow>(
    `${profileSelect} WHERE id = $1`,
    [authenticatedUserId(request)],
  );
  const profile = rows[0];
  if (!profile) {
    response.status(404).json({ error: 'profile_not_found' });
    return;
  }
  response.json(profile);
});

profileRouter.patch('/', async (request, response) => {
  const parsed = profilePatchSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const {
    name, email, studentId, university, program, year, bio, faculty, department,
    academicLevel, campus, campusLatitude, campusLongitude,
  } = parsed.data;
  try {
    const { rows } = await pool.query<ProfileRow>(
      `UPDATE users
       SET name = COALESCE($2, name),
           email = COALESCE($3, email),
           student_id = COALESCE($4, student_id),
           university = COALESCE($5, university),
           program = COALESCE($6, program),
           study_year = COALESCE($7, study_year),
           bio = COALESCE($8, bio),
           faculty = COALESCE($9, faculty),
           department = COALESCE($10, department),
           academic_level = COALESCE($11, academic_level),
           campus = COALESCE($12, campus),
           campus_latitude = CASE WHEN $13::boolean THEN $14::double precision ELSE campus_latitude END,
           campus_longitude = CASE WHEN $15::boolean THEN $16::double precision ELSE campus_longitude END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, email, student_id AS "studentId", university,
         program, study_year AS year, bio, faculty, department,
         academic_level AS "academicLevel", campus,
         campus_latitude AS "campusLatitude", campus_longitude AS "campusLongitude",
         created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        authenticatedUserId(request),
        name,
        email,
        studentId,
        university,
        program,
        year,
        bio,
        faculty,
        department,
        academicLevel,
        campus,
        campusLatitude !== undefined,
        campusLatitude,
        campusLongitude !== undefined,
        campusLongitude,
      ],
    );
    const profile = rows[0];
    if (!profile) {
      response.status(404).json({ error: 'profile_not_found' });
      return;
    }
    response.json(profile);
  } catch (error) {
    if (isPostgresError(error, '23505')) {
      response.status(409).json({ error: 'email_already_registered' });
      return;
    }
    throw error;
  }
});

profileRouter.get('/documents', async (request, response) => {
  const { rows } = await pool.query(
    `SELECT id, kind, file_name AS "fileName", media_type AS "mediaType",
       size_bytes AS "sizeBytes", uploaded_at AS "uploadedAt",
       verified_at AS "verifiedAt"
     FROM private_documents WHERE user_id = $1 ORDER BY kind`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

profileRouter.put(
  '/documents/:kind',
  (request, response, next) => {
    const mediaType = request.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!mediaType || !allowedMediaTypes.includes(mediaType)) {
      response.status(415).json({ error: 'unsupported_document_type' });
      return;
    }
    expressRawBody(request, response, next);
  },
  async (request, response) => {
    const kind = z.enum(['student_id', 'profile_picture']).safeParse(request.params.kind);
    if (!kind.success) {
      response.status(400).json({ error: 'invalid_document_kind' });
      return;
    }
    const mediaType = request.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!mediaType || !allowedMediaTypes.includes(mediaType)) {
      response.status(415).json({ error: 'unsupported_document_type' });
      return;
    }
    if (kind.data === 'profile_picture' && !imageMediaTypes.has(mediaType)) {
      response.status(415).json({ error: 'profile_picture_must_be_an_image' });
      return;
    }
    const body = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0 || body.length > uploadLimit) {
      response.status(400).json({ error: 'invalid_document_body' });
      return;
    }
    if (!matchesFileSignature(body, mediaType)) {
      response.status(415).json({ error: 'document_content_type_mismatch' });
      return;
    }
    const fileName = safeFileName(request.get('x-file-name'));
    if (!fileName) {
      response.status(400).json({ error: 'invalid_document_file_name' });
      return;
    }

    const userId = authenticatedUserId(request);
    const storageKey = randomUUID();
    const storagePath = resolve(storageDirectory, storageKey);
    await mkdir(storageDirectory, { recursive: true, mode: 0o700 });
    await writeFile(storagePath, body, { flag: 'wx', mode: 0o600 });
    const client = await pool.connect();
    let previousStorageKey: string | undefined;
    let savedDocument: {
      id: string;
      kind: string;
      fileName: string;
      mediaType: string;
      sizeBytes: number;
      uploadedAt: Date;
      verifiedAt: Date | null;
    } | undefined;
    try {
      await client.query('BEGIN');
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [userId, kind.data],
      );
      const previous = await client.query<{ storageKey: string }>(
        `SELECT storage_key AS "storageKey" FROM private_documents
         WHERE user_id = $1 AND kind = $2 FOR UPDATE`,
        [userId, kind.data],
      );
      previousStorageKey = previous.rows[0]?.storageKey;
      const { rows } = await client.query(
        `INSERT INTO private_documents
           (id, user_id, kind, storage_key, file_name, media_type, size_bytes, sha256, verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL)
         ON CONFLICT (user_id, kind)
         DO UPDATE SET storage_key = EXCLUDED.storage_key,
           file_name = EXCLUDED.file_name, media_type = EXCLUDED.media_type,
           size_bytes = EXCLUDED.size_bytes, sha256 = EXCLUDED.sha256,
           uploaded_at = NOW(), verified_at = NULL
         RETURNING id, kind, file_name AS "fileName", media_type AS "mediaType",
           size_bytes AS "sizeBytes", uploaded_at AS "uploadedAt",
           verified_at AS "verifiedAt"`,
        [randomUUID(), userId, kind.data, storageKey, fileName, mediaType, body.length,
          createHash('sha256').update(body).digest('hex')],
      );
      savedDocument = rows[0];
      if (!savedDocument) {
        throw new Error('Private document insert did not return the saved document');
      }
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (cleanupError) {
        console.error('Could not roll back a private document database write', cleanupError);
      }
      try {
        await unlink(storagePath);
      } catch (cleanupError) {
        console.error('Could not remove a private document after a failed database write', cleanupError);
      }
      throw error;
    } finally {
      client.release();
    }
    if (previousStorageKey) {
      try {
        await unlink(resolve(storageDirectory, previousStorageKey));
      } catch (cleanupError) {
        if (!isNodeError(cleanupError, 'ENOENT')) {
          console.error('Could not remove a replaced private document from disk', cleanupError);
        }
      }
    }
    if (!savedDocument) {
      throw new Error('Private document was not saved');
    }
    response.status(201).json(savedDocument);
  },
);

profileRouter.get('/documents/:kind', async (request, response) => {
  const kind = z.enum(['student_id', 'profile_picture']).safeParse(request.params.kind);
  if (!kind.success) {
    response.status(400).json({ error: 'invalid_document_kind' });
    return;
  }
  const { rows } = await pool.query<{
    storageKey: string;
    fileName: string;
    mediaType: string;
  }>(
    `SELECT storage_key AS "storageKey", file_name AS "fileName",
       media_type AS "mediaType"
     FROM private_documents WHERE user_id = $1 AND kind = $2`,
    [authenticatedUserId(request), kind.data],
  );
  const document = rows[0];
  if (!document) {
    response.status(404).json({ error: 'document_not_found' });
    return;
  }
  const body = await readFile(resolve(storageDirectory, document.storageKey));
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('Content-Type', document.mediaType);
  response.setHeader('Content-Length', body.length);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader(
    'Content-Disposition',
    kind.data === 'profile_picture'
      ? `inline; filename*=UTF-8''${encodeURIComponent(document.fileName)}`
      : `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
  );
  response.send(body);
});

profileRouter.delete('/documents/:kind', async (request, response) => {
  const kind = z.enum(['student_id', 'profile_picture']).safeParse(request.params.kind);
  if (!kind.success) {
    response.status(400).json({ error: 'invalid_document_kind' });
    return;
  }
  const { rows } = await pool.query<{ storageKey: string }>(
    `DELETE FROM private_documents WHERE user_id = $1 AND kind = $2
     RETURNING storage_key AS "storageKey"`,
    [authenticatedUserId(request), kind.data],
  );
  const document = rows[0];
  if (!document) {
    response.status(404).json({ error: 'document_not_found' });
    return;
  }
  try {
    await unlink(resolve(storageDirectory, document.storageKey));
  } catch (error) {
    if (!isNodeError(error, 'ENOENT')) {
      console.error('Could not remove a deleted private document from disk', error);
      response.status(500).json({ error: 'document_storage_cleanup_failed' });
      return;
    }
  }
  response.json({ deleted: true });
});

function expressRawBody(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  raw({ type: allowedMediaTypes, limit: uploadLimit })(request, response, next);
}

function matchesFileSignature(body: Buffer, mediaType: string): boolean {
  if (mediaType === 'image/png') {
    return body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (mediaType === 'image/jpeg') {
    return body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  }
  if (mediaType === 'image/webp') {
    return body.length >= 12 && body.toString('ascii', 0, 4) === 'RIFF'
      && body.toString('ascii', 8, 12) === 'WEBP';
  }
  return mediaType === 'application/pdf' && body.subarray(0, 5).toString('ascii') === '%PDF-';
}

function safeFileName(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(header);
  } catch {
    return null;
  }
  const safe = decoded.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').trim().slice(0, 255);
  return safe.length > 0 ? safe : null;
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function isPostgresError(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
}
