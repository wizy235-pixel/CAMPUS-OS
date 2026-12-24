import { useCallback, useEffect, useMemo, useState } from 'react';
import { sectionIds } from './types/app';
import type { ReactNode } from 'react';
import { Icon } from './components/ui/Icon';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './features/auth/AuthPage';
import { CoursesPage } from './features/courses/CoursesPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { StudyNotesPage } from './features/notes/StudyNotesPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { PublicProfilePage } from './features/profile/PublicProfilePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { PlannerPage } from './features/planner/PlannerPage';
import { AcademicRecordPage } from './features/academic/AcademicRecordPage';
import { campusApi } from './lib/api';
import { ApiError } from './lib/api';
import type {
  Assignment,
  AcademicSummary,
  CalendarEvent,
  Course,
  StudentProfile,
  StudyNote,
  TimetableEntry,
  UserPreferences,
} from './lib/api';
import type {
  ApiStatus,
  AuthStatus,
  LocalPreferences,
  MobilePlannerView,
  SearchItem,
  SectionId,
} from './types/app';

type ThemeMode = 'system' | 'light' | 'dark';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'An unexpected request error occurred.';
}

function isUnauthenticated(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

export default function App() {
  const publicProfileId = window.location.pathname.match(/^\/students\/([^/]+)\/?$/)?.[1];
  const [activeSection, setSectionState] = useState<SectionId>('dashboard');
  const setActiveSection = useCallback((section: SectionId) => {
    if (window.matchMedia('(max-width: 720px)').matches && window.history.state?.campusSection !== section) {
      window.history.pushState({ campusSection: section, campusDepth: (window.history.state?.campusDepth ?? 0) + 1 }, '');
    }
    setSectionState(section);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  useEffect(() => {
    if (!window.history.state?.campusSection) {
      window.history.replaceState({ ...window.history.state, campusSection: 'dashboard', campusDepth: 0 }, '');
    }
    function onBack(event: PopStateEvent) {
      if (!window.matchMedia('(max-width: 720px)').matches) return;
      const section = event.state?.campusSection;
      setSectionState(sectionIds.includes(section) ? section : 'dashboard');
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authError, setAuthError] = useState('');
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [classes, setClasses] = useState<TimetableEntry[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [academicSummary, setAcademicSummary] = useState<AcademicSummary | null>(null);
  const [apiStatus, setApiStatus] = useState<ApiStatus>('loading');
  const [apiError, setApiError] = useState('');
  const [pendingPlannerView, setPendingPlannerView] = useState<MobilePlannerView | null>(null);
  const [pendingQuickAction, setPendingQuickAction] = useState<SectionId | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = window.localStorage.getItem('campusos-theme');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });
  const [preferences] = useState<LocalPreferences>({
    compactMode: window.localStorage.getItem('campusos-compact-mode') === 'true',
  });
  const [userPreferences, setUserPreferences] = useState<UserPreferences>({
    assignmentNotifications: true,
    timetableNotifications: true,
    accountNotifications: true,
    reducedMotion: false,
    shareProfile: false,
    updatedAt: '',
  });

  const refreshWorkspace = useCallback(async () => {
    try {
      const [
        nextProfile,
        nextCourses,
        nextAssignments,
        nextClasses,
        nextNotes,
        nextCalendarEvents,
        nextPreferences,
        nextAcademicSummary,
      ] = await Promise.all([
        campusApi.getProfile(),
        campusApi.getCourses(),
        campusApi.getAssignments(),
        campusApi.getTimetable(),
        campusApi.getNotes(),
        campusApi.getCalendarEvents(),
        campusApi.getPreferences(),
        campusApi.getAcademicSummary(),
      ]);
      setProfile(nextProfile);
      setCourses(nextCourses);
      setAssignments(nextAssignments);
      setClasses(nextClasses);
      setNotes(nextNotes);
      setCalendarEvents(nextCalendarEvents);
      setUserPreferences(nextPreferences);
      setAcademicSummary(nextAcademicSummary);
      setApiStatus('connected');
      setApiError('');
    } catch (error) {
      setApiStatus('offline');
      setApiError(errorMessage(error));
      throw error;
    }
  }, []);

  const updateUserPreferences = useCallback(async (changes: Partial<UserPreferences>) => {
    const updated = await campusApi.updatePreferences(changes);
    setUserPreferences(updated);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', userPreferences.reducedMotion);
  }, [userPreferences.reducedMotion]);

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode;
    window.localStorage.setItem('campusos-theme', themeMode);
  }, [themeMode]);

  useEffect(() => {
    window.localStorage.setItem('campusos-compact-mode', String(preferences.compactMode));
  }, [preferences.compactMode]);

  useEffect(() => {
    if (publicProfileId) return;
    let active = true;
    void campusApi.getProfile().then(
      (nextProfile) => {
        if (!active) return;
        setProfile(nextProfile);
        setAuthStatus('authenticated');
        setAuthError('');
        void refreshWorkspace().catch(() => undefined);
      },
      (error: unknown) => {
        if (!active) return;
        if (isUnauthenticated(error)) {
          setAuthStatus('unauthenticated');
          return;
        }
        setAuthStatus('unauthenticated');
        setAuthError(`CampusOS could not verify your session: ${errorMessage(error)}`);
      },
    );
    return () => {
      active = false;
    };
  }, [publicProfileId, refreshWorkspace]);

  const acceptAuthentication = useCallback((nextProfile: StudentProfile) => {
    setProfile(nextProfile);
    setAuthStatus('authenticated');
    setAuthError('');
    setActiveSection('dashboard');
    void refreshWorkspace().catch(() => undefined);
  }, [refreshWorkspace]);

  const handleLogout = useCallback(async () => {
    try {
      await campusApi.logout();
      setProfile(null);
      setCourses([]);
      setAssignments([]);
      setClasses([]);
      setNotes([]);
      setCalendarEvents([]);
      setAcademicSummary(null);
      setUserPreferences({
        assignmentNotifications: true,
        timetableNotifications: true,
        accountNotifications: true,
        reducedMotion: false,
        shareProfile: false,
        updatedAt: '',
      });
      setPendingQuickAction(null);
      setAuthStatus('unauthenticated');
      setActiveSection('dashboard');
      setApiStatus('loading');
      setApiError('');
    } catch (error) {
      setApiError(`Could not sign out: ${errorMessage(error)}.`);
    }
  }, []);

  const launchQuickAction = useCallback((section: SectionId) => {
    setPendingQuickAction(section);
    setActiveSection(section);
  }, []);

  const openPlannerView = useCallback((view: MobilePlannerView) => {
    setPendingPlannerView(view);
    setActiveSection('planner');
  }, []);
  const clearPlannerView = useCallback(() => setPendingPlannerView(null), []);

  const clearQuickAction = useCallback(() => {
    setPendingQuickAction(null);
  }, []);

  const searchItems = useMemo<SearchItem[]>(
    () => [
      ...courses.map((course) => ({
        id: course.id,
        title: course.title,
        detail: `${course.code} · Course`,
        section: 'courses' as const,
      })),
      ...assignments.map((assignment) => ({
        id: assignment.id,
        title: assignment.title,
        detail: `${assignment.courseCode} · Assignment`,
        section: 'planner' as const,
      })),
      ...notes.map((note) => ({
        id: note.id,
        title: note.title,
        detail: `${note.subject || 'Study note'} · Note`,
        section: 'notes' as const,
      })),
      ...classes.map((meeting) => ({
        id: meeting.id,
        title: meeting.title,
        detail: `${meeting.courseCode} · Timetable`,
        section: 'planner' as const,
      })),
      ...calendarEvents.map((event) => ({
        id: event.id,
        title: event.title,
        detail: `${event.kind} · Calendar event`,
        section: 'planner' as const,
      })),
    ],
    [assignments, calendarEvents, classes, courses, notes],
  );

  if (publicProfileId) {
    return <PublicProfilePage studentId={publicProfileId} />;
  }

  if (authStatus === 'loading') {
    return <div className="auth-loading" role="status">Checking your secure session…</div>;
  }

  if (authStatus === 'unauthenticated' || !profile) {
    return (
      <>
        {authError && <div className="auth-connection-error" role="alert">{authError}</div>}
        <AuthPage onAuthenticated={acceptAuthentication} />
      </>
    );
  }

  let page: ReactNode;
  switch (activeSection) {
    case 'dashboard':
      page = (
        <DashboardPage
          courses={courses}
          assignments={assignments}
          classes={classes}
          calendarEvents={calendarEvents}
          academicSummary={academicSummary}
          notesCount={notes.length}
          profileName={profile.name}
          status={apiStatus}
          onNavigate={setActiveSection}
          onQuickAction={launchQuickAction}
          onOpenPlannerView={openPlannerView}
        />
      );
      break;
    case 'courses':
      page = (
        <CoursesPage
          courses={courses}
          assignments={assignments}
          status={apiStatus}
          onRefresh={refreshWorkspace}
          onOpenAssignments={() => setActiveSection('planner')}
          openCreateForm={pendingQuickAction === 'courses'}
          onQuickActionConsumed={clearQuickAction}
        />
      );
      break;
    case 'planner':
      page = (
        <PlannerPage
          courses={courses}
          assignments={assignments}
          classes={classes}
          events={calendarEvents}
          status={apiStatus}
          onRefresh={refreshWorkspace}
          initialMobileView={pendingPlannerView}
          onMobileViewConsumed={clearPlannerView}
          focusAssignment={pendingQuickAction === 'planner'}
          onQuickActionConsumed={clearQuickAction}
        />
      );
      break;
    case 'academic':
      page = <AcademicRecordPage courses={courses} onWorkspaceRefresh={refreshWorkspace} />;
      break;
    case 'notes':
      page = (
        <StudyNotesPage
          notes={notes}
          courses={courses}
          status={apiStatus}
          onRefresh={refreshWorkspace}
          focusCreateForm={pendingQuickAction === 'notes'}
          onQuickActionConsumed={clearQuickAction}
        />
      );
      break;
    case 'profile':
      page = (
        <ProfilePage
          profile={profile}
          onProfileChange={async (changes) => {
            const nextProfile = await campusApi.updateProfile(changes);
            setProfile(nextProfile);
          }}
          onLogout={() => void handleLogout()}
          onNavigate={setActiveSection}
          shareProfile={userPreferences.shareProfile}
          onShareProfileChange={(shareProfile) => updateUserPreferences({ shareProfile })}
        />
      );
      break;
    case 'settings':
      page = (
        <SettingsPage
          preferences={userPreferences}
          onPreferencesChange={updateUserPreferences}
          themeMode={themeMode}
          onThemeModeChange={setThemeMode}
          profileId={profile.id}
          onLogout={() => void handleLogout()}
        />
      );
      break;
    default:
      page = null;
  }

  return (
    <AppShell
      activeSection={activeSection}
      onNavigate={setActiveSection}
      status={apiStatus}
      searchItems={searchItems}
      profileName={profile.name}
      compactMode={preferences.compactMode}
      assignments={assignments}
      classes={classes}
      userPreferences={userPreferences}
      incompleteProfile={!profile.university || !profile.program}
    >
      {apiError && (
        <div className="api-error-banner" role="alert">
          <span className="api-error-mark"><Icon name="clock" size={16} /></span>
          <span><strong>Workspace data could not be refreshed.</strong> {apiError}</span>
          <button type="button" onClick={() => void refreshWorkspace().catch(() => undefined)}>
            Retry
          </button>
        </div>
      )}
      {page}
    </AppShell>
  );
}
