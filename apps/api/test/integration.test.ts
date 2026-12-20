import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Server } from 'node:http';

type JsonValue = Record<string, unknown> | Array<unknown>;
type ApiResult<T extends JsonValue> = { response: Response; data: T | null };
type User = { id: string; email: string; name: string };
type Course = {
  id: string;
  code: string;
  title: string;
  color: string;
  creditUnits: number | null;
  lecturer: string;
};
type AcademicRecord = { id: string; courseId?: string | null; title: string };

const databaseUrl = process.env.DATABASE_URL;
assert.ok(databaseUrl, 'Set DATABASE_URL to a dedicated local campusos_integration_test database');
const target = new URL(databaseUrl);
assert.ok(
  ['localhost', '127.0.0.1', '::1'].includes(target.hostname),
  'Integration tests only run against a local PostgreSQL database',
);
assert.equal(
  decodeURIComponent(target.pathname.slice(1)),
  'campusos_integration_test',
  'Integration tests require a database named campusos_integration_test',
);

let pool: typeof import('../src/db/pool.js').pool;
let server: Server;
let baseUrl: string;

before(async () => {
  process.env.APP_ORIGIN = 'http://127.0.0.1:5173';
  const db = await import('../src/db/pool.js');
  pool = db.pool;

  await pool.query('DROP SCHEMA IF EXISTS public CASCADE');
  await pool.query('CREATE SCHEMA public');
  const migration001 = await readFile(
    fileURLToPath(new URL('../../../database/migrations/001_academic_planner.sql', import.meta.url)),
    'utf8',
  );
  await pool.query(migration001);

  const legacyCourseId = randomUUID();
  await pool.query(
    `INSERT INTO courses (id, code, title) VALUES ($1, 'LEGACY101', 'Legacy Course')`,
    [legacyCourseId],
  );
  await pool.query(
    `INSERT INTO assignments (id, course_id, title, due_at)
     VALUES ($1, $2, 'Legacy Assignment', '2030-01-01T12:00:00Z')`,
    [randomUUID(), legacyCourseId],
  );

  const migration002 = await readFile(
    fileURLToPath(new URL('../../../database/migrations/002_accounts_and_planner_resources.sql', import.meta.url)),
    'utf8',
  );
  await pool.query(migration002);

  const migration003 = await readFile(
    fileURLToPath(new URL('../../../database/migrations/003_student_academic_tools.sql', import.meta.url)),
    'utf8',
  );
  await pool.query(migration003);

  const migration004 = await readFile(
    fileURLToPath(new URL('../../../database/migrations/004_timetable_lecturers.sql', import.meta.url)),
    'utf8',
  );
  await pool.query(migration004);

  const application = await import('../src/app.js');
  server = createServer(application.app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Could not determine the integration API port'));
        return;
      }
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (pool) {
    await pool.query('DROP SCHEMA IF EXISTS public CASCADE');
    await pool.end();
  }
});

