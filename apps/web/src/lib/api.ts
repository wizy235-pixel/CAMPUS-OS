export type Course = {
  id: string;
  code: string;
  title: string;
  color: string;
  creditUnits: number | null;
  lecturer: string;
  createdAt: string;
  updatedAt: string;
};

export type Assignment = {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  courseColor: string;
  title: string;
  dueAt: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TimetableEntry = {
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
  createdAt: string;
  updatedAt: string;
};

export type StudyNote = {
  id: string;
  courseId: string | null;
  title: string;
  subject: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  kind: 'exam' | 'campus' | 'personal';
  createdAt: string;
  updatedAt: string;
};

export type StudentProfile = {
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
  createdAt: string;
  updatedAt: string;
};

export type NewCourse = Pick<Course, 'code' | 'title'> & {
  color?: string;
  creditUnits?: number | null;
  lecturer?: string;
};
export type CoursePatch = Partial<NewCourse>;
export type NewAssignment = Pick<Assignment, 'courseId' | 'title' | 'dueAt'>;
export type AssignmentPatch = Partial<NewAssignment> & { completed?: boolean };
export type NewTimetableEntry = Pick<
  TimetableEntry,
  'courseId' | 'title' | 'dayOfWeek' | 'startTime' | 'endTime' | 'location'
> & { lecturer?: string };
export type TimetableEntryPatch = Partial<NewTimetableEntry>;
export type NewStudyNote = Pick<StudyNote, 'title' | 'subject' | 'body'> & {
  courseId?: string | null;
};
export type StudyNotePatch = Partial<NewStudyNote>;
export type NewCalendarEvent = Pick<CalendarEvent, 'title' | 'date' | 'kind'>;
export type CalendarEventPatch = Partial<NewCalendarEvent>;
export type ProfilePatch = Partial<
  Pick<
    StudentProfile,
    | 'name'
    | 'email'
    | 'studentId'
    | 'university'
    | 'program'
    | 'year'
    | 'bio'
    | 'faculty'
    | 'department'
    | 'academicLevel'
    | 'campus'
    | 'campusLatitude'
    | 'campusLongitude'
  >
>;
export type Credentials = { email: string; password: string };
export type Registration = Credentials & { name: string };

export type UserPreferences = {
  assignmentNotifications: boolean;
  timetableNotifications: boolean;
  accountNotifications: boolean;
  reducedMotion: boolean;
  shareProfile: boolean;
  updatedAt: string;
};

export type AcademicTerm = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  createdAt: string;
  updatedAt: string;
};

export type GradeScaleEntry = {
  id: string;
  label: string;
  points: number;
  createdAt: string;
};

export type AcademicRecord = {
  id: string;
  termId: string;
  courseCode: string;
  courseTitle: string;
  creditUnits: number;
  gradeLabel: string;
  gradePoints: number;
  createdAt: string;
  updatedAt: string;
};

export type AcademicSummary = {
  cgpa: number | null;
  totalCredits: number;
  terms: Array<{
    termId: string;
    termName: string;
    gpa: number | null;
    credits: number;
  }>;
};

export type PrivateDocument = {
  id: string;
  kind: 'student_id' | 'profile_picture';
  fileName: string;
  mediaType: string;
  sizeBytes: number;
  uploadedAt: string;
  verifiedAt: string | null;
};

export type StudentSession = {
  id: string;
  userAgent: string;
  remoteAddress: string | null;
  createdAt: string;
  expiresAt: string;
  current: boolean;
};

export type FeedbackEntry = {
  id: string;
  kind: 'feedback' | 'issue' | 'help';
  message: string;
  createdAt: string;
};

export type LocationResult = {
  displayName: string;
  latitude: number;
  longitude: number;
  type: string;
};

export type PublicStudentProfile = Pick<
  StudentProfile,
  'id' | 'name' | 'university' | 'program' | 'year' | 'faculty' | 'department' | 'academicLevel' | 'campus' | 'bio'
>;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  return readJson<T>(response);
}

async function readJson<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The server returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof payload.error === 'string'
        ? payload.error.replaceAll('_', ' ')
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

function jsonBody(value: unknown): Pick<RequestInit, 'body'> {
  return { body: JSON.stringify(value) };
}

function remove<T>(url: string) {
  return request<T>(url, { method: 'DELETE' });
}

function update<T>(url: string, value: unknown) {
  return request<T>(url, { method: 'PATCH', ...jsonBody(value) });
}

