import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { campusApi } from '../../lib/api';
import type { Assignment, Course } from '../../lib/api';
import type { ApiStatus } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';

type Filter = 'all' | 'open' | 'completed';

function toLocalDateTimeInput() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toLocalDateTimeInputFromValue(value: string) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function formatDue(value: string) {
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function AssignmentsPage({
  courses,
  assignments,
  status,
  onRefresh,
  focusCreateForm = false,
  onQuickActionConsumed,
}: {
  courses: Course[];
  assignments: Assignment[];
  status: ApiStatus;
  onRefresh: () => Promise<void>;
  focusCreateForm?: boolean;
  onQuickActionConsumed?: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState(toLocalDateTimeInput);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const titleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusCreateForm) return;
    titleInput.current?.focus();
    onQuickActionConsumed?.();
  }, [focusCreateForm, onQuickActionConsumed]);

  const filteredAssignments = useMemo(
    () =>
      assignments
        .filter((assignment) => filter === 'all' || (filter === 'open' ? !assignment.completed : assignment.completed))
        .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)),
    [assignments, filter],
  );
  const selectedCourseId = courses.some((course) => course.id === courseId)
    ? courseId
    : (courses[0]?.id ?? '');

  function startEditing(assignment?: Assignment) {
    setEditing(assignment ?? null);
    setCourseId(assignment?.courseId ?? courses[0]?.id ?? '');
    setTitle(assignment?.title ?? '');
    setDueAt(assignment ? toLocalDateTimeInputFromValue(assignment.dueAt) : toLocalDateTimeInput());
    setError('');
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCourseId) {
      setError('Choose a course before saving an assignment.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        courseId: selectedCourseId,
        title: title.trim(),
        dueAt: new Date(dueAt).toISOString(),
      };
      if (editing) {
        await campusApi.updateAssignment(editing.id, payload);
      } else {
        await campusApi.createAssignment(payload);
      }
      startEditing();
      await onRefresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Assignment could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function setCompleted(assignment: Assignment) {
    setSaving(true);
    setError('');
    try {
      await campusApi.updateAssignment(assignment.id, { completed: !assignment.completed });
      await onRefresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Assignment could not be updated.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteAssignment(assignmentId: string) {
    setSaving(true);
    setError('');
    try {
      await campusApi.deleteAssignment(assignmentId);
      await onRefresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Assignment could not be deleted.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="MAKE ROOM FOR YOUR BEST WORK"
        title="Assignments"
        description="One clear list, so your attention can stay on the work itself."
      />

      {status === 'offline' && (
        <div className="inline-status inline-status-warm" role="status">
          <span className="status-pulse" />
          <span>Saved assignment data is unavailable. This list will not be filled with sample records.</span>
          <span className="status-label">BACKEND OFFLINE</span>
        </div>
      )}
      {error && (
        <div role="alert" className="inline-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <div className="assignments-layout">
        <section className="surface-card assignments-panel">
          <div className="section-heading-row assignments-heading">
            <div>
              <p className="eyebrow">YOUR COMMITMENTS</p>
              <h2 className="section-title">The list</h2>
            </div>
            <div className="segmented-control" role="group" aria-label="Filter assignments">
              {(['all', 'open', 'completed'] as const).map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={filter === value}
                  className={filter === value ? 'segment-active' : ''}
                  onClick={() => setFilter(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          {status === 'loading' ? (
            <PageSkeleton label="Loading your assignments" lines={5} />
          ) : status === 'offline' ? (
            <div className="large-empty-state compact-empty">
              <span className="empty-panel-icon"><Icon name="assignments" size={20} /></span>
              <h3>Connect to see your work.</h3>
              <p>Assignments saved in PostgreSQL will show up here.</p>
            </div>
          ) : filteredAssignments.length ? (
            <div className="assignment-list">
              {filteredAssignments.map((assignment) => (
                <article className="assignment-row" key={assignment.id}>
                  <button
                    type="button"
                    className={`assignment-check ${assignment.completed ? 'assignment-check-done' : ''}`}
                    disabled={saving}
                      aria-label={
                        assignment.completed
                          ? `Mark ${assignment.title} as open`
                          : `Mark ${assignment.title} as completed`
                      }
                    onClick={() => void setCompleted(assignment)}
                  >
                    {assignment.completed && <Icon name="check" size={14} />}
                  </button>
                  <span className="assignment-color-bar" style={{ backgroundColor: assignment.courseColor }} />
                  <div className="assignment-copy">
                    <h3 className={assignment.completed ? 'assignment-title-done' : ''}>
                      {assignment.title}
                    </h3>
                    <p>{assignment.courseCode} <span>·</span> {assignment.courseTitle}</p>
                  </div>
                  <span className="assignment-due">
                    <Icon name="clock" size={14} />
                    {formatDue(assignment.dueAt)}
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={saving}
                    aria-label={`Edit ${assignment.title}`}
                    onClick={() => startEditing(assignment)}
                  >
                    <Icon name="edit" size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button assignment-delete"
                    disabled={saving}
                    aria-label={`Delete ${assignment.title}`}
                    onClick={() => void deleteAssignment(assignment.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="large-empty-state compact-empty">
              <span className="empty-panel-icon"><Icon name="sparkle" size={20} /></span>
              <h3>{assignments.length ? `No ${filter} assignments.` : 'A clear page.'}</h3>
              <p>
                {assignments.length
                  ? 'Try another filter to see more of your work.'
                  : 'Add an assignment when something needs your attention.'}
              </p>
            </div>
          )}
          {status === 'connected' && (
            <div className="assignment-list-footer">
              <span>{filteredAssignments.length} shown</span>
              <span className="data-source-tag"><span /> LIVE DATABASE</span>
            </div>
          )}
        </section>

        <aside className="surface-card assignment-create-card">
          <div className="form-card-heading">
            <span className="form-heading-icon"><Icon name="plus" size={19} /></span>
            <p className="eyebrow">A NEW COMMITMENT</p>
            <h2 className="section-title">{editing ? 'Edit assignment' : 'Add assignment'}</h2>
            <p className="section-subtitle">Give it a place, then give it your attention.</p>
          </div>
          {status === 'loading' ? (
            <PageSkeleton label="Loading assignment form" lines={3} />
          ) : status === 'offline' ? (
            <div className="form-unavailable">Connect the backend to save assignments.</div>
          ) : !courses.length ? (
            <div className="form-unavailable">Add a course first so this work has a home.</div>
          ) : (
            <form className="stacked-form" onSubmit={(event) => void saveAssignment(event)}>
              <label className="field">
                <span>Assignment title</span>
                <input
                  ref={titleInput}
                  required
                  maxLength={160}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Research reflection"
                />
              </label>
              <label className="field">
                <span>Course</span>
                <select
                  required
                  value={selectedCourseId}
                  onChange={(event) => setCourseId(event.target.value)}
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.code} · {course.title}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Due date & time</span>
                <input
                  type="datetime-local"
                  required
                  value={dueAt}
                  onChange={(event) => setDueAt(event.target.value)}
                />
              </label>
              <div className="form-actions">
              {editing && (
                <button type="button" className="button button-quiet" onClick={() => startEditing()} disabled={saving}>Cancel</button>
              )}
              <button type="submit" className="button button-primary button-full" disabled={saving}>
                <Icon name="plus" size={16} />
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Save assignment'}
              </button>
              </div>
            </form>
          )}
          <div className="form-footnote">
            <Icon name="sparkle" size={15} />
            <span>Small steps make big semesters.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
