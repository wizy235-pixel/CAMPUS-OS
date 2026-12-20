BEGIN;

ALTER TABLE users
  ADD COLUMN faculty VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN department VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN academic_level VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN campus VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN campus_latitude DOUBLE PRECISION,
  ADD COLUMN campus_longitude DOUBLE PRECISION;

ALTER TABLE users
  ADD CONSTRAINT users_campus_coordinates_pair
    CHECK ((campus_latitude IS NULL) = (campus_longitude IS NULL)),
  ADD CONSTRAINT users_campus_latitude_range
    CHECK (campus_latitude IS NULL OR campus_latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT users_campus_longitude_range
    CHECK (campus_longitude IS NULL OR campus_longitude BETWEEN -180 AND 180);

ALTER TABLE courses
  ADD COLUMN credit_units NUMERIC(5, 2),
  ADD COLUMN lecturer VARCHAR(120) NOT NULL DEFAULT '',
  ADD CONSTRAINT courses_credit_units_range
    CHECK (credit_units IS NULL OR credit_units BETWEEN 0.01 AND 30.00);

ALTER TABLE user_sessions
  ADD COLUMN user_agent VARCHAR(256) NOT NULL DEFAULT '',
  ADD COLUMN remote_address INET;

CREATE TABLE user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  assignment_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  timetable_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  account_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  share_profile BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE grade_scale_entries (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  grade_label VARCHAR(16) NOT NULL,
  grade_points NUMERIC(7, 3) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT grade_scale_label_not_empty CHECK (char_length(trim(grade_label)) > 0),
  CONSTRAINT grade_scale_points_nonnegative CHECK (grade_points >= 0),
  CONSTRAINT grade_scale_user_label_unique UNIQUE (user_id, grade_label)
);

CREATE TABLE academic_terms (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  starts_on DATE,
  ends_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT academic_terms_name_not_empty CHECK (char_length(trim(name)) > 0),
  CONSTRAINT academic_terms_date_order CHECK (
    starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on
  ),
  CONSTRAINT academic_terms_id_owner_unique UNIQUE (id, user_id)
);

CREATE UNIQUE INDEX academic_terms_user_name_unique
  ON academic_terms (user_id, lower(name));

CREATE INDEX academic_terms_user_start_idx
  ON academic_terms (user_id, starts_on DESC NULLS LAST);

CREATE TABLE academic_records (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  term_id UUID NOT NULL,
  course_code VARCHAR(24) NOT NULL,
  course_title VARCHAR(120) NOT NULL,
  credit_units NUMERIC(5, 2) NOT NULL,
  grade_label VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT academic_records_course_code_not_empty CHECK (char_length(trim(course_code)) > 0),
  CONSTRAINT academic_records_course_title_not_empty CHECK (char_length(trim(course_title)) > 0),
  CONSTRAINT academic_records_credit_units_range CHECK (credit_units BETWEEN 0.01 AND 30.00),
  CONSTRAINT academic_records_term_owner_fk
    FOREIGN KEY (term_id, user_id)
    REFERENCES academic_terms (id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT academic_records_grade_owner_fk
    FOREIGN KEY (user_id, grade_label)
    REFERENCES grade_scale_entries (user_id, grade_label)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
);

CREATE UNIQUE INDEX academic_records_term_course_unique
  ON academic_records (user_id, term_id, lower(course_code));

CREATE INDEX academic_records_user_term_idx
  ON academic_records (user_id, term_id);

CREATE TABLE private_documents (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(24) NOT NULL,
  storage_key UUID NOT NULL UNIQUE,
  file_name VARCHAR(255) NOT NULL,
  media_type VARCHAR(32) NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 CHAR(64) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  CONSTRAINT private_documents_kind CHECK (kind IN ('student_id', 'profile_picture')),
  CONSTRAINT private_documents_media_type CHECK (
    media_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  ),
  CONSTRAINT private_documents_size_range CHECK (size_bytes BETWEEN 1 AND 10485760),
  CONSTRAINT private_documents_sha256_format CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT private_documents_user_kind_unique UNIQUE (user_id, kind)
);

CREATE INDEX private_documents_user_idx
  ON private_documents (user_id, kind);

CREATE TABLE user_feedback (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL,
  message VARCHAR(4000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_feedback_kind CHECK (kind IN ('feedback', 'issue', 'help')),
  CONSTRAINT user_feedback_message_not_empty CHECK (char_length(trim(message)) > 0)
);

CREATE INDEX user_feedback_user_created_idx
  ON user_feedback (user_id, created_at DESC);

COMMIT;
