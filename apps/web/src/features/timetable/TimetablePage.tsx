import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Course, TimetableEntry } from '../../lib/api';
import { campusApi } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import type { ApiStatus } from '../../types/app';

const weekdays = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
  { day: 7, label: 'Sunday' },
];

export function TimetablePage({
  classes,
  courses,
  status,
  onRefresh,
}: {
  classes: TimetableEntry[];
  courses: Course[];
  status: ApiStatus;
  onRefresh: () => Promise<void>;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [lecturer, setLecturer] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function openForm(entry?: TimetableEntry) {
    setEditing(entry ?? null);
    setCourseId(entry?.courseId ?? courses[0]?.id ?? '');
    setTitle(entry?.title ?? '');
    setDayOfWeek(entry?.dayOfWeek ?? 1);
    setStartTime(entry?.startTime ?? '09:00');
    setEndTime(entry?.endTime ?? '10:00');
    setLocation(entry?.location ?? '');
    setLecturer(entry?.lecturer ?? '');
    setError('');
    setFormOpen(true);
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startTime >= endTime) {
      setError('The end time should be later than the start time.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        courseId,
        title: title.trim(),
        dayOfWeek,
        startTime,
        endTime,
        location: location.trim(),
        lecturer: lecturer.trim(),
      };
      if (editing) {
        await campusApi.updateTimetableEntry(editing.id, payload);
      } else {
        await campusApi.createTimetableEntry(payload);
      }
      await onRefresh();
      setFormOpen(false);
      setEditing(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Timetable entry could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entry: TimetableEntry) {
    setSaving(true);
    setError('');
    try {
      await campusApi.deleteTimetableEntry(entry.id);
      await onRefresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Timetable entry could not be removed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="A LITTLE RHYTHM FOR YOUR WEEK"
        title="Timetable"
        description="See the shape of your week and leave a little room to breathe."
        action={
          <button type="button" className="button button-primary" onClick={() => openForm()}>
            <Icon name="plus" size={17} />
            Add class
          </button>
        }
      />

      {error && <div className="inline-error" role="alert">{error}</div>}
      {formOpen && (
        <section className="surface-card form-card">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">{editing ? 'UPDATE YOUR SCHEDULE' : 'MAKE A LITTLE SPACE'}</p>
              <h2 className="section-title">{editing ? 'Edit class session' : 'Add a class session'}</h2>
            </div>
            <button type="button" className="icon-button" aria-label="Close form" onClick={() => setFormOpen(false)}>
              <Icon name="close" size={18} />
            </button>
          </div>
          {!courses.length ? (
            <p className="form-unavailable">Add a course before scheduling a class.</p>
          ) : (
            <form className="meeting-form" onSubmit={(event) => void saveEntry(event)}>
              <label className="field">
                <span>Course</span>
                <select required value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.title}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Class name</span>
                <input required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Applied Statistics" />
              </label>
              <label className="field">
                <span>Day</span>
                <select value={dayOfWeek} onChange={(event) => setDayOfWeek(Number(event.target.value))}>
                  {weekdays.map(({ day, label }) => <option key={day} value={day}>{label}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Starts</span>
                <input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} />
              </label>
              <label className="field">
                <span>Ends</span>
                <input type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} />
              </label>
              <label className="field field-wide">
                <span>Room or location</span>
                <input maxLength={120} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="West Hall · 204" />
              </label>
              <label className="field field-wide">
                <span>Lecturer</span>
                <input maxLength={120} value={lecturer} onChange={(event) => setLecturer(event.target.value)} placeholder="Optional" />
              </label>
              <div className="form-actions">
                <button type="button" className="button button-quiet" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="button button-primary" disabled={saving}>
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Add to timetable'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {status === 'loading' ? (
        <PageSkeleton label="Loading your timetable" lines={6} />
      ) : status === 'offline' ? (
        <div className="large-empty-state surface-card">
          <span className="empty-panel-icon"><Icon name="clock" size={22} /></span>
          <h2>Your timetable could not be loaded.</h2>
          <p>Reconnect to CampusOS to load your saved schedule.</p>
        </div>
      ) : (
        <section className="surface-card timetable-panel">
          <div className="section-heading-row timetable-panel-heading">
            <div>
              <p className="eyebrow">YOUR WEEK</p>
              <h2 className="section-title">Your weekly rhythm</h2>
            </div>
            <span className="data-source-tag"><span /> SAVED SCHEDULE</span>
          </div>
          <div className="timetable-grid">
            {weekdays.map(({ day, label }) => {
              const dayClasses = classes
                .filter((item) => item.dayOfWeek === day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <div className="timetable-day" key={day}>
                  <div className="timetable-day-heading">
                    <span>{label.slice(0, 3)}</span>
                    <small>{dayClasses.length ? `${dayClasses.length} ${dayClasses.length === 1 ? 'class' : 'classes'}` : 'Open'}</small>
                  </div>
                  {dayClasses.length ? (
                    <div className="timetable-day-events">
                      {dayClasses.map((item) => (
                        <article key={item.id} className="timetable-event" style={{ borderLeftColor: item.courseColor }}>
                          <div className="timetable-event-top">
                            <span>{item.courseCode}</span>
                            <span className="timetable-event-actions">
                              <button type="button" aria-label={`Edit ${item.title}`} disabled={saving} onClick={() => openForm(item)}>
                                <Icon name="edit" size={14} />
                              </button>
                              <button type="button" aria-label={`Remove ${item.title}`} disabled={saving} onClick={() => void removeEntry(item)}>
                                <Icon name="trash" size={14} />
                              </button>
                            </span>
                          </div>
                          <h3>{item.title}</h3>
                          <p><Icon name="clock" size={13} /> {item.startTime} – {item.endTime}</p>
                          {item.location && <p><Icon name="calendar" size={13} /> {item.location}</p>}
                          {item.lecturer && <p><Icon name="profile" size={13} /> {item.lecturer}</p>}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="timetable-open-slot">
                      <span>Room to focus</span>
                      <small>Keep this space yours.</small>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
