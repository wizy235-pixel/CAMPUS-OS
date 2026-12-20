import { useEffect, useState } from 'react';
import type { Assignment, CalendarEvent, Course, TimetableEntry } from '../../lib/api';
import type { ApiStatus } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { AssignmentsPage } from '../assignments/AssignmentsPage';
import { AcademicCalendarPage } from '../calendar/AcademicCalendarPage';
import { TimetablePage } from '../timetable/TimetablePage';

type PlannerView = 'assignments' | 'schedule' | 'dates';

const plannerViews: Array<{ id: PlannerView; label: string; icon: 'assignments' | 'timetable' | 'calendar' }> = [
  { id: 'assignments', label: 'Assignments', icon: 'assignments' },
  { id: 'schedule', label: 'Weekly schedule', icon: 'timetable' },
  { id: 'dates', label: 'Academic dates', icon: 'calendar' },
];

export function PlannerPage({
  courses,
  assignments,
  classes,
  events,
  status,
  onRefresh,
  focusAssignment,
  onQuickActionConsumed,
}: {
  courses: Course[];
  assignments: Assignment[];
  classes: TimetableEntry[];
  events: CalendarEvent[];
  status: ApiStatus;
  onRefresh: () => Promise<void>;
  focusAssignment: boolean;
  onQuickActionConsumed: () => void;
}) {
  const [view, setView] = useState<PlannerView>('assignments');

  useEffect(() => {
    if (focusAssignment) setView('assignments');
  }, [focusAssignment]);

  return (
    <div className="page-stack planner-page">
      <nav className="planner-tabbar" aria-label="Planner views" role="group">
        {plannerViews.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={view === item.id}
            className={view === item.id ? 'planner-tab planner-tab-active' : 'planner-tab'}
            onClick={() => setView(item.id)}
          >
            <Icon name={item.icon} size={16} />
            {item.label}
          </button>
        ))}
      </nav>
      <div id="planner-view">
        {view === 'assignments' && (
          <AssignmentsPage
            courses={courses}
            assignments={assignments}
            status={status}
            onRefresh={onRefresh}
            focusCreateForm={focusAssignment}
            onQuickActionConsumed={onQuickActionConsumed}
          />
        )}
        {view === 'schedule' && (
          <TimetablePage
            classes={classes}
            courses={courses}
            status={status}
            onRefresh={onRefresh}
          />
        )}
        {view === 'dates' && (
          <AcademicCalendarPage
            assignments={assignments}
            status={status}
            events={events}
            onRefresh={onRefresh}
          />
        )}
      </div>
    </div>
  );
}