test('migrations, authentication, CRUD, and account ownership work end to end', async () => {
  const version = await pool.query<{ server_version_num: string }>(
    'SHOW server_version_num',
  );
  assert.ok(Number(version.rows[0]?.server_version_num) >= 150000, 'PostgreSQL 15+ is required');

  const legacy = await pool.query<{
    course_owner: string | null;
    assignment_owner: string | null;
  }>(
    `SELECT courses.user_id AS course_owner, assignments.user_id AS assignment_owner
     FROM courses JOIN assignments ON assignments.course_id = courses.id
     WHERE courses.code = 'LEGACY101'`,
  );
  assert.deepEqual(legacy.rows[0], { course_owner: null, assignment_owner: null });

  const unauthenticated = await request<JsonValue>('GET', '/api/courses', undefined, undefined, 401);
  assert.deepEqual(unauthenticated.data, { error: 'authentication_required' });
  const sameOriginValidation = await request<JsonValue>(
    'POST',
    '/api/auth/register',
    undefined,
    {},
    400,
    { Origin: 'http://127.0.0.1:5173', 'Sec-Fetch-Site': 'same-origin' },
  );
  assert.equal(sameOriginValidation.response.status, 400);
  const crossSiteRequest = await request<JsonValue>(
    'POST',
    '/api/auth/register',
    undefined,
    {},
    403,
    { Origin: 'https://attacker.example', 'Sec-Fetch-Site': 'cross-site' },
  );
  assert.deepEqual(crossSiteRequest.data, { error: 'cross_site_request_rejected' });
  await request<JsonValue>(
    'POST',
    '/api/auth/register',
    undefined,
    { name: 'A', email: 'invalid@example.test', password: 'short' },
    400,
  );

  const alice = await register('Alice Student', 'alice@example.test');
  const aliceCookie = alice.cookie;
  assert.equal(alice.user.name, 'Alice Student');
  const aliceSessionToken = aliceCookie.split('=')[1];
  assert.ok(aliceSessionToken);
  const storedSession = await pool.query<{ token_hash: string }>(
    'SELECT token_hash FROM user_sessions WHERE user_id = $1',
    [alice.user.id],
  );
  assert.notEqual(storedSession.rows[0]?.token_hash, aliceSessionToken);
  assert.equal(storedSession.rows[0]?.token_hash.length, 64);

  const duplicate = await request<JsonValue>(
    'POST',
    '/api/auth/register',
    undefined,
    { name: 'Another Student', email: 'ALICE@example.test', password: 'a-safe-password-123' },
    409,
  );
  assert.deepEqual(duplicate.data, { error: 'email_already_registered' });

  const bob = await register('Bob Student', 'bob@example.test');
  const bobCookie = bob.cookie;

  const aliceCourseResult = await request<Course>(
    'POST',
    '/api/courses',
    aliceCookie,
    { code: 'cs101', title: 'Computer Science', color: '#4a8fff' },
    201,
  );
  const aliceCourse = aliceCourseResult.data!;
  assert.equal(aliceCourse.code, 'CS101');
  assert.equal((await request<Course>('GET', `/api/courses/${aliceCourse.id}`, aliceCookie, undefined, 200)).data?.id, aliceCourse.id);
  const updatedCourse = await request<Course>(
    'PATCH',
    `/api/courses/${aliceCourse.id}`,
    aliceCookie,
    { title: 'Computer Science I' },
    200,
  );
  assert.equal(updatedCourse.data?.title, 'Computer Science I');
  assert.deepEqual((await request<Course[]>('GET', '/api/courses', bobCookie, undefined, 200)).data, []);
  await request<JsonValue>('GET', `/api/courses/${aliceCourse.id}`, bobCookie, undefined, 404);
  await request<JsonValue>('PATCH', `/api/courses/${aliceCourse.id}`, bobCookie, { title: 'Stolen' }, 404);
  await request<JsonValue>('DELETE', `/api/courses/${aliceCourse.id}`, bobCookie, undefined, 404);
  await request<JsonValue>('POST', '/api/courses', aliceCookie, { code: 'CS101', title: 'Duplicate' }, 409);

  const bobCourse = await request<Course>(
    'POST',
    '/api/courses',
    bobCookie,
    { code: 'cs101', title: 'Bob Computer Science' },
    201,
  );
  assert.equal(bobCourse.data?.code, 'CS101');

  const assignment = await request<AcademicRecord & { completed: boolean }>(
    'POST',
    '/api/assignments',
    aliceCookie,
    { courseId: aliceCourse.id, title: 'Essay', dueAt: '2030-02-01T12:00:00.000Z' },
    201,
  );
  await request<JsonValue>(
    'POST',
    '/api/assignments',
    bobCookie,
    { courseId: aliceCourse.id, title: 'Cross-account assignment', dueAt: '2030-02-01T12:00:00.000Z' },
    404,
  );
  assert.equal((await request<Array<unknown>>('GET', '/api/assignments', bobCookie, undefined, 200)).data?.length, 0);
  assert.equal((await request<AcademicRecord>('GET', `/api/assignments/${assignment.data!.id}`, aliceCookie, undefined, 200)).data?.id, assignment.data!.id);
  const updatedAssignment = await request<AcademicRecord & { completed: boolean }>(
    'PATCH',
    `/api/assignments/${assignment.data!.id}`,
    aliceCookie,
    { completed: true },
    200,
  );
  assert.equal(updatedAssignment.data?.completed, true);
  await request<JsonValue>('GET', `/api/assignments/${assignment.data!.id}`, bobCookie, undefined, 404);
  await request<JsonValue>(
    'PATCH',
    `/api/assignments/${assignment.data!.id}`,
    bobCookie,
    { title: 'Cross-account update' },
    404,
  );
  await request<JsonValue>('DELETE', `/api/assignments/${assignment.data!.id}`, bobCookie, undefined, 404);
  const cascadeAssignment = await request<AcademicRecord>(
    'POST',
    '/api/assignments',
    aliceCookie,
    { courseId: aliceCourse.id, title: 'Cascade assignment', dueAt: '2030-02-02T12:00:00.000Z' },
    201,
  );
  await request<JsonValue>('DELETE', `/api/assignments/${assignment.data!.id}`, aliceCookie, undefined, 200);

  const timetable = await request<AcademicRecord & { startTime: string; endTime: string }>(
    'POST',
    '/api/timetable',
    aliceCookie,
    {
      courseId: aliceCourse.id,
      title: 'Lecture',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:30',
      location: 'Room 12',
    },
    201,
  );
  assert.equal(timetable.data?.startTime, '09:00');
  assert.equal((await request<AcademicRecord>('GET', `/api/timetable/${timetable.data!.id}`, aliceCookie, undefined, 200)).data?.id, timetable.data!.id);
  await request<JsonValue>(
    'POST',
    '/api/timetable',
    aliceCookie,
    { courseId: aliceCourse.id, title: 'Invalid', dayOfWeek: 1, startTime: '11:00', endTime: '10:00' },
    400,
  );
  await request<JsonValue>('GET', `/api/timetable/${timetable.data!.id}`, bobCookie, undefined, 404);
  await request<JsonValue>(
    'PATCH',
    `/api/timetable/${timetable.data!.id}`,
    bobCookie,
    { location: 'Cross-account update' },
    404,
  );
  await request<JsonValue>('DELETE', `/api/timetable/${timetable.data!.id}`, bobCookie, undefined, 404);
  const updatedTimetable = await request<AcademicRecord>(
    'PATCH',
    `/api/timetable/${timetable.data!.id}`,
    aliceCookie,
    { location: 'Room 14' },
    200,
  );
  assert.equal(updatedTimetable.data?.title, 'Lecture');
  const cascadeTimetable = await request<AcademicRecord>(
    'POST',
    '/api/timetable',
    aliceCookie,
    {
      courseId: aliceCourse.id,
      title: 'Cascade timetable',
      dayOfWeek: 2,
      startTime: '11:00',
      endTime: '12:00',
    },
    201,
  );
  await request<JsonValue>('DELETE', `/api/timetable/${timetable.data!.id}`, aliceCookie, undefined, 200);

  const note = await request<AcademicRecord & { courseId: string | null; body: string }>(
    'POST',
    '/api/notes',
    aliceCookie,
    { courseId: aliceCourse.id, title: 'Lecture notes', body: 'Important material' },
    201,
  );
  assert.equal((await request<AcademicRecord>('GET', `/api/notes/${note.data!.id}`, aliceCookie, undefined, 200)).data?.id, note.data!.id);
  await request<JsonValue>(
    'POST',
    '/api/notes',
    bobCookie,
    { courseId: aliceCourse.id, title: 'Cross-account note', body: 'Should fail' },
    404,
  );
  await request<JsonValue>('GET', `/api/notes/${note.data!.id}`, bobCookie, undefined, 404);
  await request<JsonValue>(
    'PATCH',
    `/api/notes/${note.data!.id}`,
    bobCookie,
    { title: 'Cross-account update' },
    404,
  );
  await request<JsonValue>('DELETE', `/api/notes/${note.data!.id}`, bobCookie, undefined, 404);
  const clearedNote = await request<AcademicRecord & { courseId: string | null }>(
    'PATCH',
    `/api/notes/${note.data!.id}`,
    aliceCookie,
    { courseId: null },
    200,
  );
  assert.equal(clearedNote.data?.courseId, null);
  const retainedNote = await request<AcademicRecord & { courseId: string | null }>(
    'PATCH',
    `/api/notes/${note.data!.id}`,
    aliceCookie,
    { courseId: aliceCourse.id },
    200,
  );
  assert.equal(retainedNote.data?.courseId, aliceCourse.id);
  const cascadeNote = await request<AcademicRecord>(
    'POST',
    '/api/notes',
    aliceCookie,
    { courseId: aliceCourse.id, title: 'Cascade note', body: 'Retain the note without its course' },
    201,
  );

  const calendarEvent = await request<AcademicRecord & { date: string; kind: string }>(
    'POST',
    '/api/calendar/events',
    aliceCookie,
    { title: 'Midterm', date: '2030-03-15', kind: 'exam' },
    201,
  );
  assert.equal(calendarEvent.data?.date, '2030-03-15');
  assert.equal((await request<JsonValue>('GET', `/api/calendar/events/${calendarEvent.data!.id}`, aliceCookie, undefined, 200)).response.status, 200);
  assert.equal((await request<Array<unknown>>('GET', '/api/calendar/events', aliceCookie, undefined, 200)).data?.length, 1);
  await request<JsonValue>(
    'POST',
    '/api/calendar/events',
    aliceCookie,
    { title: 'Impossible date', date: '2030-02-30', kind: 'exam' },
    400,
  );
  await request<JsonValue>('GET', `/api/calendar/events/${calendarEvent.data!.id}`, bobCookie, undefined, 404);
  await request<JsonValue>(
    'PATCH',
    `/api/calendar/events/${calendarEvent.data!.id}`,
    bobCookie,
    { title: 'Cross-account update' },
    404,
  );
  await request<JsonValue>('DELETE', `/api/calendar/events/${calendarEvent.data!.id}`, bobCookie, undefined, 404);
  const updatedEvent = await request<AcademicRecord>(
    'PATCH',
    `/api/calendar/events/${calendarEvent.data!.id}`,
    aliceCookie,
    { title: 'Updated Midterm' },
    200,
  );
  assert.equal(updatedEvent.data?.title, 'Updated Midterm');
  await request<JsonValue>('DELETE', `/api/calendar/events/${calendarEvent.data!.id}`, aliceCookie, undefined, 200);

  const profile = await request<User>(
    'GET',
    '/api/profile',
    aliceCookie,
    undefined,
    200,
  );
  assert.equal(profile.data?.email, 'alice@example.test');
  await request<User>(
    'PATCH',
    '/api/profile',
    aliceCookie,
    {
      university: 'Campus University',
      bio: 'A private profile',
      faculty: 'Science',
      department: 'Biology',
      academicLevel: 'Undergraduate',
      campus: 'North Campus',
      campusLatitude: 45.5,
      campusLongitude: -73.6,
    },
    200,
  );
  const bobProfile = await request<{ email: string; university: string }>(
    'GET',
    '/api/profile',
    bobCookie,
    undefined,
    200,
  );
  assert.equal(bobProfile.data?.email, 'bob@example.test');
  assert.equal(bobProfile.data?.university, '');
  const campusSearchValidation = await request<JsonValue>(
    'GET',
    '/api/locations/search?q=ab',
    aliceCookie,
    undefined,
    400,
  );
  assert.deepEqual(campusSearchValidation.data, { error: 'invalid_location_search' });

  const updatedCourseDetails = await request<Course>(
    'PATCH',
    `/api/courses/${aliceCourse.id}`,
    aliceCookie,
    { creditUnits: 3, lecturer: 'Dr. Example' },
    200,
  );
  assert.equal(updatedCourseDetails.data?.creditUnits, 3);
  assert.equal(updatedCourseDetails.data?.lecturer, 'Dr. Example');

  const preferences = await request<{
    assignmentNotifications: boolean;
    reducedMotion: boolean;
    shareProfile: boolean;
  }>('GET', '/api/settings/preferences', aliceCookie, undefined, 200);
  assert.equal(preferences.data?.assignmentNotifications, true);
  await request<JsonValue>(
    'GET',
    `/api/public/students/${alice.user.id}`,
    undefined,
    undefined,
    404,
  );
  await request<JsonValue>(
    'PATCH',
    '/api/settings/preferences',
    aliceCookie,
    { reducedMotion: true, shareProfile: true },
    200,
  );
  const publicProfile = await request<{ email?: string; studentId?: string; university: string }>(
    'GET',
    `/api/public/students/${alice.user.id}`,
    undefined,
    undefined,
    200,
  );
  assert.equal(publicProfile.data?.university, 'Campus University');
  assert.equal(publicProfile.data?.email, undefined);
  assert.equal(publicProfile.data?.studentId, undefined);

  const bobPreferences = await request<{ shareProfile: boolean }>(
    'GET',
    '/api/settings/preferences',
    bobCookie,
    undefined,
    200,
  );
  assert.equal(bobPreferences.data?.shareProfile, false);
  assert.deepEqual(
    (await request<Array<unknown>>('GET', '/api/settings/feedback', bobCookie, undefined, 200)).data,
    [],
  );
  const feedback = await request<{ id: string; kind: string }>(
    'POST',
    '/api/settings/feedback',
    aliceCookie,
    { kind: 'issue', message: 'The planner needs a keyboard shortcut.' },
    201,
  );
  assert.equal(feedback.data?.kind, 'issue');
  assert.equal((await request<Array<unknown>>('GET', '/api/settings/feedback', aliceCookie, undefined, 200)).data?.length, 1);
  assert.deepEqual((await request<Array<unknown>>('GET', '/api/settings/feedback', bobCookie, undefined, 200)).data, []);

  const term = await request<{ id: string; name: string }>(
    'POST',
    '/api/academic/terms',
    aliceCookie,
    { name: 'Fall 2030', startsOn: '2030-08-25', endsOn: '2030-12-20' },
    201,
  );
  const gradeScale = await request<Array<{ label: string; points: number }>>(
    'PUT',
    '/api/academic/grade-scale',
    aliceCookie,
    { entries: [{ label: 'A', points: 4 }, { label: 'B', points: 3 }, { label: 'F', points: 0 }] },
    200,
  );
  assert.equal(gradeScale.data?.length, 3);
  const recordA = await request<{
    id: string; gradeLabel: string; creditUnits: number; gradePoints: number;
  }>(
    'POST',
    '/api/academic/records',
    aliceCookie,
    {
      termId: term.data!.id,
      courseCode: 'STAT101',
      courseTitle: 'Statistics',
      creditUnits: 3,
      gradeLabel: 'A',
    },
    201,
  );
  const recordB = await request<{ id: string }>(
    'POST',
    '/api/academic/records',
    aliceCookie,
    {
      termId: term.data!.id,
      courseCode: 'HIST101',
      courseTitle: 'History',
      creditUnits: 1,
      gradeLabel: 'B',
    },
    201,
  );
  const weightedSummary = await request<{
    cgpa: number;
    totalCredits: number;
    terms: Array<{ termId: string; gpa: number }>;
  }>('GET', '/api/academic/summary', aliceCookie, undefined, 200);
  assert.equal(weightedSummary.data?.cgpa, 3.75);
  assert.equal(weightedSummary.data?.totalCredits, 4);
  assert.equal(weightedSummary.data?.terms[0]?.gpa, 3.75);
  await request<JsonValue>(
    'POST',
    '/api/academic/records',
    bobCookie,
    {
      termId: term.data!.id,
      courseCode: 'HACK101',
      courseTitle: 'Unauthorized',
      creditUnits: 3,
      gradeLabel: 'A',
    },
    400,
  );
  await request<JsonValue>(
    'PATCH',
    `/api/academic/terms/${term.data!.id}`,
    bobCookie,
    { name: 'Stolen term' },
    404,
  );
  await request<JsonValue>(
    'PATCH',
    `/api/academic/records/${recordA.data!.id}`,
    bobCookie,
    { courseTitle: 'Stolen result' },
    404,
  );
  await request<JsonValue>('DELETE', `/api/academic/records/${recordA.data!.id}`, bobCookie, undefined, 404);
  await request<JsonValue>(
    'PUT',
    '/api/academic/grade-scale',
    aliceCookie,
    { entries: [{ label: 'B', points: 3 }] },
    409,
  );
  await request<JsonValue>(
    'PATCH',
    `/api/academic/records/${recordB.data!.id}`,
    aliceCookie,
    { gradeLabel: 'F' },
    200,
  );
  await request<JsonValue>('DELETE', `/api/academic/records/${recordA.data!.id}`, aliceCookie, undefined, 200);
  await request<JsonValue>('DELETE', `/api/academic/records/${recordB.data!.id}`, aliceCookie, undefined, 200);
  await request<JsonValue>('DELETE', `/api/academic/terms/${term.data!.id}`, aliceCookie, undefined, 200);

  const privateDocumentBody = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=',
    'base64',
  );
  const invalidDocumentResponse = await rawRequest(
    'PUT',
    '/api/profile/documents/student_id',
    aliceCookie,
    Buffer.from('not an image'),
    'image/png',
    'student-id.png',
  );
  assert.equal(invalidDocumentResponse.status, 415);
  const documentResponse = await rawRequest(
    'PUT',
    '/api/profile/documents/student_id',
    aliceCookie,
    privateDocumentBody,
    'image/png',
    'student-id.png',
  );
  assert.equal(documentResponse.status, 201);
  const document = await documentResponse.json() as { kind: string; verifiedAt: null };
  assert.equal(document.kind, 'student_id');
  assert.equal(document.verifiedAt, null);
  assert.equal((await rawRequest('GET', '/api/profile/documents/student_id', bobCookie)).status, 404);
  const privateDownload = await rawRequest('GET', '/api/profile/documents/student_id', aliceCookie);
  assert.equal(privateDownload.status, 200);
  assert.equal(privateDownload.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await privateDownload.arrayBuffer()), privateDocumentBody);
  await request<JsonValue>('DELETE', '/api/profile/documents/student_id', aliceCookie, undefined, 200);
  assert.deepEqual((await request<Array<unknown>>('GET', '/api/profile/documents', aliceCookie, undefined, 200)).data, []);

  const aliceAssignments = await request<Array<{ id: string }>>('GET', '/api/assignments', aliceCookie, undefined, 200);
  assert.ok(aliceAssignments.data?.some((item) => item.id === cascadeAssignment.data!.id));
  const aliceTimetable = await request<Array<{ id: string }>>('GET', '/api/timetable', aliceCookie, undefined, 200);
  assert.ok(aliceTimetable.data?.some((item) => item.id === cascadeTimetable.data!.id));
  await request<JsonValue>('DELETE', `/api/courses/${aliceCourse.id}`, aliceCookie, undefined, 200);
  assert.equal((await request<Array<unknown>>('GET', '/api/assignments', aliceCookie, undefined, 200)).data?.length, 0);
  assert.equal((await request<Array<unknown>>('GET', '/api/timetable', aliceCookie, undefined, 200)).data?.length, 0);
  const detachedNotes = await request<Array<{ id: string; courseId: string | null }>>(
    'GET',
    '/api/notes',
    aliceCookie,
    undefined,
    200,
  );
  assert.equal(detachedNotes.data?.find((item) => item.id === note.data!.id)?.courseId, null);

  await request<JsonValue>('DELETE', `/api/notes/${note.data!.id}`, aliceCookie, undefined, 200);
  await request<JsonValue>('DELETE', `/api/courses/${bobCourse.data!.id}`, bobCookie, undefined, 200);
  const retainedCascadeNote = await request<Array<{ id: string; courseId: string | null }>>(
    'GET',
    '/api/notes',
    aliceCookie,
    undefined,
    200,
  );
  assert.equal(retainedCascadeNote.data?.find((item) => item.id === cascadeNote.data!.id)?.courseId, null);

  const invalidLogin = await request<JsonValue>(
    'POST',
    '/api/auth/login',
    undefined,
    { email: 'alice@example.test', password: 'wrong-password' },
    401,
  );
  assert.deepEqual(invalidLogin.data, { error: 'invalid_credentials' });
  await request<JsonValue>(
    'POST',
    '/api/auth/logout',
    aliceCookie,
    undefined,
    204,
  );
  await request<JsonValue>('GET', '/api/auth/me', aliceCookie, undefined, 401);
  const login = await request<User>(
    'POST',
    '/api/auth/login',
    undefined,
    { email: 'ALICE@example.test', password: 'a-safe-password-123' },
    200,
  );
  assert.equal(login.data?.id, alice.user.id);
  const loginCookie = getCookie(login.response);
  assert.equal((await request<User>('GET', '/api/auth/me', loginCookie, undefined, 200)).data?.id, alice.user.id);
  const otherLogin = await request<User>(
    'POST',
    '/api/auth/login',
    undefined,
    { email: 'alice@example.test', password: 'a-safe-password-123' },
    200,
  );
  const otherLoginCookie = getCookie(otherLogin.response);
  const sessions = await request<Array<{ current: boolean; userAgent: string }>>(
    'GET',
    '/api/settings/sessions',
    loginCookie,
    undefined,
    200,
  );
  assert.equal(sessions.data?.length, 2);
  assert.equal(sessions.data?.filter((session) => session.current).length, 1);
  await request<JsonValue>(
    'PUT',
    '/api/settings/password',
    loginCookie,
    { currentPassword: 'wrong-password', newPassword: 'a-new-safe-password-456' },
    401,
  );
  await request<JsonValue>(
    'PUT',
    '/api/settings/password',
    loginCookie,
    { currentPassword: 'a-safe-password-123', newPassword: 'a-new-safe-password-456' },
    200,
  );
  await request<JsonValue>('GET', '/api/auth/me', otherLoginCookie, undefined, 401);
  await request<JsonValue>(
    'POST',
    '/api/auth/login',
    undefined,
    { email: 'alice@example.test', password: 'a-safe-password-123' },
    401,
  );
  const changedPasswordLogin = await request<User>(
    'POST',
    '/api/auth/login',
    undefined,
    { email: 'alice@example.test', password: 'a-new-safe-password-456' },
    200,
  );
  assert.equal(changedPasswordLogin.data?.id, alice.user.id);
});

