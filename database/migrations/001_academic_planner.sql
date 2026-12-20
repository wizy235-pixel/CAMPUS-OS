CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY,
  code VARCHAR(24) NOT NULL,
  title VARCHAR(120) NOT NULL,
  color CHAR(7) NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT courses_code_not_empty CHECK (char_length(trim(code)) > 0),
  CONSTRAINT courses_title_not_empty CHECK (char_length(trim(title)) > 0),
  CONSTRAINT courses_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS courses_code_lowercase_unique
  ON courses (lower(code));

CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT assignments_title_not_empty CHECK (char_length(trim(title)) > 0)
);

CREATE INDEX IF NOT EXISTS assignments_open_due_at
  ON assignments (due_at)
  WHERE completed = FALSE;
