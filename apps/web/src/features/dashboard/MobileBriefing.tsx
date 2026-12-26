import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import type { IconName } from '../../components/ui/Icon';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import type { TimetableEntry } from '../../lib/api';
import type { DashboardProps } from './DashboardPage';
import type { MobilePlannerView } from '../../types/app';
import './mobile-briefing.css';
import { NativeAnnouncement } from './NativeAnnouncement';

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function localDate(value: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(value);
}

function dayDifference(date: Date, now: Date) {
  const a = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / 86_400_000);
}

function dayLabel(date: Date, now: Date) {
  const days = dayDifference(date, now);
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(date);
}

function timeLabel(date: Date) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

function classOccurrence(classes: TimetableEntry[], now: Date) {
  const occurrences: { item: TimetableEntry; start: Date; end: Date }[] = [];
  for (let offset = -1; offset <= 7; offset++) {
    const date = startOfDay(now);
    date.setDate(date.getDate() + offset);
    const weekday = ((date.getDay() + 6) % 7) + 1;
    for (const item of classes) {
      if (item.dayOfWeek !== weekday) continue;
      const [startHour, startMinute] = item.startTime.split(':').map(Number);
      const [endHour, endMinute] = item.endTime.split(':').map(Number);
      const start = new Date(date);
      const end = new Date(date);
      start.setHours(startHour, startMinute, 0, 0);
      end.setHours(endHour, endMinute, 0, 0);
      if (end < start) end.setDate(end.getDate() + 1);
      if (Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && end > now) {
        occurrences.push({ item, start, end });
      }
    }
  }
  return occurrences.sort((a, b) => a.start.getTime() - b.start.getTime())[0];
}