async function register(name: string, email: string): Promise<{ user: User; cookie: string }> {
  const result = await request<User>(
    'POST',
    '/api/auth/register',
    undefined,
    { name, email, password: 'a-safe-password-123' },
    201,
  );
  assert.equal(Object.hasOwn(result.data!, 'passwordHash'), false);
  return { user: result.data!, cookie: getCookie(result.response) };
}

async function request<T extends JsonValue>(
  method: string,
  path: string,
  cookie: string | undefined,
  body: JsonValue | undefined,
  expectedStatus: number,
  additionalHeaders: Record<string, string> = {},
): Promise<ApiResult<T>> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...additionalHeaders,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = response.status === 204 ? '' : await response.text();
  const data = text ? JSON.parse(text) as T : null;
  assert.equal(response.status, expectedStatus, `${method} ${path}: ${text}`);
  return { response, data };
}

async function rawRequest(
  method: string,
  path: string,
  cookie: string | undefined,
  body?: Buffer,
  contentType?: string,
  fileName?: string,
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(contentType ? { 'Content-Type': contentType } : {}),
      ...(fileName ? { 'X-File-Name': encodeURIComponent(fileName) } : {}),
    },
    ...(body ? { body } : {}),
  });
}

function getCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie?.startsWith('campusos_session=')) {
    throw new Error('Authentication response did not set a session cookie');
  }
  assert.match(setCookie, /HttpOnly/i);
  return setCookie.split(';', 1)[0]!;
}
