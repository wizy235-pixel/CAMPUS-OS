import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Assignment, CalendarEvent } from '../../lib/api';
import { campusApi } from '../../lib/api';
import type { ApiStatus } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';

type CalendarItem = {
  id: string;
  title: string;
  date: string;
  kind: string;
  detail: string;
  event?: CalendarEvent;
};

const eventKinds = ['exam', 'campus', 'personal'] as const;

function isEventKind(value: string): value is CalendarEvent['kind'] {
  return eventKinds.some((kind) => kind === value);
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function localDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function AcademicCalendarPage({
  assignments,
  status,
  events,
  onRefresh,
}: {
  assignments: Assignment[];
  status: ApiStatus;
  events: CalendarEvent[];
  onRefresh: () => Promise<void>;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(() => dateKey(new Date()));
  const [eventKind, setEventKind] = useState<CalendarEvent['kind']>('campus');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const items = useMemo<CalendarItem[]>(
    () => [
      ...events.map((event) => ({
        id: event.id,
        title: event.title,
        date: event.date,
        kind: event.kind,
        detail: event.kind,
        event,
      })),
      ...assignments.map((assignment) => ({
        id: assignment.id,
        title: assignment.title,
        date: dateKey(new Date(assignment.dueAt)),
        kind: 'assignment',
        detail: `${assignment.courseCode} · ${new Date(assignment.dueAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`,
      })),
    ],
    [assignments, events],
  );

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7;
    return Array.from(
      { length: cellCount },
      (_, index) => new Date(month.getFullYear(), month.getMonth(), index - offset + 1),
    );
  }, [month]);

  const selectedItems = items.filter((item) => item.date === selectedDate);

  function moveMonth(amount: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + amount, 1);
    setMonth(next);
    setSelectedDate(dateKey(next));
    setEventDate(dateKey(next));
  }

  function openForm(event?: CalendarEvent) {
    setEditing(event ?? null);
    setEventTitle(event?.title ?? '');
    setEventDate(event?.date ?? selectedDate);
    setEventKind(event?.kind ?? 'campus');
    setError('');
    setFormOpen(true);
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { title: eventTitle.trim(), date: eventDate, kind: eventKind };
      if (editing) {
        await campusApi.updateCalendarEvent(editing.id, payload);
      } else {
        await campusApi.createCalendarEvent(payload);
      }
      await onRefresh();
      setSelectedDate(eventDate);
      setMonth(new Date(localDate(eventDate).getFullYear(), localDate(eventDate).getMonth(), 1));
      setFormOpen(false);
      setEditing(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Calendar event could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(event: CalendarEvent) {
    setSaving(true);
    setError('');
    try {
      await campusApi.deleteCalendarEvent(event.id);
      await onRefresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Calendar event could not be removed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="A WIDER VIEW OF THE SEMESTER"
        title="Academic Calendar"
        description="A month at a time. Your assignment deadlines and campus events, together."
        action={
          <button type="button" className="button button-secondary" onClick={() => openForm()}>
            <Icon name="plus" size={16} />
            Add calendar event
          </button>
        }
      />
      {error && <div className="inline-error" role="alert">{error}</div>}
      {status === 'offline' && (
        <div className="inline-status inline-status-warm" role="status">
          <span className="status-pulse" />
          <span>Your calendar data could not be refreshed.</span>
          <span className="status-label">OFFLINE</span>
        </div>
      )}
      <div className="calendar-layout">
        <section className="surface-card calendar-panel">
          <div className="calendar-toolbar">
            <div>
              <p className="eyebrow">YOUR MONTH</p>
              <h2 className="calendar-month-title">
                {new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)}
              </h2>
            </div>
            <div className="calendar-controls">
              <button type="button" className="icon-button" aria-label="Previous month" onClick={() => moveMonth(-1)}>
                <Icon name="chevronLeft" size={18} />
              </button>
              <button
                type="button"
                className="button button-quiet calendar-today"
                onClick={() => {
                  const now = new Date();
                  setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDate(dateKey(now));
                  setEventDate(dateKey(now));
                }}
              >
                Today
              </button>
              <button type="button" className="icon-button" aria-label="Next month" onClick={() => moveMonth(1)}>
                <Icon name="chevronRight" size={18} />
              </button>
            </div>
          </div>
          {status === 'loading' ? (
            <PageSkeleton label="Loading your academic calendar" lines={5} />
          ) : (
            <>
              <div className="calendar-grid">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                  <div className="calendar-weekday" key={day}>{day}</div>
                ))}
                {cells.map((date) => {
                  const key = dateKey(date);
                  const dayItems = items.filter((item) => item.date === key);
                  const inMonth = date.getMonth() === month.getMonth();
                  return (
                    <button
                      type="button"
                      key={key}
                      aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${dayItems.length} events`}
                      aria-pressed={selectedDate === key}
                      className={`calendar-day ${inMonth ? '' : 'calendar-day-muted'} ${selectedDate === key ? 'calendar-day-selected' : ''} ${dateKey(new Date()) === key ? 'calendar-day-today' : ''}`}
                      onClick={() => {
                        setSelectedDate(key);
                        setEventDate(key);
                        if (!inMonth) setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                      }}
                    >
                      <span>{date.getDate()}</span>
                      {dayItems.length > 0 && (
                        <span className="calendar-dots">
                          {dayItems.slice(0, 3).map((item) => (
                            <i key={item.id} className={`calendar-dot calendar-dot-${item.kind}`} />
                          ))}
                        </span>
                      )}
                      {dayItems.length > 3 && <small>+{dayItems.length - 3}</small>}
                    </button>
                  );
                })}
              </div>
              <div className="calendar-legend">
                <span><i className="calendar-dot calendar-dot-assignment" /> Assignments</span>
                <span><i className="calendar-dot calendar-dot-exam" /> Exams</span>
                <span><i className="calendar-dot calendar-dot-campus" /> Campus &amp; personal</span>
              </div>
            </>
          )}
        </section>

        <aside className="surface-card calendar-agenda">
          {formOpen ? (
            <>
              <div className="section-heading-row">
                <div>
                  <p className="eyebrow">{editing ? 'UPDATE YOUR CALENDAR' : 'PERSONAL PLANNER'}</p>
                  <h2 className="section-title">{editing ? 'Edit event' : 'Add a calendar event'}</h2>
                </div>
                <button type="button" className="icon-button" aria-label="Close form" onClick={() => setFormOpen(false)}>
                  <Icon name="close" size={17} />
                </button>
              </div>
              <form className="stacked-form calendar-event-form" onSubmit={(event) => void saveEvent(event)}>
                <label className="field">
                  <span>Event name</span>
                  <input required maxLength={100} value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} placeholder="Reading day" />
                </label>
                <label className="field">
                  <span>Date</span>
                  <input type="date" required value={eventDate} onChange={(event) => setEventDate(event.target.value)} />
                </label>
                <label className="field">
                  <span>Type</span>
                  <select value={eventKind} onChange={(event) => {
                    if (isEventKind(event.target.value)) setEventKind(event.target.value);
                  }}>
                    {eventKinds.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                  </select>
                </label>
                <button type="submit" className="button button-primary button-full" disabled={saving || status !== 'connected'}>
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Add event'}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="eyebrow">ON THIS DAY</p>
              <h2 className="agenda-date">
                {new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(localDate(selectedDate))}
              </h2>
              <div className="agenda-items">
                {selectedItems.length ? selectedItems.map((item) => (
                  <article className={`agenda-event agenda-event-${item.kind}`} key={item.id}>
                    <span className="agenda-event-marker" />
                    <div className="agenda-event-copy">
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </div>
                    {item.event && (
                      <span className="agenda-event-actions">
                        <button type="button" className="icon-button agenda-remove" aria-label={`Edit ${item.title}`} disabled={saving} onClick={() => openForm(item.event)}>
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-button agenda-remove"
                          aria-label={`Remove ${item.title}`}
                          disabled={saving}
                          onClick={() => {
                            if (item.event) void removeEvent(item.event);
                          }}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </span>
                    )}
                  </article>
                )) : (
                  <div className="calendar-empty">
                    <span className="empty-panel-icon"><Icon name="calendar" size={19} /></span>
                    <strong>A little open space.</strong>
                    <span>No events on this day yet.</span>
                  </div>
                )}
              </div>
              <button type="button" className="button button-quiet button-full" onClick={() => openForm()} disabled={status !== 'connected'}>
                <Icon name="plus" size={15} />
                Add an event
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
