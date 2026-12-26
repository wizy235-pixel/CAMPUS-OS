import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { MobileBriefing } from './MobileBriefing';
import { NativeAnnouncement } from './NativeAnnouncement';
import type { MobilePlannerView } from '../../types/app';
import type { AcademicSummary, Assignment, CalendarEvent, Course, TimetableEntry } from '../../lib/api';
import type { ApiStatus, SectionId } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';

const weekDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function dateOnly(value: string) {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnlyMatch) {
    return new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]));
  }
  const due = new Date(value);
  return new Date(due.getFullYear(), due.getMonth(), due.getDate());
}

function dueLabel(value: string) {
  const due = dateOnly(value);
  const now = new Date();
  const days = Math.round(
    (due.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86_400_000,
  );
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(due);
}

function shortTime(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, hour, minute),
  );
}

function DesktopDashboardPage({
  courses,
  assignments,
  classes,
  calendarEvents,
  academicSummary,
  notesCount,
  profileName,
  status,
  onNavigate,
  onQuickAction,
}: {
  courses: Course[];
  assignments: Assignment[];
  classes: TimetableEntry[];
  calendarEvents: CalendarEvent[];
  academicSummary: AcademicSummary | null;
  notesCount: number;
  profileName: string;
  status: ApiStatus;
  onNavigate: (section: SectionId) => void;
  onQuickAction: (section: SectionId) => void;
}) {
  const today = weekDays[new Date().getDay()] ?? 'Monday';
  const todayDayOfWeek = ((new Date().getDay() + 6) % 7) + 1;
  const todaysClasses = useMemo(
    () => classes
      .filter((item) => item.dayOfWeek === todayDayOfWeek)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [classes, todayDayOfWeek],
  );
  const openAssignments = assignments.filter((assignment) => !assignment.completed);
  const upcoming = [...openAssignments]
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
    .slice(0, 4);
  const completedAssignments = assignments.filter((assignment) => assignment.completed).length;
  const assignmentProgress = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const nextDeadlines = [...openAssignments]
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
    .slice(0, 4);
  const upcomingTimeline = [
    ...nextDeadlines.map((assignment) => ({
      id: `assignment-${assignment.id}`,
      title: assignment.title,
      date: assignment.dueAt,
      detail: `${assignment.courseCode} · ${dueLabel(assignment.dueAt)}`,
      kind: 'Assignment',
      color: assignment.courseColor,
    })),
    ...calendarEvents
      .filter((event) => dateOnly(event.date).getTime() >= dateOnly(new Date().toISOString()).getTime())
      .map((event) => ({
        id: `event-${event.id}`,
        title: event.title,
        date: `${event.date}T12:00:00`,
        detail: `${event.kind} · ${dueLabel(event.date)}`,
        kind: event.kind,
        color: 'var(--electric-blue)',
      })),
  ].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(0, 5);

  return (
    <div className="page-stack dashboard-page">
      <PageHeader
        eyebrow={new Intl.DateTimeFormat(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        }).format(new Date())}
        title={`${greeting()}, ${profileName.split(/\s+/)[0]}`}
        description="A clear view of your day, the work ahead, and the progress you’re making."
        action={
          <button type="button" className="button button-primary" onClick={() => onQuickAction('planner')}>
            <Icon name="plus" size={16} />
            New assignment
          </button>
        }
      />

      <NativeAnnouncement />
      {status === 'loading' ? (
        <PageSkeleton label="Loading your academic workspace" lines={6} />
      ) : (
        <>
          <section className="dashboard-welcome">
            <div className="dashboard-welcome-copy">
              <span className="dashboard-welcome-kicker"><Icon name="sun" size={15} /> YOUR DAY, WITH A LITTLE MORE CLARITY</span>
              <h2>Make space for what matters.</h2>
              <p>One thing at a time. Your week is coming together.</p>
              <LiveClock />
            </div>
            <div className="welcome-stats">
              <div><strong>{String(openAssignments.length).padStart(2, '0')}</strong><span>open assignments</span></div>
              <span className="welcome-stat-divider" />
              <div><strong>{String(todaysClasses.length).padStart(2, '0')}</strong><span>classes today</span></div>
              <span className="welcome-stat-divider" />
              <div><strong>{courses.length}</strong><span>courses</span></div>
            </div>
            <div className="welcome-glow" aria-hidden="true" />
            <div className="welcome-orbit" aria-hidden="true">
              <span><Icon name="sparkle" size={25} /></span>
              <i />
            </div>
          </section>

          <section className="dashboard-primary-grid">
            <section className="surface-card dashboard-widget upcoming-widget">
              <WidgetHeading
                eyebrow="YOUR NEXT STEPS"
                title="Upcoming assignments"
                action="Open planner"
                onAction={() => onNavigate('planner')}
              />
              <div className="upcoming-assignment-list">
                {upcoming.length ? upcoming.map((assignment, index) => (
                  <article className="upcoming-assignment" key={assignment.id}>
                    <span className="upcoming-assignment-index">{String(index + 1).padStart(2, '0')}</span>
                    <div className="upcoming-assignment-copy">
                      <strong>{assignment.title}</strong>
                      <span>{assignment.courseCode} <i>·</i> {assignment.courseTitle}</span>
                    </div>
                    <div className="upcoming-assignment-meta">
                      <span className="completion-pill">Open · {dueLabel(assignment.dueAt)}</span>
                      <span className="upcoming-assignment-due">
                        {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(assignment.dueAt))}
                      </span>
                    </div>
                  </article>
                )) : (
                  <EmptyWidget icon="check" message="You have no upcoming assignments." />
                )}
              </div>
              <p className="widget-data-footnote"><span /> Your saved assignments</p>
            </section>

            <section className="surface-card dashboard-widget timetable-widget">
              <WidgetHeading
                eyebrow="MONDAY — SUNDAY"
                title="Today’s timetable"
                action="Open planner"
                onAction={() => onNavigate('planner')}
              />
              <div className="today-date-line">
                <span className="today-date-day">{new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(new Date())}</span>
                <span>
                  <strong>{today}</strong>
                  <small>{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date())}</small>
                </span>
              </div>
              {todaysClasses.length ? (
                <div className="today-class-list">
                  {todaysClasses.map((item) => (
                    <button
                      type="button"
                      className="today-class-row"
                      key={item.id}
                      onClick={() => onNavigate('planner')}
                    >
                      <span className="class-time">{shortTime(item.startTime)}</span>
                      <span className="class-track" style={{ backgroundColor: item.courseColor }} />
                      <span className="class-detail">
                        <strong>{item.title}</strong>
                        <small>{item.courseCode} <i>·</i> {item.location || item.lecturer || item.courseTitle}</small>
                      </span>
                      <span className="class-duration">{shortTime(item.endTime)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyWidget icon="moon" message="No classes scheduled for today." />
              )}
              <p className="widget-data-footnote"><span /> Your saved timetable</p>
            </section>
          </section>

          <section className="dashboard-secondary-grid">
            <section className="surface-card dashboard-widget course-overview-widget">
              <WidgetHeading
                eyebrow="YOUR LEARNING SPACES"
                title="Course overview"
                action="My Courses"
                onAction={() => onNavigate('courses')}
              />
              <div className="dashboard-course-list">
                {courses.length ? courses.map((course) => {
                  const courseAssignments = assignments.filter(
                    (assignment) => assignment.courseId === course.id,
                  );
                  const completed = courseAssignments.filter((assignment) => assignment.completed).length;
                  const progress = courseAssignments.length
                    ? Math.round((completed / courseAssignments.length) * 100)
                    : 0;
                  return (
                    <button
                      type="button"
                      className="dashboard-course-row"
                      key={course.id}
                      onClick={() => onNavigate('courses')}
                    >
                      <span
                        className="dashboard-course-code"
                        style={{
                          color: course.color,
                          backgroundColor: `color-mix(in srgb, ${course.color} 10%, transparent)`,
                          borderColor: `color-mix(in srgb, ${course.color} 24%, transparent)`,
                        }}
                      >
                        {course.code}
                      </span>
                      <span className="dashboard-course-info">
                        <strong>{course.title}</strong>
                        <span className="course-progress-track">
                          <span style={{ width: `${progress}%`, backgroundColor: course.color }} />
                        </span>
                      </span>
                      <span className="course-progress-value">{progress}%</span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  );
                }) : <EmptyWidget icon="courses" message="Add your first course to start your workspace." />}
              </div>
              <p className="widget-data-footnote"><span /> Progress calculated from completed assignments</p>
            </section>

            <section className="surface-card dashboard-widget academic-progress-widget">
              <WidgetHeading eyebrow="SMALL STEPS ADD UP" title="Academic progress" />
              <div className="progress-overview">
                <div
                  className="progress-ring"
                  style={{
                    background: `conic-gradient(var(--electric-blue) ${assignmentProgress}%, var(--panel-raised) 0)`,
                  }}
                  role="img"
                  aria-label={`${assignmentProgress}% of saved assignments completed`}
                >
                  <span><strong>{assignmentProgress}%</strong><small>completed</small></span>
                </div>
                <div className="progress-copy">
                  <strong>{completedAssignments} of {assignments.length} assignments completed.</strong>
                  <span>{assignments.length ? 'Based on your saved assignment list.' : 'Add assignments to see your progress.'}</span>
                  <div className="progress-legend"><i /> Assignments complete <b>{assignmentProgress}%</b></div>
                  <div className="progress-legend progress-legend-secondary"><i /> Saved courses <b>{courses.length}</b></div>
                <button type="button" className="academic-gpa-link" onClick={() => onNavigate('academic')}>
                  <span>Cumulative GPA</span>
                  <strong>{academicSummary?.cgpa === null || academicSummary?.cgpa === undefined ? 'Not calculated' : academicSummary.cgpa.toFixed(2)}</strong>
                  <Icon name="arrow" size={14} />
                </button>
                </div>
              </div>
              <p className="widget-data-footnote"><span /> Calculated from your saved workspace</p>
            </section>
          </section>

          <section className="dashboard-bottom-grid">
            <section className="surface-card dashboard-widget deadline-widget">
              <WidgetHeading
                eyebrow="PLAN AHEAD"
                title="Upcoming deadlines"
                action="Open planner"
                onAction={() => onNavigate('planner')}
              />
              <div className="deadline-timeline">
                {upcomingTimeline.length ? upcomingTimeline.map((item) => (
                  <button
                    type="button"
                    className="deadline-timeline-row"
                    key={item.id}
                    onClick={() => onNavigate('planner')}
                  >
                    <span className="deadline-timeline-date">
                      <strong>{new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(new Date(item.date))}</strong>
                      <small>{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(item.date))}</small>
                    </span>
                    <span className="deadline-timeline-marker" style={{ backgroundColor: item.color }} />
                    <span className="deadline-timeline-copy">
                      <strong>{item.title}</strong>
                      <small>{item.kind} <i>·</i> {item.detail}</small>
                    </span>
                    <span className="deadline-timeline-time">
                      {item.kind === 'Assignment' ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(item.date)) : ''}
                    </span>
                    <Icon name="chevronRight" size={15} />
                  </button>
                )) : <EmptyWidget icon="check" message="There are no upcoming deadlines." />}
              </div>
              <p className="widget-data-footnote"><span /> Deadlines from your saved assignments</p>
            </section>

            <section className="surface-card dashboard-widget quick-actions-widget">
              <WidgetHeading eyebrow="GET INTO THE FLOW" title="Quick actions" />
              <div className="quick-action-list">
                <QuickAction
                  icon="courses"
                  title="Add a course"
                  detail="Make room for a new subject"
                  tone="blue"
                  onClick={() => onQuickAction('courses')}
                />
                <QuickAction
                  icon="assignments"
                  title="Add an assignment"
                  detail="Give the next task a deadline"
                  tone="royal"
                  onClick={() => onQuickAction('planner')}
                />
                <QuickAction
                  icon="notes"
                  title="Write a study note"
                  detail={`${notesCount} saved notes`}
                  tone="soft"
                  onClick={() => onQuickAction('notes')}
                />
              </div>
            </section>
          </section>
        </>
      )}
    </div>
  );
}

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="welcome-live-clock">
      <span className="welcome-clock-live-dot" aria-hidden="true" />
      <span className="welcome-clock-caption">YOUR LOCAL TIME</span>
      <time dateTime={now.toISOString()} aria-live="off">
        {new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(now)}
      </time>
    </div>
  );
}

