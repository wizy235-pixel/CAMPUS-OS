import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Copy,
  GraduationCap,
  House,
  LayoutDashboard,
  LogOut,
  LockKeyhole,
  Menu,
  Moon,
  MapPin,
  MessageSquareText,
  Monitor,
  NotebookText,
  Paperclip,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type IconName =
  | 'dashboard'
  | 'home'
  | 'courses'
  | 'assignments'
  | 'timetable'
  | 'notes'
  | 'calendar'
  | 'profile'
  | 'settings'
  | 'search'
  | 'menu'
  | 'close'
  | 'plus'
  | 'arrow'
  | 'clock'
  | 'chevronLeft'
  | 'chevronRight'
  | 'check'
  | 'trash'
  | 'sparkle'
  | 'sun'
  | 'moon'
  | 'bell'
  | 'edit'
  | 'logout'
  | 'panelClose'
  | 'panelOpen'
  | 'progress'
  | 'mapPin'
  | 'copy'
  | 'lock'
  | 'monitor'
  | 'message'
  | 'attachment';

const icons: Record<IconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  home: House,
  courses: BookOpen,
  assignments: ClipboardList,
  timetable: CalendarClock,
  notes: NotebookText,
  calendar: CalendarDays,
  profile: UserRound,
  settings: Settings2,
  search: Search,
  menu: Menu,
  close: X,
  plus: Plus,
  arrow: ArrowUpRight,
  clock: Clock3,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  check: Check,
  trash: Trash2,
  sparkle: Sparkles,
  sun: Sun,
  moon: Moon,
  bell: Bell,
  edit: Pencil,
  logout: LogOut,
  panelClose: PanelLeftClose,
  panelOpen: PanelLeftOpen,
  progress: GraduationCap,
  mapPin: MapPin,
  copy: Copy,
  lock: LockKeyhole,
  monitor: Monitor,
  message: MessageSquareText,
  attachment: Paperclip,
};

export function Icon({
  name,
  size = 18,
}: {
  name: IconName;
  size?: number;
}) {
  const LucideIcon = icons[name];

  return (
    <LucideIcon
      className="campus-icon"
      aria-hidden="true"
      focusable="false"
      size={size}
      strokeWidth={1.8}
    />
  );
}
