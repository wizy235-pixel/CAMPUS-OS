import express from 'express';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { authRouter } from './routes/auth.js';
import { assignmentsRouter } from './routes/assignments.js';
import { coursesRouter } from './routes/courses.js';
import { healthRouter } from './routes/health.js';
import { calendarRouter } from './routes/calendar.js';
import { profileRouter } from './routes/profile.js';
import { notesRouter } from './routes/notes.js';
import { timetableRouter } from './routes/timetable.js';
import { academicRouter } from './routes/academic.js';
import { locationsRouter, publicProfileRouter } from './routes/locations.js';
import { settingsRouter } from './routes/settings.js';
import { config } from './config/env.js';

export const app = express();

if (config.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use((request, response, next) => {
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method)) {
    next();
    return;
  }

  const origin = request.get('origin');
  const fetchSite = request.get('sec-fetch-site');
  if (fetchSite === 'cross-site') {
    response.status(403).json({ error: 'cross_site_request_rejected' });
    return;
  }

  if (origin) {
    try {
      const expectedOrigin = config.APP_ORIGIN
        ? new URL(config.APP_ORIGIN).origin
        : `${request.protocol}://${request.get('host')}`;
      if (new URL(origin).origin !== expectedOrigin) {
        response.status(403).json({ error: 'cross_site_request_rejected' });
        return;
      }
    } catch {
      response.status(403).json({ error: 'cross_site_request_rejected' });
      return;
    }
  }

  next();
});
app.use('/api', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/assignments', assignmentsRouter);
app.use('/api/timetable', timetableRouter);
app.use('/api/notes', notesRouter);
app.use('/api/calendar/events', calendarRouter);
app.use('/api/profile', profileRouter);
app.use('/api/academic', academicRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/locations', locationsRouter);
app.use('/api/public', publicProfileRouter);

if (config.NODE_ENV === 'production') {
  const webBuildDirectory = fileURLToPath(new URL('../../web/dist/', import.meta.url));
  app.use(express.static(webBuildDirectory, {
    index: false,
    maxAge: '1h',
    setHeaders(response, filePath) {
      if (filePath.includes('/assets/')) {
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
}

app.use((request, response) => {
  if (
    config.NODE_ENV === 'production' &&
    request.method === 'GET' &&
    request.path !== '/api' &&
    !request.path.startsWith('/api/') &&
    request.accepts('html')
  ) {
    response.setHeader('Cache-Control', 'no-cache');
    response.sendFile(fileURLToPath(new URL('../../web/dist/index.html', import.meta.url)));
    return;
  }
  response.status(404).json({ error: 'not_found' });
});

app.use(
  (error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    if (
      error instanceof SyntaxError &&
      'status' in error &&
      error.status === 400
    ) {
      response.status(400).json({ error: 'invalid_json' });
      return;
    }

    if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.too.large') {
      response.status(413).json({ error: 'request_body_too_large' });
      return;
    }

    console.error('Unhandled API error', error);
    response.status(500).json({ error: 'internal_server_error' });
  },
);
