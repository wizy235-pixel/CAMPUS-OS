import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticatedUserId, requireAuth } from '../middleware/auth.js';
import { pool } from '../db/pool.js';
import { sendValidationError } from '../http/validation.js';

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });

const eventInputSchema = z.object({
  title: z.string().trim().min(1).max(100),
  date: calendarDateSchema,
  kind: z.enum(['exam', 'campus', 'personal']),
});

const eventPatchSchema = eventInputSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0);

const idSchema = z.string().uuid();

type CalendarEventRow = {
  id: string;
  title: string;
  date: string;
  kind: 'exam' | 'campus' | 'personal';
  createdAt: Date;
  updatedAt: Date;
};

const eventSelect = `
  SELECT id, title, to_char(event_date, 'YYYY-MM-DD') AS date,
    kind, created_at AS "createdAt", updated_at AS "updatedAt"
  FROM calendar_events
`;

export const calendarRouter = Router();

calendarRouter.use(requireAuth);

calendarRouter.get('/', async (request, response) => {
  const { rows } = await pool.query<CalendarEventRow>(
    `${eventSelect}
     WHERE user_id = $1
     ORDER BY event_date ASC, title ASC`,
    [authenticatedUserId(request)],
  );
  response.json(rows);
});

calendarRouter.get('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_calendar_event_id' });
    return;
  }

  const { rows } = await pool.query<CalendarEventRow>(
    `${eventSelect} WHERE id = $1 AND user_id = $2`,
    [parsedId.data, authenticatedUserId(request)],
  );
  const event = rows[0];
  if (!event) {
    response.status(404).json({ error: 'calendar_event_not_found' });
    return;
  }
  response.json(event);
});

calendarRouter.post('/', async (request, response) => {
  const parsed = eventInputSchema.safeParse(request.body);
  if (!parsed.success) {
    sendValidationError(response, parsed.error);
    return;
  }

  const { title, date, kind } = parsed.data;
  const { rows } = await pool.query<CalendarEventRow>(
    `INSERT INTO calendar_events (id, user_id, title, event_date, kind)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, title, to_char(event_date, 'YYYY-MM-DD') AS date,
       kind, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [randomUUID(), authenticatedUserId(request), title, date, kind],
  );
  const event = rows[0];
  if (!event) {
    throw new Error('Calendar event insert did not return the created event');
  }
  response.status(201).json(event);
});

calendarRouter.patch('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  const parsedBody = eventPatchSchema.safeParse(request.body);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_calendar_event_id' });
    return;
  }
  if (!parsedBody.success) {
    sendValidationError(response, parsedBody.error);
    return;
  }

  const { title, date, kind } = parsedBody.data;
  const { rows } = await pool.query<CalendarEventRow>(
    `UPDATE calendar_events
     SET title = COALESCE($3, title),
         event_date = COALESCE($4, event_date),
         kind = COALESCE($5, kind),
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, title, to_char(event_date, 'YYYY-MM-DD') AS date,
       kind, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [parsedId.data, authenticatedUserId(request), title, date, kind],
  );
  const event = rows[0];
  if (!event) {
    response.status(404).json({ error: 'calendar_event_not_found' });
    return;
  }
  response.json(event);
});

calendarRouter.delete('/:id', async (request, response) => {
  const parsedId = idSchema.safeParse(request.params.id);
  if (!parsedId.success) {
    response.status(400).json({ error: 'invalid_calendar_event_id' });
    return;
  }

  const result = await pool.query(
    'DELETE FROM calendar_events WHERE id = $1 AND user_id = $2 RETURNING id',
    [parsedId.data, authenticatedUserId(request)],
  );
  if (result.rowCount === 0) {
    response.status(404).json({ error: 'calendar_event_not_found' });
    return;
  }
  response.json({ deleted: true });
});
