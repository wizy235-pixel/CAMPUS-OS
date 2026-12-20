BEGIN;

CREATE TABLE users (
  id UUID PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(200) NOT NULL,
  student_id VARCHAR(40) NOT NULL DEFAULT '',
  university VARCHAR(120) NOT NULL DEFAULT '',
  program VARCHAR(120) NOT NULL DEFAULT '',
  study_year VARCHAR(32) NOT NULL DEFAULT '',
  bio VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_name_not_empty CHECK (char_length(trim(name)) >= 2),
  CONSTRAINT users_email_not_empty CHECK (char_length(trim(email)) > 0)
);

CREATE UNIQUE INDEX users_email_lower_unique
  ON users (lower(email));

CREATE TABLE user_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX user_sessions_user_expiry_idx
  ON user_sessions (user_id, expires_at);

CREATE TABLE auth_login_attempts (
  email VARCHAR(254) NOT NULL,
  remote_address INET NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL,
  CONSTRAINT auth_login_attempts_positive CHECK (attempts > 0),
  PRIMARY KEY (email, remote_address)
);

CREATE INDEX auth_login_attempts_window_idx
  ON auth_login_attempts (window_started_at);

ALTER TABLE courses
  ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ALTER COLUMN color SET DEFAULT '#4a8fff';

ALTER TABLE assignments
  ADD COLUMN user_id UUID REFERENCES users(id) ON DELETE CASCADE;

-- Existing unowned rows remain inaccessible until explicitly assigned to an account.
DROP INDEX IF EXISTS courses_code_lowercase_unique;
CREATE UNIQUE INDEX courses_user_code_lower_unique
  ON courses (user_id, lower(code))
  WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX courses_id_user_id_unique
  ON courses (id, user_id);
CREATE INDEX assignments_user_due_idx
  ON assignments (user_id, completed, due_at)
  WHERE user_id IS NOT NULL;

ALTER TABLE assignments
  ADD CONSTRAINT assignments_course_owner_fk
    FOREIGN KEY (course_id, user_id)
    REFERENCES courses (id, user_id)
    ON DELETE CASCADE;

CREATE TABLE timetable_entries (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL,
  title VARCHAR(100) NOT NULL,
  day_of_week SMALLINT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  location VARCHAR(120) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT timetable_title_not_empty CHECK (char_length(trim(title)) > 0),
  CONSTRAINT timetable_day_of_week CHECK (day_of_week BETWEEN 1 AND 7),
  CONSTRAINT timetable_time_order CHECK (end_time > start_time),
  CONSTRAINT timetable_course_owner_fk
    FOREIGN KEY (course_id, user_id)
    REFERENCES courses (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX timetable_user_day_start_idx
  ON timetable_entries (user_id, day_of_week, start_time);

CREATE TABLE study_notes (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id UUID,
  title VARCHAR(90) NOT NULL,
  subject VARCHAR(40) NOT NULL DEFAULT '',
  body VARCHAR(10000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT study_notes_title_not_empty CHECK (char_length(trim(title)) > 0),
  CONSTRAINT study_notes_body_not_empty CHECK (char_length(trim(body)) > 0),
  CONSTRAINT study_notes_course_owner_fk
    FOREIGN KEY (course_id, user_id)
    REFERENCES courses (id, user_id)
    ON DELETE SET NULL (course_id)
);

CREATE INDEX study_notes_user_updated_idx
  ON study_notes (user_id, updated_at DESC);

CREATE TABLE calendar_events (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  event_date DATE NOT NULL,
  kind VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT calendar_events_title_not_empty CHECK (char_length(trim(title)) > 0),
  CONSTRAINT calendar_events_kind CHECK (kind IN ('exam', 'campus', 'personal'))
);

CREATE INDEX calendar_events_user_date_idx
  ON calendar_events (user_id, event_date);

COMMIT;
