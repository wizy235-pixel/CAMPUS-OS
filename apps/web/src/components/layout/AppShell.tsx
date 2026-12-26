import { useEffect, useRef, useState } from 'react';
import { campusApi } from '../../lib/api';
import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import type { Assignment, TimetableEntry, UserPreferences } from '../../lib/api';
import type { ApiStatus, SearchItem, SectionId } from '../../types/app';

type NavItem = {
  id: SectionId;
  label: string;
  icon: IconName;
};

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: 'Workspace',
    items: [{ id: 'dashboard', label: 'Home', icon: 'dashboard' }],
  },
  {
    label: 'Academics',
    items: [
      { id: 'courses', label: 'My Courses', icon: 'courses' },
      { id: 'planner', label: 'Planner', icon: 'timetable' },
      { id: 'academic', label: 'Academic record', icon: 'progress' },
      { id: 'notes', label: 'Study Notes', icon: 'notes' },
    ],
  },
  {
    label: 'Personal',
    items: [
      { id: 'profile', label: 'Student Profile', icon: 'profile' },
      { id: 'settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

const mobileNavItems: NavItem[] = [
  { id: 'dashboard', label: 'Home', icon: 'home' },
  { id: 'planner', label: 'Planner', icon: 'timetable' },
  { id: 'academic', label: 'CGPA', icon: 'progress' },
];

const sectionTitles: Record<SectionId, string> = {
  dashboard: 'Dashboard',
  courses: 'My Courses',
  planner: 'Planner',
  academic: 'Academic Record',
  notes: 'Study Notes',
  profile: 'Student Profile',
  settings: 'Settings',
};

export function AppShell({
  activeSection,
  onNavigate,
  status,
  searchItems,
  profileName,
  compactMode,
  assignments,
  classes,
  userPreferences,
  incompleteProfile,
  children,
}: {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  status: ApiStatus;
  searchItems: SearchItem[];
  profileName: string;
  compactMode: boolean;
  assignments: Assignment[];
  classes: TimetableEntry[];
  userPreferences: UserPreferences;
  incompleteProfile: boolean;
  children: ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  useEffect(() => {
    let active = true;
    function refreshPhoto() {
      void campusApi.getDocuments().then((items) => {
        if (!active) return;
        const photo = items.find((item) => item.kind === 'profile_picture');
        setPhotoUrl(photo ? campusApi.documentUrl('profile_picture', photo.uploadedAt) : '');
      }).catch(() => { if (active) setPhotoUrl(''); });
    }
    refreshPhoto();
    window.addEventListener('campus-profile-photo-changed', refreshPhoto);
    return () => { active = false; window.removeEventListener('campus-profile-photo-changed', refreshPhoto); };
  }, []);
  const [moreOpen, setMoreOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<number | null>(null);
  const [onboardingRect, setOnboardingRect] = useState({ top: 0, left: 0, width: 0, height: 0 });
  const [reminderClock, setReminderClock] = useState(() => Date.now());
  const searchInput = useRef<HTMLInputElement>(null);
  const notificationControl = useRef<HTMLDivElement>(null);
  const notificationButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreSheet = useRef<HTMLElement>(null);
  const mainContent = useRef<HTMLElement>(null);
  const previousSection = useRef(activeSection);

  useEffect(() => {
    if (previousSection.current !== activeSection && window.matchMedia('(max-width: 720px)').matches) {
      mainContent.current?.focus({ preventScroll: true });
    }
    previousSection.current = activeSection;
  }, [activeSection]);

  useEffect(() => {
    if (!moreOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const media = window.matchMedia('(max-width: 720px)');
    function handleViewport() {
      if (!media.matches) setMoreOpen(false);
    }
    function keepFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const buttons = moreSheet.current?.querySelectorAll<HTMLButtonElement>('button');
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    media.addEventListener('change', handleViewport);
    document.addEventListener('keydown', keepFocus);
    return () => {
      document.body.style.overflow = previousOverflow;
      media.removeEventListener('change', handleViewport);
      document.removeEventListener('keydown', keepFocus);
      if (media.matches) moreButton.current?.focus();
    };
  }, [moreOpen]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target;
      if (
        event.key === '/' &&
        target instanceof HTMLElement &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) &&
        !target.isContentEditable
      ) {
        event.preventDefault();
        setMobileSearchExpanded(true);
        window.setTimeout(() => searchInput.current?.focus(), 80);
      }
      if (event.key === 'Escape') {
        setMoreOpen(false);
        setSearchOpen(false);
        setMobileSearchExpanded(false);
        if (notificationControl.current?.contains(document.activeElement)) {
          notificationButton.current?.focus();
        }
        setNotificationsOpen(false);
      }
    }

    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setReminderClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !notificationControl.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    }

    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, []);

  const matches = search.trim()
    ? searchItems
        .filter((item) =>
          `${item.title} ${item.detail}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
        )
        .slice(0, 6)
    : [];
  const profileInitials = profileName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  function navigate(section: SectionId) {
    setMoreOpen(false);
    onNavigate(section);
    setSearch('');
    setSearchOpen(false);
    setMobileSearchExpanded(false);
    setNotificationsOpen(false);
  }

  const now = new Date(reminderClock);
  const todayDayOfWeek = ((now.getDay() + 6) % 7) + 1;
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const reminders = [
    ...(userPreferences.assignmentNotifications
      ? assignments
          .filter((assignment) => !assignment.completed && Date.parse(assignment.dueAt) > reminderClock)
          .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
          .slice(0, 3)
          .map((assignment) => ({
            id: `assignment-${assignment.id}`,
            title: assignment.title,
            detail: `${assignment.courseCode} · due ${new Date(assignment.dueAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`,
            destination: 'planner' as const,
          }))
      : []),
    ...(userPreferences.timetableNotifications
      ? classes
          .filter((item) => item.dayOfWeek === todayDayOfWeek && item.endTime >= currentTime)
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .slice(0, 3)
          .map((item) => ({
            id: `class-${item.id}`,
            title: item.title,
            detail: `${item.courseCode} · ${item.startTime}${item.location ? ` · ${item.location}` : ''}`,
            destination: 'planner' as const,
          }))
      : []),
    ...(userPreferences.accountNotifications && incompleteProfile
      ? [{
          id: 'account-profile',
          title: 'Complete your student profile',
          detail: 'Add your university and program details.',
          destination: 'profile' as const,
        }]
      : []),
  ].slice(0, 5);

  const onboardingSteps = [
    {
      title: 'Find anything quickly',
      copy: 'Tap search, then type a course, assignment, class or note.',
      selector: '.mobile-search-trigger',
      section: null,
    },
    {
      title: 'Move around with confidence',
      copy: 'Use the bottom bar for Home, Planner and CGPA. More opens courses, notes and your account.',
      selector: '.mobile-bottom-nav',
      section: null,
    },
    {
      title: 'Your account is easy to reach',
      copy: 'Open More to find your courses, study notes, profile and settings.',
      selector: '.mobile-more-button',
      section: null,
    },
  ] as const;

  useEffect(() => {
    if (!window.matchMedia('(max-width: 720px)').matches) return;
    if (window.localStorage.getItem('campusos-mobile-tour-v2-complete') === 'true') return;
    const timer = window.setTimeout(() => setOnboardingStep(0), 900);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (onboardingStep === null) return;
    const step = onboardingSteps[onboardingStep];
    if (step.section) onNavigate(step.section);

    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(step.selector);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      setOnboardingRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });

    }, 180);

    return () => window.clearTimeout(timer);
  }, [onboardingStep]);

  return (
    <div className={`app-frame ${compactMode ? 'compact-mode' : ''} ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">C</div>
          <div className="brand-copy">
            <p className="brand-name">campus<span>os</span></p>
            <p className="brand-caption">YOUR STUDENT SPACE</p>
          </div>
          <button
            type="button"
            className="icon-button sidebar-collapse-toggle"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={sidebarCollapsed}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            <Icon name={sidebarCollapsed ? 'panelOpen' : 'panelClose'} size={17} />
          </button>
        </div>

        <div className="semester-card">
          <span className="semester-orbit" />
          <div>
            <span className="semester-label">YOUR SPACE</span>
            <p>Make room to grow.</p>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`nav-link ${activeSection === item.id ? 'nav-link-active' : ''}`}
                  aria-label={item.label}
                  aria-current={activeSection === item.id ? 'page' : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  onClick={() => navigate(item.id)}
                >
                  <Icon name={item.icon} size={19} />
                  <span className="nav-link-label">{item.label}</span>
                  {item.id === 'planner' && status === 'connected' && (
                    <span className="nav-live-dot" aria-label="Connected data" />
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div
            className={`connection-card connection-${status}`}
            aria-label={
              status === 'connected'
                ? 'Workspace connected. Academic workspace synced.'
                : status === 'loading'
                  ? 'Connecting to the workspace.'
                  : 'Workspace unavailable. Saved data could not be refreshed.'
            }
            title={
              status === 'connected'
                ? 'Workspace connected · Academic workspace synced'
                : status === 'loading'
                  ? 'Connecting to the workspace'
                  : 'Workspace unavailable · Saved data could not be refreshed'
            }
          >
            <span className="connection-indicator" />
            <div>
              <strong>
                {status === 'connected'
                  ? 'Workspace connected'
                  : status === 'loading'
                    ? 'Connecting…'
                    : 'Workspace unavailable'}
              </strong>
              <span>
                {status === 'connected'
                  ? 'Academic workspace synced'
                  : status === 'loading'
                    ? 'Checking your saved data'
                    : 'Saved data could not be refreshed'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-profile"
            aria-label={`Open ${profileName}'s profile`}
            title={sidebarCollapsed ? `${profileName} · Profile` : undefined}
            onClick={() => navigate('profile')}
          >
            <span className="avatar avatar-small">{photoUrl ? <img src={photoUrl} alt="" /> : profileInitials}</span>
            <span className="sidebar-profile-copy">
              <strong>{profileName}</strong>
              <span>Signed-in account</span>
            </span>
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          {activeSection !== 'dashboard' && <button type="button" className="mobile-back-button" aria-label="Go back"
            onClick={() => window.history.state?.campusDepth > 0 ? window.history.back() : navigate('dashboard')}>
            <Icon name="chevronLeft" size={23} />
          </button>}
          <div className="topbar-context">
            <span className="topbar-context-root">CampusOS</span>
            <Icon name="chevronRight" size={14} />
            <span className="topbar-context-current">{sectionTitles[activeSection]}</span>
          </div>

          <div className={`global-search-wrap ${mobileSearchExpanded ? 'mobile-search-wrap-expanded' : ''}`}>
            <label className="global-search">
              <Icon name="search" size={18} />
              <input
                ref={searchInput}
                type="search"
                placeholder="Search…"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setSearch('');
                    setSearchOpen(false);
                    setMobileSearchExpanded(false);
                  }
                }}
                aria-label="Search courses, assignments, and notes"
              />
              <kbd>/</kbd>
            </label>
            {searchOpen && search.trim() && (
              <div className="search-results">
                {matches.length ? (
                  matches.map((item) => (
                    <button
                      type="button"
                      key={`${item.section}-${item.id}`}
                      onClick={() => navigate(item.section)}
                      className="search-result"
                    >
                      <span className="search-result-icon">
                        <Icon
                          name={
                            item.section === 'courses'
                              ? 'courses'
                              : item.section === 'notes'
                                ? 'notes'
                                : 'assignments'
                          }
                          size={17}
                        />
                      </span>
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                      </span>
                      <Icon name="arrow" size={15} />
                    </button>
                  ))
                ) : (
                  <p className="search-empty">No matches in your workspace.</p>
                )}
              </div>
            )}
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-button mobile-search-trigger"
              aria-label="Open search"
              aria-expanded={mobileSearchExpanded}
              onClick={() => {
                setNotificationsOpen(false);
                setMobileSearchExpanded(true);
                setSearchOpen(true);
                window.setTimeout(() => searchInput.current?.focus(), 80);
              }}
            >
              <Icon name="search" size={20} />
            </button>
            <span className="today-label">
              {new Intl.DateTimeFormat(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              }).format(new Date())}
            </span>
            {mobileSearchExpanded && (
              <button
                type="button"
                className="icon-button mobile-search-close"
                aria-label="Close search"
                onClick={() => {
                  setMobileSearchExpanded(false);
                  setSearch('');
                  setSearchOpen(false);
                }}
              >
                <Icon name="close" size={17} />
              </button>
            )}
            <button
              type="button"
              className="icon-button mobile-settings-button"
              aria-label="Open settings"
              title="Settings"
              onClick={() => navigate('settings')}
            >
              <Icon name="settings" size={18} />
            </button>
            <div className="notification-control" ref={notificationControl}>
              <button
                ref={notificationButton}
                type="button"
                className="icon-button notification-button"
                aria-label={reminders.length ? `Open upcoming reminders, ${reminders.length} available` : 'Open upcoming reminders'}
                aria-expanded={notificationsOpen}
                aria-controls="upcoming-reminders"
                title="Upcoming reminders"
                onClick={() => {
                  setMobileSearchExpanded(false);
                  setNotificationsOpen((open) => !open);
                }}
              >
                <Icon name="bell" size={19} />
                {reminders.length > 0 && <span className="notification-badge" aria-hidden="true">{reminders.length}</span>}
              </button>
              <div
                id="upcoming-reminders"
                className={`notification-popover ${notificationsOpen ? 'notification-popover-open' : ''}`}
                role="region"
                aria-label="Upcoming reminders from saved academic data"
                aria-hidden={!notificationsOpen}
                aria-live="polite"
              >
                <div className="notification-popover-icon"><Icon name="bell" size={17} /></div>
                <strong>Upcoming reminders</strong>
                {reminders.length ? (
                  <ul>
                    {reminders.map((reminder) => (
                      <li key={reminder.id}>
                        <button
                          type="button"
                          className="notification-item"
                          onClick={() => navigate(reminder.destination)}
                        >
                          <span>{reminder.title}</span>
                          <small>{reminder.detail}</small>
                          <Icon name="chevronRight" size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span>No reminders in your saved schedule.</span>
                )}
                <small className="reminder-source">Based on saved data; no push notifications are sent.</small>
              </div>
            </div>
            <button
              type="button"
              className="avatar topbar-avatar"
              aria-label="Open student profile"
              onClick={() => navigate('profile')}
            >
              {photoUrl ? <img src={photoUrl} alt="" /> : profileInitials}
            </button>
          </div>
        </header>

        <main ref={mainContent} tabIndex={-1} className="page-canvas">
          <div className="page-transition" key={activeSection}>{children}</div>
        </main>
      </div>
      <nav className="mobile-bottom-nav" aria-label="Primary navigation">
        {mobileNavItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              type="button"
              key={item.id}
              className={`mobile-nav-link ${isActive ? 'mobile-nav-link-active' : ''}`}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              title={item.label}
              onClick={() => navigate(item.id)}
            >
              <Icon name={item.icon} size={19} />
              <span className="mobile-nav-label">{item.label}</span>
            </button>
          );
        })}
        <button
          ref={moreButton}
          type="button"
          className={`mobile-nav-link mobile-more-button ${moreOpen || ['courses', 'notes', 'profile', 'settings'].includes(activeSection) ? 'mobile-nav-link-active' : ''}`}
          aria-label="More sections"
          aria-expanded={moreOpen}
          onClick={() => {
            setNotificationsOpen(false);
            setMoreOpen(true);
          }}
        >
          <Icon name="menu" size={22} />
          <span className="mobile-nav-label">More</span>
        </button>
      </nav>
      {moreOpen && (
        <div className="mobile-menu-backdrop" onClick={() => setMoreOpen(false)}>
          <section ref={moreSheet} className="mobile-menu-sheet" role="dialog" aria-modal="true" aria-label="More sections" onClick={(event) => event.stopPropagation()}>
            <div className="mobile-menu-heading">
              <div><span className="mobile-sheet-eyebrow">WORKSPACE</span><strong>More sections</strong></div>
              <button type="button" className="icon-button" aria-label="Close more sections" autoFocus onClick={() => setMoreOpen(false)}><Icon name="close" size={20} /></button>
            </div>
            {navGroups.flatMap((group) => group.items).filter((item) => ['courses', 'notes', 'profile', 'settings'].includes(item.id)).map((item) => (
              <button type="button" className="mobile-menu-item" key={item.id} onClick={() => navigate(item.id)}>
                <Icon name={item.icon} size={20} />
                <span>{item.label}</span>
                <Icon name="chevronRight" size={16} />
              </button>
            ))}
          </section>
        </div>
      )}
      {onboardingStep !== null && (
        <div className="mobile-onboarding" role="dialog" aria-modal="true" aria-label="CampusOS mobile tour">
          <div
            className="mobile-onboarding-highlight"
            style={{
              top: onboardingRect.top - 7,
              left: onboardingRect.left - 7,
              width: onboardingRect.width + 14,
              height: onboardingRect.height + 14,
            }}
          />
          <div
            data-step={onboardingStep}
            className={`mobile-onboarding-tooltip ${
              onboardingRect.top > window.innerHeight * 0.58 ? 'mobile-onboarding-tooltip-above' : ''
            }`}
            style={
              onboardingRect.top > window.innerHeight * 0.58
                ? {
                    left: '16px',
                    right: '16px',
                    bottom: 'auto',
                    top: Math.max(92, onboardingRect.top - 168),
                  }
                : {
                    left: '16px',
                    right: '16px',
                    top: Math.min(window.innerHeight - 190, onboardingRect.top + onboardingRect.height + 18),
                  }
            }
          >
            <div className="mobile-onboarding-progress">
              {onboardingSteps.map((_, index) => (
                <span className={index <= onboardingStep ? 'active' : ''} key={index} />
              ))}
            </div>
            <strong>{onboardingSteps[onboardingStep].title}</strong>
            <p>{onboardingSteps[onboardingStep].copy}</p>
            <div className="mobile-onboarding-actions">
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  window.localStorage.setItem('campusos-mobile-tour-v2-complete', 'true');
                  setOnboardingStep(null);
                }}
              >
                Skip
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  if (onboardingStep >= onboardingSteps.length - 1) {
                    window.localStorage.setItem('campusos-mobile-tour-v2-complete', 'true');
                    setOnboardingStep(null);
                  } else {
                    setOnboardingStep(onboardingStep + 1);
                  }
                }}
              >
                {onboardingStep >= onboardingSteps.length - 1 ? 'Done' : 'Next'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
