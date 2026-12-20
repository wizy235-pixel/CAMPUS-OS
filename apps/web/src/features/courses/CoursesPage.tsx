import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { campusApi } from '../../lib/api';
import type { Assignment, Course } from '../../lib/api';
import type { ApiStatus } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';

export function CoursesPage({
  courses,
  assignments,
  status,
  onRefresh,
  onOpenAssignments,
  openCreateForm,
  onQuickActionConsumed,
}: {
  courses: Course[];
  assignments: Assignment[];
  status: ApiStatus;
  onRefresh: () => Promise<void>;
  onOpenAssignments: () => void;
  openCreateForm: boolean;
  onQuickActionConsumed: () => void;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [creditUnits, setCreditUnits] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [color, setColor] = useState(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--electric-blue').trim(),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (openCreateForm) {
      setFormOpen(true);
      onQuickActionConsumed();
    }
  }, [onQuickActionConsumed, openCreateForm]);

  async function submitCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await campusApi.updateCourse(editing.id, {
          code,
          title,
          color,
          creditUnits: creditUnits ? Number(creditUnits) : null,
          lecturer,
        });
      } else {
        await campusApi.createCourse({
          code,
          title,
          color,
          creditUnits: creditUnits ? Number(creditUnits) : null,
          lecturer,
        });
      }
      setCode('');
      setTitle('');
      setCreditUnits('');
      setLecturer('');
      setEditing(null);
      setFormOpen(false);
      await onRefresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'Course could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  }

  function openForm(course?: Course) {
    setEditing(course ?? null);
    setCode(course?.code ?? '');
    setTitle(course?.title ?? '');
    setCreditUnits(course?.creditUnits == null ? '' : String(course.creditUnits));
    setLecturer(course?.lecturer ?? '');
    setColor(course?.color ?? getComputedStyle(document.documentElement).getPropertyValue('--electric-blue').trim());
    setFormOpen(true);
    setError('');
  }

  async function deleteCourse(course: Course) {
    if (!window.confirm(`Delete ${course.code} and its assignments?`)) return;
    setSaving(true);
    setError('');
    try {
      await campusApi.deleteCourse(course.id);
      await onRefresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'Course could not be deleted.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="YOUR LEARNING SPACES"
        title="My Courses"
        description="A thoughtful home for every subject, project, and deadline."
        action={
          <button
            type="button"
            className="button button-primary"
            disabled={status !== 'connected'}
            onClick={() => formOpen ? setFormOpen(false) : openForm()}
          >
            <Icon name="plus" size={17} />
            Add course
          </button>
        }
      />

      {status === 'loading' && <PageSkeleton label="Loading your courses" lines={3} />}
      {status === 'offline' && <BackendNotice />}
      {error && <InlineError message={error} onDismiss={() => setError('')} />}

      {formOpen && status === 'connected' && (
        <section className="surface-card form-card">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">{editing ? 'UPDATE A LEARNING SPACE' : 'CREATE A LEARNING SPACE'}</p>
              <h2 className="section-title">{editing ? 'Edit course' : 'Add a course'}</h2>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Close form"
              onClick={() => {
                setFormOpen(false);
                setEditing(null);
              }}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
          <form className="course-form" onSubmit={(event) => void submitCourse(event)}>
            <label className="field">
              <span>Course code</span>
              <input
                required
                maxLength={24}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="e.g. PSY 220"
              />
            </label>
            <label className="field field-wide">
              <span>Course name</span>
              <input
                required
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Cognitive Psychology"
              />
            </label>
            <label className="field field-color">
              <span>Colour</span>
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                aria-label="Course colour"
              />
            </label>
            <label className="field">
              <span>Credit units</span>
              <input
                type="number"
                min="0.01"
                max="30"
                step="0.01"
                value={creditUnits}
                onChange={(event) => setCreditUnits(event.target.value)}
                placeholder="3"
              />
            </label>
            <label className="field">
              <span>Lecturer</span>
              <input
                maxLength={120}
                value={lecturer}
                onChange={(event) => setLecturer(event.target.value)}
                placeholder="Optional"
              />
            </label>
            <div className="form-actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => {
                  setFormOpen(false);
                  setEditing(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Save course'}
              </button>
            </div>
          </form>
        </section>
      )}

      {status === 'loading' ? null : status === 'connected' && courses.length > 0 ? (
        <>
          <div className="section-heading-row course-list-heading">
            <div>
              <h2 className="section-title">Your semester, at a glance</h2>
              <p className="section-subtitle">
                {courses.length} {courses.length === 1 ? 'course' : 'courses'} connected to your planner
              </p>
            </div>
            <span className="data-source-tag"><span /> LIVE DATABASE</span>
          </div>
          <div className="course-grid">
            {courses.map((course) => {
              const courseAssignments = assignments.filter(
                (assignment) => assignment.courseId === course.id,
              );
              const openCount = courseAssignments.filter(
                (assignment) => !assignment.completed,
              ).length;
              return (
                <article className="course-card" key={course.id}>
                  <div className="course-card-top">
                    <span
                      className="course-card-monogram"
                      style={{
                        backgroundColor: `${course.color}1c`,
                        borderColor: `${course.color}42`,
                        color: course.color,
                      }}
                    >
                      {course.code.slice(0, 2)}
                    </span>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={saving}
                      aria-label={`Edit ${course.code}`}
                      onClick={() => openForm(course)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button course-delete"
                      disabled={saving}
                      aria-label={`Delete ${course.code}`}
                      onClick={() => void deleteCourse(course)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                  <p className="course-card-code">{course.code}</p>
                  <h3>{course.title}</h3>
                  {(course.creditUnits !== null || course.lecturer) && (
                    <p className="course-card-academic-details">
                      {course.creditUnits !== null && `${course.creditUnits} credits`}
                      {course.creditUnits !== null && course.lecturer && ' · '}
                      {course.lecturer}
                    </p>
                  )}
                  <div className="course-card-footer">
                    <span>{courseAssignments.length} assignments</span>
                    <span className="course-open-count">{openCount} open</span>
                  </div>
                  <button
                    type="button"
                    className="course-card-link"
                    onClick={onOpenAssignments}
                  >
                    View assignments <Icon name="arrow" size={15} />
                  </button>
                </article>
              );
            })}
          </div>
        </>
      ) : status === 'connected' ? (
        <div className="large-empty-state surface-card">
          <span className="empty-panel-icon"><Icon name="courses" size={22} /></span>
          <h2>Your semester starts here.</h2>
          <p>Add your first course and create a calm, organized home for its work.</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => openForm()}
          >
            <Icon name="plus" size={16} />
            Create your first course
          </button>
        </div>
      ) : (
        <div className="large-empty-state surface-card">
          <span className="empty-panel-icon"><Icon name="clock" size={22} /></span>
          <h2>Courses will appear here.</h2>
          <p>Connect the CampusOS API and database to load your saved courses.</p>
        </div>
      )}
    </div>
  );
}

function BackendNotice() {
  return (
    <div className="inline-status inline-status-warm" role="status">
      <span className="status-pulse" />
      <span>Live course data is unavailable. No example courses are shown as saved data.</span>
      <span className="status-label">BACKEND OFFLINE</span>
    </div>
  );
}

function InlineError({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div role="alert" className="inline-error">
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss error">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
