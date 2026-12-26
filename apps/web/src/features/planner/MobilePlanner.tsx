import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { campusApi } from '../../lib/api';
import type { Assignment, CalendarEvent, TimetableEntry } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import type { PlannerProps } from './PlannerPage';
import { StudyPlanner } from './StudyPlanner';
import './mobile-planner.css';

type View = 'schedule' | 'tasks' | 'calendar' | 'study';
type Editor =
  | { kind: 'class'; item?: TimetableEntry }
  | { kind: 'task'; item?: Assignment }
  | { kind: 'event'; item?: CalendarEvent };

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function dayStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
function addDays(date: Date, count: number) {
  const result = dayStart(date);
  result.setDate(result.getDate() + count);
  return result;
}
function weekStart(date: Date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}
function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
function parseDay(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}
function localInput(value: Date) {
  return dateKey(value) + 'T' + String(value.getHours()).padStart(2, '0') + ':' + String(value.getMinutes()).padStart(2, '0');
}
function formatTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
function formatDate(date: Date, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function MobilePlanner({ courses, assignments, classes, events, status, onRefresh, focusAssignment, onQuickActionConsumed, initialMobileView, onMobileViewConsumed }: PlannerProps) {
  const [view, setView] = useState<View>(initialMobileView ?? 'schedule');
  const [selectedDay, setSelectedDay] = useState(() => dayStart(new Date()));
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [filter, setFilter] = useState<'open' | 'completed' | 'all'>('open');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (initialMobileView) onMobileViewConsumed?.();
  }, [initialMobileView, onMobileViewConsumed]);

  useEffect(() => {
    if (focusAssignment) {
      setView('tasks');
      setEditor({ kind: 'task' });
      onQuickActionConsumed();
    }
  }, [focusAssignment, onQuickActionConsumed]);

  const today = dateKey(new Date());
  const selectedKey = dateKey(selectedDay);
  const week = weekStart(selectedDay);
  const dayClasses = classes
    .filter((item) => item.dayOfWeek === ((selectedDay.getDay() + 6) % 7) + 1)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const tasks = assignments
    .filter((item) => filter === 'all' || (filter === 'completed' ? item.completed : !item.completed))
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const calendarItems = [
    ...events.map((item) => ({ key: 'event-' + item.id, title: item.title, date: item.date, detail: item.kind, editor: { kind: 'event', item } as Editor })),
    ...assignments.map((item) => ({ key: 'task-' + item.id, title: item.title, date: dateKey(new Date(item.dueAt)), detail: item.courseCode, editor: { kind: 'task', item } as Editor })),
  ].filter((item) => item.date === selectedKey);
  const first = weekStart(month);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const cellCount = Math.ceil((((month.getDay() + 6) % 7) + last.getDate()) / 7) * 7;

  function selectDate(date: Date) {
    setSelectedDay(date);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }
  function switchView(next: View) {
    setView(next);
    setMessage('');
  }
  function moveMonth(amount: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + amount, 1);
    setMonth(next);
    setSelectedDay(next);
  }
  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      try {
        await onRefresh();
      } catch {
        setMessage('Changes were saved, but the planner could not be refreshed. Please reload.');
      }
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The change could not be saved.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function save(data: FormData) {
    if (!editor) return;
    const title = String(data.get('title') ?? '').trim();
    if (!title) throw new Error('Enter a title.');
    let success = false;
    if (editor.kind === 'class') {
      const startTime = String(data.get('startTime'));
      const endTime = String(data.get('endTime'));
      if (startTime >= endTime) throw new Error('The end time must be after the start time.');
      const payload = {
        title, courseId: String(data.get('courseId')), dayOfWeek: Number(data.get('dayOfWeek')),
        startTime, endTime, location: String(data.get('location') ?? '').trim(), lecturer: String(data.get('lecturer') ?? '').trim(),
      };
      const id = editor.item?.id;
      success = await mutate(() => id ? campusApi.updateTimetableEntry(id, payload) : campusApi.createTimetableEntry(payload));
    } else if (editor.kind === 'task') {
      const due = new Date(String(data.get('dueAt')));
      if (!Number.isFinite(due.getTime())) throw new Error('Choose a valid due date.');
      const payload = { title, courseId: String(data.get('courseId')), dueAt: due.toISOString() };
      const id = editor.item?.id;
      success = await mutate(() => id ? campusApi.updateAssignment(id, payload) : campusApi.createAssignment(payload));
    } else {
      const kind = String(data.get('eventKind'));
      if (kind !== 'exam' && kind !== 'campus' && kind !== 'personal') throw new Error('Choose an event type.');
      const payload: Pick<CalendarEvent, 'title' | 'date' | 'kind'> = { title, date: String(data.get('date')), kind };
      const id = editor.item?.id;
      success = await mutate(() => id ? campusApi.updateCalendarEvent(id, payload) : campusApi.createCalendarEvent(payload));
      if (success) selectDate(parseDay(payload.date));
    }
    if (success) setEditor(null);
  }
  async function remove() {
    if (!editor?.item) return;
    const id = editor.item.id;
    const kind = editor.kind;
    const success = await mutate(() => kind === 'class' ? campusApi.deleteTimetableEntry(id)
      : kind === 'task' ? campusApi.deleteAssignment(id) : campusApi.deleteCalendarEvent(id));
    if (success) setEditor(null);
  }

  return (
    <div className="mobile-planner">
      <header className="mp-heading">
        <p>STUDENT WORKSPACE</p>
        <h1>Planner</h1>
        <span>Your classes, tasks and dates.</span>
      </header>
      <nav className="mp-tabs" aria-label="Planner views">
        {([{ id: 'schedule', label: 'Schedule', icon: 'timetable' }, { id: 'tasks', label: 'Tasks', icon: 'assignments' }, { id: 'calendar', label: 'Calendar', icon: 'calendar' }, { id: 'study', label: 'Study', icon: 'notes' }] as const).map((tab) => (
          <button type="button" key={tab.id} aria-pressed={view === tab.id} onClick={() => switchView(tab.id)}>
            <Icon name={tab.icon} size={18} />{tab.label}
          </button>
        ))}
      </nav>
      {message && <p className="mp-message" role="alert">{message}</p>}
      {status === 'loading' ? <PageSkeleton label="Loading planner" lines={4} /> : status === 'offline' ?
        <p className="mp-empty" role="status">Your planner could not be refreshed. Reconnect to view and edit saved records.</p> : <>
        {view === 'study' && <StudyPlanner events={events} onRefresh={onRefresh} />}
        {view === 'schedule' && <section className="mp-panel">
          <div className="mp-section-heading">
            <h2>Weekly timetable</h2>
            <button type="button" className="mp-link" onClick={() => selectDate(dayStart(new Date()))}>Today</button>
          </div>
          <div className="mp-period">
            <button type="button" aria-label="Previous week" onClick={() => selectDate(addDays(selectedDay, -7))}><Icon name="chevronLeft" size={20} /></button>
            <strong>{formatDate(week, { month: 'short', day: 'numeric' })} – {formatDate(addDays(week, 6), { month: 'short', day: 'numeric' })}</strong>
            <button type="button" aria-label="Next week" onClick={() => selectDate(addDays(selectedDay, 7))}><Icon name="chevronRight" size={20} /></button>
          </div>
          <div className="mp-week">
            {weekdays.map((name, index) => {
              const date = addDays(week, index);
              const key = dateKey(date);
              return <button type="button" key={name} aria-label={formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
                aria-pressed={selectedKey === key} onClick={() => selectDate(date)}>
                <span>{name}</span><strong>{date.getDate()}</strong>{key === today && <i aria-label="Today" />}
              </button>;
            })}
          </div>
          <div className="mp-section-heading">
            <h2>{selectedKey === today ? 'Today’s classes' : formatDate(selectedDay, { weekday: 'long' }) + '’s classes'}</h2>
            <button type="button" className="mp-link" onClick={() => setEditor({ kind: 'class' })}><Icon name="plus" size={17} /> Add</button>
          </div>
          <div className="mp-list">
            {dayClasses.length ? dayClasses.map((item) => <button type="button" className="mp-item" key={item.id} onClick={() => setEditor({ kind: 'class', item })}>
              <span className="mp-marker" style={{ backgroundColor: item.courseColor }} />
              <span className="mp-copy"><strong>{item.title}</strong><small>{item.courseCode} · {formatTime(item.startTime)} – {formatTime(item.endTime)}</small>
                {item.location && <small>{item.location}</small>}</span><Icon name="chevronRight" size={18} />
            </button>) : <p className="mp-empty">No classes scheduled for this day.</p>}
          </div>
        </section>}
        {view === 'tasks' && <section className="mp-panel">
          <div className="mp-section-heading"><h2>Assignments</h2>
            <button type="button" className="mp-link" onClick={() => setEditor({ kind: 'task' })}><Icon name="plus" size={17} /> Add</button>
          </div>
          <div className="mp-filters" role="group" aria-label="Filter assignments">
            {(['open', 'completed', 'all'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
          </div>
          <div className="mp-list">
            {tasks.length ? tasks.map((item) => <div className="mp-task-row" key={item.id}>
              <button type="button" className="mp-check" aria-label={(item.completed ? 'Reopen ' : 'Complete ') + item.title} aria-pressed={item.completed}
                disabled={busy} onClick={() => void mutate(() => campusApi.updateAssignment(item.id, { completed: !item.completed }))}>
                {item.completed && <Icon name="check" size={20} />}
              </button>
              <button type="button" className="mp-item" onClick={() => setEditor({ kind: 'task', item })}>
                <span className="mp-copy"><strong>{item.title}</strong><small>{item.courseCode} · {new Date(item.dueAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></span>
                <Icon name="chevronRight" size={18} />
              </button>
            </div>) : <p className="mp-empty">No {filter === 'all' ? '' : filter + ' '}assignments to show.</p>}
          </div>
        </section>}
        {view === 'calendar' && <section className="mp-panel">
          <div className="mp-period">
            <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}><Icon name="chevronLeft" size={20} /></button>
            <h2>{formatDate(month, { month: 'long', year: 'numeric' })}</h2>
            <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}><Icon name="chevronRight" size={20} /></button>
          </div>
          <div className="mp-month-grid">
            {weekdays.map((name) => <span key={name} className="mp-weekday">{name.slice(0, 2)}</span>)}
            {Array.from({ length: cellCount }, (_, index) => {
              const date = addDays(first, index);
              const key = dateKey(date);
              const hasItems = events.some((item) => item.date === key) || assignments.some((item) => dateKey(new Date(item.dueAt)) === key);
              return <button type="button" key={key} aria-label={formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
                aria-pressed={selectedKey === key} className={date.getMonth() !== month.getMonth() ? 'mp-outside' : ''} onClick={() => selectDate(date)}>
                {date.getDate()}{hasItems && <i />}
              </button>;
            })}
          </div>
          <div className="mp-section-heading"><h2>{formatDate(selectedDay, { month: 'short', day: 'numeric' })}</h2>
            <button type="button" className="mp-link" onClick={() => setEditor({ kind: 'event' })}><Icon name="plus" size={17} /> Event</button>
          </div>
          <div className="mp-list">
            {calendarItems.length ? calendarItems.map((item) => <button type="button" className="mp-item" key={item.key} onClick={() => setEditor(item.editor)}>
              <span className="mp-copy"><strong>{item.title}</strong><small>{item.detail}</small></span><Icon name="chevronRight" size={18} />
            </button>) : <p className="mp-empty">No deadlines or events on this day.</p>}
          </div>
          <button type="button" className="mp-link" onClick={() => selectDate(dayStart(new Date()))}>Return to today</button>
        </section>}
      </>}
      {editor && <PlannerEditor key={editor.kind + (editor.item?.id ?? 'new')} editor={editor} courses={courses}
        selectedDay={selectedDay} busy={busy} canSave={status === 'connected'} message={message} onClose={() => { if (!busy) { setEditor(null); setMessage(''); } }}
        onSave={save} onRemove={remove} />}
    </div>
  );
}

function PlannerEditor({ editor, courses, selectedDay, busy, canSave, message, onClose, onSave, onRemove }: {
  editor: Editor;
  courses: PlannerProps['courses'];
  selectedDay: Date;
  busy: boolean;
  canSave: boolean;
  message: string;
  onClose: () => void;
  onSave: (data: FormData) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  const label = editor.kind === 'class' ? 'class' : editor.kind === 'task' ? 'assignment' : 'event';
  const classItem = editor.kind === 'class' ? editor.item : undefined;
  const taskItem = editor.kind === 'task' ? editor.item : undefined;
  const eventItem = editor.kind === 'event' ? editor.item : undefined;
  const needsCourse = editor.kind !== 'event' && !courses.length;
  const defaultDue = dayStart(selectedDay);
  defaultDue.setHours(17);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      await onSave(new FormData(event.currentTarget));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Check the form and try again.');
    }
  }

  return <dialog ref={dialog} className="mp-dialog" aria-labelledby="mp-editor-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }} onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="mp-sheet">
      <div className="mp-section-heading">
        <h2 id="mp-editor-title">{editor.item ? 'Edit' : 'Add'} {label}</h2>
        <button type="button" className="mp-icon-button" aria-label="Close editor" disabled={busy} onClick={onClose}><Icon name="close" size={20} /></button>
      </div>
      {(error || message) && <p className="mp-message" role="alert">{error || message}</p>}
      <form className="mp-form" onSubmit={(event) => void submit(event)}>
        <label>Title<input name="title" required maxLength={editor.kind === 'task' ? 160 : 100} defaultValue={editor.item?.title ?? ''} /></label>
        {editor.kind !== 'event' && <label>Course
          <select name="courseId" required defaultValue={classItem?.courseId ?? taskItem?.courseId ?? courses[0]?.id ?? ''}>
            {!courses.length && <option value="">Add a course first</option>}
            {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
          </select>
        </label>}
        {editor.kind === 'class' && <>
          <label>Day
            <select name="dayOfWeek" defaultValue={classItem?.dayOfWeek ?? ((selectedDay.getDay() + 6) % 7) + 1}>
              {weekdays.map((day, index) => <option key={day} value={index + 1}>{formatDate(addDays(new Date(2024, 0, 1), index), { weekday: 'long' })}</option>)}
            </select>
          </label>
          <div className="mp-form-pair">
            <label>Starts<input type="time" name="startTime" required defaultValue={classItem?.startTime ?? '09:00'} /></label>
            <label>Ends<input type="time" name="endTime" required defaultValue={classItem?.endTime ?? '10:00'} /></label>
          </div>
          <label>Location<input name="location" maxLength={120} defaultValue={classItem?.location ?? ''} /></label>
          <label>Lecturer<input name="lecturer" maxLength={120} defaultValue={classItem?.lecturer ?? ''} /></label>
        </>}
        {editor.kind === 'task' && <label>Due date and time
          <input type="datetime-local" name="dueAt" required defaultValue={taskItem ? localInput(new Date(taskItem.dueAt)) : localInput(defaultDue)} />
        </label>}
        {editor.kind === 'event' && <>
          <label>Date<input type="date" name="date" required defaultValue={eventItem?.date ?? dateKey(selectedDay)} /></label>
          <label>Type<select name="eventKind" defaultValue={eventItem?.kind ?? 'campus'}>
            <option value="campus">Campus</option><option value="exam">Exam</option><option value="personal">Personal</option>
          </select></label>
        </>}
        {needsCourse && <p className="mp-empty">Add a course in More before saving this {label}.</p>}
        {!canSave && <p className="mp-empty">Connect to your workspace to save changes.</p>}
        <button type="submit" className="mp-primary" disabled={busy || needsCourse || !canSave}>{busy ? 'Saving…' : editor.item ? 'Save changes' : 'Add ' + label}</button>
      </form>
      {editor.item && (confirmRemove ? <div className="mp-confirm">
        <p>Delete this {label}?</p>
        <button type="button" disabled={busy} onClick={() => setConfirmRemove(false)}>Cancel</button>
        <button type="button" className="mp-danger" disabled={busy || !canSave} onClick={() => void onRemove()}>Delete</button>
      </div> : <button type="button" className="mp-danger" disabled={busy || !canSave} onClick={() => setConfirmRemove(true)}>Delete {label}</button>)}
    </div>
  </dialog>;
}