export function MobileBriefing({
  assignments, classes, calendarEvents, academicSummary, profileName, status, onNavigate, onQuickAction, onOpenPlannerView,
}: DashboardProps) {
  const openPlanner = (view: MobilePlannerView) => onOpenPlannerView ? onOpenPlannerView(view) : onNavigate('planner');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    const refresh = () => setNow(new Date());
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const nextClass = useMemo(() => classOccurrence(classes, now), [classes, now]);
  const deadlines = useMemo(() => [
    ...assignments.filter((item) => !item.completed).map((item) => ({
      id: 'assignment-' + item.id, title: item.title, detail: item.courseCode,
      date: localDate(item.dueAt), kind: 'Assignment', timed: true,
    })),
    ...calendarEvents.map((item) => ({
      id: 'event-' + item.id, title: item.title, detail: item.kind === 'exam' ? 'Exam' : item.kind === 'campus' ? 'Campus event' : 'Personal event',
      date: localDate(item.date), kind: 'Event', timed: false,
    })).filter((item) => dayDifference(item.date, now) >= 0),
  ].filter((item) => Number.isFinite(item.date.getTime()))
    .sort((a, b) => a.date.getTime() - b.date.getTime()), [assignments, calendarEvents, now]);

  const nextExam = calendarEvents.filter(e => e.kind === 'exam' && dayDifference(localDate(e.date), now) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  const examDays = nextExam ? dayDifference(localDate(nextExam.date), now) : 0;
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = profileName.trim().split(/\s+/)[0] || 'there';
  const dateText = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);

  return (
    <div className="mobile-briefing">
      <header className="briefing-greeting">
        <p className="briefing-date">{dateText}</p>
        <h1>{greeting}, {firstName}</h1>
        <p className="briefing-intro">Your daily student briefing</p>
      </header>
      <NativeAnnouncement />
      {status === 'loading' ? <PageSkeleton label="Loading your daily briefing" lines={4} /> : <>
        {status === 'offline' && <p className="briefing-status" role="status">Your workspace could not be refreshed. The briefing may be incomplete.</p>}
        <section className="briefing-next" aria-labelledby="briefing-next-title">
          <div className="briefing-card-kicker">
            <span className="briefing-icon"><Icon name="timetable" size={21} /></span>
            <span>{nextClass && nextClass.start <= now ? 'IN PROGRESS' : 'NEXT CLASS'}</span>
          </div>
          {nextClass ? <>
            <h2 id="briefing-next-title">{nextClass.item.title}</h2>
            <p className="briefing-class-course">{nextClass.item.courseCode} · {nextClass.item.courseTitle}</p>
            <div className="briefing-class-details">
              <span><Icon name="clock" size={17} />{nextClass.start <= now ? 'Now' : dayLabel(nextClass.start, now)} · {timeLabel(nextClass.start)} – {timeLabel(nextClass.end)}</span>
              {nextClass.item.location && <span><Icon name="mapPin" size={17} />{nextClass.item.location}</span>}
            </div>
          </> : <>
            <h2 id="briefing-next-title">No classes scheduled</h2>
            <p className="briefing-class-course">Your timetable is clear for the coming week.</p>
          </>}
          <button type="button" className="briefing-card-action" onClick={() => openPlanner('schedule')}>
            Open timetable <Icon name="chevronRight" size={18} />
          </button>
        </section>

        {nextExam && <section className="briefing-next" aria-labelledby="briefing-exam-title">
          <div className="briefing-card-kicker"><span className="briefing-icon"><Icon name="calendar" size={21} /></span><span>NEXT EXAM</span></div>
          <h2 id="briefing-exam-title">{nextExam.title}</h2>
          <p className="briefing-class-course">{examDays === 0 ? 'Exam today' : examDays === 1 ? '1 day left' : examDays + ' days left'} · {dayLabel(localDate(nextExam.date), now)}</p>
          <button type="button" className="briefing-card-action" onClick={() => openPlanner('study')}>Open study planner <Icon name="chevronRight" size={18} /></button>
        </section>}
        <section className="briefing-section" aria-labelledby="briefing-deadlines-title">
          <div className="briefing-section-heading">
            <h2 id="briefing-deadlines-title">Deadlines & events</h2>
            <button type="button" onClick={() => openPlanner('tasks')}>View planner</button>
          </div>
          {deadlines.length ? <div className="briefing-list">
            {deadlines.slice(0, 3).map((item) => (
              <button type="button" className="briefing-deadline" key={item.id} onClick={() => openPlanner(item.kind === 'Assignment' ? 'tasks' : 'calendar')}>
                <span className="briefing-deadline-icon"><Icon name={item.timed ? 'assignments' : 'calendar'} size={21} /></span>
                <span className="briefing-deadline-copy">
                  <strong>{item.title}</strong>
                  <small>{item.detail} · {item.kind}</small>
                  <span className={dayDifference(item.date, now) < 0 ? 'briefing-overdue' : 'briefing-due'}>
                    {dayLabel(item.date, now)}{item.timed ? ' · ' + timeLabel(item.date) : ''}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} />
              </button>
            ))}
          </div> : <div className="briefing-empty"><Icon name="check" size={20} />No upcoming deadlines or events.</div>}
        </section>

        <section className="briefing-section" aria-labelledby="briefing-actions-title">
          <div className="briefing-section-heading"><h2 id="briefing-actions-title">Quick actions</h2></div>
          <div className="briefing-actions">
            {([
              { label: 'Assignment', icon: 'plus', section: 'planner' },
              { label: 'Study note', icon: 'notes', section: 'notes' },
              { label: 'Course', icon: 'courses', section: 'courses' },
            ] as const).map((action) => (
              <button type="button" key={action.section} onClick={() => onQuickAction(action.section)}>
                <span><Icon name={action.icon as IconName} size={22} /></span>
                {action.label}
              </button>
            ))}
          </div>
        </section>

        <section className="briefing-section" aria-labelledby="briefing-cgpa-title">
          <div className="briefing-section-heading"><h2 id="briefing-cgpa-title">Academic snapshot</h2></div>
          <button type="button" className="briefing-cgpa" onClick={() => onNavigate('academic')}>
            <span className="briefing-icon"><Icon name="progress" size={23} /></span>
            <span><small>Cumulative GPA</small><strong>{academicSummary?.cgpa == null ? 'Not calculated yet' : academicSummary.cgpa.toFixed(2)}</strong></span>
            <Icon name="chevronRight" size={20} />
          </button>
        </section>
      </>}
    </div>
  );
}