export const campusApi = {
  register: (registration: Registration) =>
    request<StudentProfile>('/api/auth/register', {
      method: 'POST',
      ...jsonBody(registration),
    }),
  login: (credentials: Credentials) =>
    request<StudentProfile>('/api/auth/login', {
      method: 'POST',
      ...jsonBody(credentials),
    }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  getProfile: () => request<StudentProfile>('/api/auth/me'),
  updateProfile: (profile: ProfilePatch) => update<StudentProfile>('/api/profile', profile),
  getPreferences: () => request<UserPreferences>('/api/settings/preferences'),
  updatePreferences: (preferences: Partial<UserPreferences>) =>
    update<UserPreferences>('/api/settings/preferences', preferences),
  updatePassword: (currentPassword: string, newPassword: string) =>
    request<{ passwordChanged: boolean; otherSessionsRevoked: boolean }>('/api/settings/password', {
      method: 'PUT',
      ...jsonBody({ currentPassword, newPassword }),
    }),
  getSessions: () => request<StudentSession[]>('/api/settings/sessions'),
  revokeSession: (id: string) => remove<{ deleted: boolean; currentSession: boolean }>(`/api/settings/sessions/${id}`),
  getFeedback: () => request<FeedbackEntry[]>('/api/settings/feedback'),
  submitFeedback: (kind: FeedbackEntry['kind'], message: string) =>
    request<FeedbackEntry>('/api/settings/feedback', { method: 'POST', ...jsonBody({ kind, message }) }),
  getDocuments: () => request<PrivateDocument[]>('/api/profile/documents'),
  uploadDocument: async (kind: PrivateDocument['kind'], file: File) => {
    const response = await fetch(`/api/profile/documents/${kind}`, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
        'X-File-Name': encodeURIComponent(file.name),
      },
      body: file,
      credentials: 'same-origin',
    });
    return readJson<PrivateDocument>(response);
  },
  deleteDocument: (kind: PrivateDocument['kind']) =>
    remove<{ deleted: boolean }>(`/api/profile/documents/${kind}`),
  documentUrl: (kind: PrivateDocument['kind'], uploadedAt: string) =>
    `/api/profile/documents/${kind}?v=${encodeURIComponent(uploadedAt)}`,
  getCourses: () => request<Course[]>('/api/courses'),
  createCourse: (course: NewCourse) =>
    request<Course>('/api/courses', { method: 'POST', ...jsonBody(course) }),
  updateCourse: (id: string, course: CoursePatch) =>
    update<Course>(`/api/courses/${id}`, course),
  deleteCourse: (id: string) => remove<{ deleted: boolean }>(`/api/courses/${id}`),
  getAssignments: () => request<Assignment[]>('/api/assignments'),
  createAssignment: (assignment: NewAssignment) =>
    request<Assignment>('/api/assignments', {
      method: 'POST',
      ...jsonBody(assignment),
    }),
  updateAssignment: (id: string, assignment: AssignmentPatch) =>
    update<Assignment>(`/api/assignments/${id}`, assignment),
  deleteAssignment: (id: string) =>
    remove<{ deleted: boolean }>(`/api/assignments/${id}`),
  getTimetable: () => request<TimetableEntry[]>('/api/timetable'),
  createTimetableEntry: (entry: NewTimetableEntry) =>
    request<TimetableEntry>('/api/timetable', {
      method: 'POST',
      ...jsonBody(entry),
    }),
  updateTimetableEntry: (id: string, entry: TimetableEntryPatch) =>
    update<TimetableEntry>(`/api/timetable/${id}`, entry),
  deleteTimetableEntry: (id: string) =>
    remove<{ deleted: boolean }>(`/api/timetable/${id}`),
  getNotes: () => request<StudyNote[]>('/api/notes'),
  createNote: (note: NewStudyNote) =>
    request<StudyNote>('/api/notes', { method: 'POST', ...jsonBody(note) }),
  updateNote: (id: string, note: StudyNotePatch) =>
    update<StudyNote>(`/api/notes/${id}`, note),
  deleteNote: (id: string) => remove<{ deleted: boolean }>(`/api/notes/${id}`),
  getCalendarEvents: () => request<CalendarEvent[]>('/api/calendar/events'),
  createCalendarEvent: (event: NewCalendarEvent) =>
    request<CalendarEvent>('/api/calendar/events', {
      method: 'POST',
      ...jsonBody(event),
    }),
  updateCalendarEvent: (id: string, event: CalendarEventPatch) =>
    update<CalendarEvent>(`/api/calendar/events/${id}`, event),
  deleteCalendarEvent: (id: string) =>
    remove<{ deleted: boolean }>(`/api/calendar/events/${id}`),
  getAcademicTerms: () => request<AcademicTerm[]>('/api/academic/terms'),
  createAcademicTerm: (term: Pick<AcademicTerm, 'name' | 'startsOn' | 'endsOn'>) =>
    request<AcademicTerm>('/api/academic/terms', { method: 'POST', ...jsonBody(term) }),
  updateAcademicTerm: (id: string, changes: Partial<Pick<AcademicTerm, 'name' | 'startsOn' | 'endsOn'>>) =>
    update<AcademicTerm>(`/api/academic/terms/${id}`, changes),
  deleteAcademicTerm: (id: string) => remove<{ deleted: boolean }>(`/api/academic/terms/${id}`),
  getGradeScale: () => request<GradeScaleEntry[]>('/api/academic/grade-scale'),
  saveGradeScale: (entries: Array<Pick<GradeScaleEntry, 'label' | 'points'>>) =>
    request<GradeScaleEntry[]>('/api/academic/grade-scale', {
      method: 'PUT',
      ...jsonBody({ entries }),
    }),
  getAcademicRecords: () => request<AcademicRecord[]>('/api/academic/records'),
  createAcademicRecord: (record: Pick<AcademicRecord, 'termId' | 'courseCode' | 'courseTitle' | 'creditUnits' | 'gradeLabel'>) =>
    request<AcademicRecord>('/api/academic/records', { method: 'POST', ...jsonBody(record) }),
  updateAcademicRecord: (id: string, changes: Partial<Pick<AcademicRecord, 'termId' | 'courseCode' | 'courseTitle' | 'creditUnits' | 'gradeLabel'>>) =>
    update<AcademicRecord>(`/api/academic/records/${id}`, changes),
  deleteAcademicRecord: (id: string) => remove<{ deleted: boolean }>(`/api/academic/records/${id}`),
  getAcademicSummary: () => request<AcademicSummary>('/api/academic/summary'),
  searchLocations: (query: string, near?: { latitude: number; longitude: number }) => {
    const params = new URLSearchParams({ q: query });
    if (near) {
      params.set('latitude', String(near.latitude));
      params.set('longitude', String(near.longitude));
    }
    return request<LocationResult[]>(`/api/locations/search?${params}`);
  },
  getPublicProfile: (id: string) => request<PublicStudentProfile>(`/api/public/students/${id}`),
};
