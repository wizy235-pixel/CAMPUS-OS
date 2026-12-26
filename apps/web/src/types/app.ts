export const sectionIds = [
  'dashboard',
  'courses',
  'planner',
  'academic',
  'notes',
  'profile',
  'settings',
] as const;

export type MobilePlannerView = 'schedule' | 'tasks' | 'calendar' | 'study';

export type SectionId = (typeof sectionIds)[number];
export type ApiStatus = 'loading' | 'connected' | 'offline';
export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export type SearchItem = {
  id: string;
  title: string;
  detail: string;
  section: SectionId;
};

export type LocalPreferences = {
  compactMode: boolean;
};