function EmptyWidget({
  icon,
  message,
}: {
  icon: 'check' | 'moon' | 'courses';
  message: string;
}) {
  return (
    <div className="dashboard-widget-empty">
      <Icon name={icon} size={18} />
      <span>{message}</span>
    </div>
  );
}

function WidgetHeading({
  eyebrow,
  title,
  action,
  onAction,
}: {
  eyebrow: string;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="dashboard-widget-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="section-title">{title}</h2>
      </div>
      {action && onAction && (
        <button type="button" className="text-link" onClick={onAction}>
          {action} <Icon name="arrow" size={14} />
        </button>
      )}
    </div>
  );
}

function QuickAction({
  icon,
  title,
  detail,
  tone,
  onClick,
}: {
  icon: 'courses' | 'assignments' | 'notes';
  title: string;
  detail: string;
  tone: 'blue' | 'royal' | 'soft';
  onClick: () => void;
}) {
  return (
    <button type="button" className="quick-action-row" onClick={onClick}>
      <span className={`quick-action-icon quick-action-${tone}`}><Icon name={icon} size={17} /></span>
      <span className="quick-action-copy"><strong>{title}</strong><small>{detail}</small></span>
      <Icon name="plus" size={16} />
    </button>
  );
}

type DashboardProps = Parameters<typeof DesktopDashboardPage>[0] & { onOpenPlannerView?: (view: MobilePlannerView) => void };
export type { DashboardProps };

const mobileQuery = '(max-width: 720px)';
function subscribeToMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function isMobile() {
  return window.matchMedia(mobileQuery).matches;
}
function desktopSnapshot() {
  return false;
}

export function DashboardPage(props: DashboardProps) {
  const mobile = useSyncExternalStore(subscribeToMobile, isMobile, desktopSnapshot);
  return mobile ? <MobileBriefing {...props} /> : <DesktopDashboardPage {...props} />;
}
