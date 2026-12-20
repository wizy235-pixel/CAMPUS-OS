import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Course, StudyNote } from '../../lib/api';
import { campusApi } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import type { ApiStatus } from '../../types/app';

export function StudyNotesPage({
  notes,
  courses,
  status,
  onRefresh,
  focusCreateForm = false,
  onQuickActionConsumed,
}: {
  notes: StudyNote[];
  courses: Course[];
  status: ApiStatus;
  onRefresh: () => Promise<void>;
  focusCreateForm?: boolean;
  onQuickActionConsumed?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<StudyNote | null>(null);
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const titleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusCreateForm) return;
    titleInput.current?.focus();
    onQuickActionConsumed?.();
  }, [focusCreateForm, onQuickActionConsumed]);

  const visibleNotes = useMemo(
    () => notes.filter((note) =>
      `${note.title} ${note.subject} ${note.body}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ),
    [notes, search],
  );

  function startEditing(note?: StudyNote) {
    setEditing(note ?? null);
    setTitle(note?.title ?? '');
    setCourseId(note?.courseId ?? '');
    setSubject(note?.subject ?? '');
    setBody(note?.body ?? '');
    setError('');
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        courseId: courseId || null,
        subject: subject.trim(),
        body: body.trim(),
      };
      if (editing) {
        await campusApi.updateNote(editing.id, payload);
      } else {
        await campusApi.createNote(payload);
      }
      await onRefresh();
      startEditing();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Study note could not be saved.');
    } finally {
      setPending(false);
    }
  }

  async function deleteNote(note: StudyNote) {
    setPending(true);
    setError('');
    try {
      await campusApi.deleteNote(note.id);
      await onRefresh();
      if (editing?.id === note.id) startEditing();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Study note could not be deleted.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="THOUGHTS WORTH KEEPING"
        title="Study Notes"
        description="Gather the ideas you want to return to, without the clutter."
      />
      {error && <div className="inline-error" role="alert">{error}</div>}

      <div className="notes-layout">
        <section className="notes-main">
          <label className="notes-search">
            <Icon name="search" size={17} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a thought…"
              aria-label="Search notes"
            />
            <span>{visibleNotes.length} notes</span>
          </label>

          {status === 'loading' ? (
            <PageSkeleton label="Loading your study notes" lines={5} />
          ) : status === 'offline' ? (
            <div className="large-empty-state surface-card">
              <span className="empty-panel-icon"><Icon name="clock" size={22} /></span>
              <h2>Your notes could not be loaded.</h2>
              <p>Reconnect to CampusOS to load your saved study notes.</p>
            </div>
          ) : visibleNotes.length ? (
            <div className="notes-grid">
              {visibleNotes.map((note, index) => (
                <article className={`note-card note-card-${index % 3}`} key={note.id}>
                  <div className="note-card-top">
                    <span className="note-subject">{note.subject || 'Study note'}</span>
                    <span className="note-card-actions">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Edit ${note.title}`}
                        disabled={pending}
                        onClick={() => startEditing(note)}
                      >
                        <Icon name="edit" size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-button note-delete"
                        aria-label={`Delete ${note.title}`}
                        disabled={pending}
                        onClick={() => void deleteNote(note)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </span>
                  </div>
                  <h2>{note.title}</h2>
                  <p>{note.body}</p>
                  <span className="note-updated">
                    Updated {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(note.updatedAt))}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <div className="large-empty-state surface-card">
              <span className="empty-panel-icon"><Icon name="notes" size={21} /></span>
              <h2>{notes.length ? 'No notes match that search.' : 'Your notes start here.'}</h2>
              <p>{notes.length ? 'Try another word, or capture a new thought.' : 'Capture ideas you want to return to.'}</p>
            </div>
          )}
        </section>

        <aside className="surface-card note-compose">
          <span className="form-heading-icon"><Icon name="edit" size={18} /></span>
          <p className="eyebrow">{editing ? 'UPDATE YOUR NOTES' : 'CAPTURE A THOUGHT'}</p>
          <h2 className="section-title">{editing ? 'Edit note' : 'New note'}</h2>
          <form className="stacked-form" onSubmit={(event) => void saveNote(event)}>
            <label className="field">
              <span>Title</span>
              <input ref={titleInput} required maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="The main idea" />
            </label>
            <label className="field">
              <span>Course</span>
              <select value={courseId} onChange={(event) => {
                const nextCourseId = event.target.value;
                setCourseId(nextCourseId);
                const course = courses.find((item) => item.id === nextCourseId);
                if (course) setSubject(course.code);
              }}>
                <option value="">No course</option>
                {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Subject</span>
              <input maxLength={40} value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Topic or subject" />
            </label>
            <label className="field">
              <span>Your note</span>
              <textarea required minLength={1} maxLength={10_000} rows={6} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Capture the useful details…" />
            </label>
            <div className="form-actions">
              {editing && (
                <button type="button" className="button button-quiet" onClick={() => startEditing()} disabled={pending}>Cancel</button>
              )}
              <button type="submit" className="button button-primary button-full" disabled={pending || status !== 'connected'}>
                <Icon name="plus" size={16} />
                {pending ? 'Saving…' : editing ? 'Save changes' : 'Save note'}
              </button>
            </div>
          </form>
          {status === 'offline' && <p className="local-only-caption">Reconnect to save notes to your account.</p>}
        </aside>
      </div>
    </div>
  );
}
