import { useState } from 'react';
import type { UserPreferences } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import type { IconName } from '../../components/ui/Icon';
import './mobile-settings.css';

type Theme = 'system' | 'light' | 'dark';
type Reminder = 'assignmentNotifications' | 'timetableNotifications' | 'accountNotifications';
type Props = {
  preferences: UserPreferences; onPreferencesChange: (changes: Partial<UserPreferences>) => Promise<void>;
  themeMode: Theme; onThemeModeChange: (mode: Theme) => void; onLogout: () => void;
};

function WhatsAppIcon() {
  return <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3 20.5l1.4-4.8A8.5 8.5 0 1 1 20.5 11.6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
    <path d="M8.1 7.3c.4-.3 1-.2 1.2.3l1 2c.2.4.1.7-.3 1.1l-.6.6c.8 1.7 2 2.8 3.7 3.5l.7-.8c.3-.4.7-.5 1.1-.3l2 1c.4.2.5.7.3 1.1-.5 1-1.4 1.6-2.5 1.4-3.9-.7-7.5-4-8.1-7.6-.2-1 .4-1.9 1.5-2.3Z" fill="currentColor"/>
  </svg>;
}

export function MobileSettings({ preferences, onPreferencesChange, themeMode, onThemeModeChange, onLogout }: Props) {
  const [saving, setSaving] = useState<Reminder | 'motion' | null>(null);
  const [error, setError] = useState('');
  async function toggle(key: Reminder | 'motion', value: boolean) {
    setSaving(key); setError('');
    try { await onPreferencesChange(key === 'motion' ? { reducedMotion: value } : { [key]: value }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Preference could not be saved.'); }
    finally { setSaving(null); }
  }
  const reminders: { key: Reminder; title: string; icon: IconName }[] = [
    { key: 'assignmentNotifications', title: 'Assignments', icon: 'assignments' },
    { key: 'timetableNotifications', title: 'Classes', icon: 'timetable' },
    { key: 'accountNotifications', title: 'Profile setup', icon: 'profile' },
  ];
  return <div className="phone-settings">
    <header><p>YOUR WORKSPACE</p><h1>Settings</h1></header>
    {error && <p className="ps-error" role="alert">{error}</p>}
    <details className="ps-card">
      <summary className="ps-heading"><span className="ps-icon"><Icon name="sparkle" size={22} /></span><h2>Appearance</h2><span className="ps-chevron"><Icon name="chevronRight" size={19} /></span></summary>
      <div className="ps-themes" role="group" aria-label="Color theme">
        {([{ id: 'system', title: 'System', icon: 'monitor' }, { id: 'light', title: 'Light', icon: 'sun' }, { id: 'dark', title: 'Midnight', icon: 'moon' }] as const).map((theme) =>
          <button type="button" key={theme.id} aria-pressed={themeMode === theme.id} onClick={() => onThemeModeChange(theme.id)}>
            <span className={'ps-preview ps-preview-' + theme.id}><Icon name={theme.icon} size={22} /></span>{theme.title}
          </button>)}
      </div>
      <div className="ps-row"><span className="ps-icon"><Icon name="sparkle" size={19} /></span><strong>Reduce motion</strong>
        <input type="checkbox" role="switch" aria-label="Reduce motion" checked={preferences.reducedMotion} disabled={saving !== null} onChange={(e) => void toggle('motion', e.target.checked)} /></div>
    </details>
    <details className="ps-card">
      <summary className="ps-heading"><span className="ps-icon"><Icon name="bell" size={22} /></span><h2>Reminders</h2><span className="ps-chevron"><Icon name="chevronRight" size={19} /></span></summary>
      <p className="ps-help">Shown in your in-app reminder panel.</p>
      {reminders.map(({ key, title, icon }) => <div className="ps-row" key={key}>
        <span className="ps-icon"><Icon name={icon} size={19} /></span><strong>{title}</strong>
        <input type="checkbox" role="switch" aria-label={title + ' reminders'} checked={preferences[key]} disabled={saving !== null} onChange={(e) => void toggle(key, e.target.checked)} />
      </div>)}
    </details>
    <details className="ps-card">
      <summary className="ps-heading"><span className="ps-icon"><Icon name="profile" size={22} /></span><h2>Account</h2><span className="ps-chevron"><Icon name="chevronRight" size={19} /></span></summary>
      <button className="ps-row ps-button" type="button" onClick={onLogout}><span className="ps-icon"><Icon name="logout" size={19} /></span><strong>Sign out</strong><Icon name="chevronRight" size={18} /></button>
    </details>
    <details className="ps-card">
      <summary className="ps-heading"><span className="ps-icon ps-whatsapp"><WhatsAppIcon /></span><h2>Contact</h2><span className="ps-chevron"><Icon name="chevronRight" size={19} /></span></summary>
      <p className="ps-help">Report an issue or share an idea on WhatsApp.</p>
      <a className="ps-contact" href="https://wa.me/2349167673342?text=Hello%20Campus%20OS%2C%20I%20would%20like%20to%20report%20an%20issue." target="_blank" rel="noreferrer">
        <WhatsAppIcon /> Open WhatsApp <Icon name="arrow" size={17} />
      </a>
    </details>
  </div>;
}
