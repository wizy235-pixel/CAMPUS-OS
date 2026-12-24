import { useEffect, useState, useSyncExternalStore } from 'react';
import { MobileSettings } from './MobileSettings';
import type { FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { InfoPopover } from '../../components/ui/InfoPopover';
import { campusApi } from '../../lib/api';
import type { FeedbackEntry, StudentSession, UserPreferences } from '../../lib/api';

type FeedbackKind = FeedbackEntry['kind'];
type PreferenceKey = keyof Omit<UserPreferences, 'updatedAt'>;
type ThemeMode = 'system' | 'light' | 'dark';

function DesktopSettingsPage({
  preferences,
  onPreferencesChange,
  themeMode,
  onThemeModeChange,
  profileId,
  onLogout,
}: {
  preferences: UserPreferences;
  onPreferencesChange: (changes: Partial<UserPreferences>) => Promise<void>;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  profileId: string;
  onLogout: () => void;
}) {
  const [sessions, setSessions] = useState<StudentSession[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [feedbackKind, setFeedbackKind] = useState<FeedbackKind>('help');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function refreshAccountData() {
    const [nextSessions, nextFeedback] = await Promise.all([
      campusApi.getSessions(),
      campusApi.getFeedback(),
    ]);
    setSessions(nextSessions);
    setFeedback(nextFeedback);
  }

  useEffect(() => {
    let active = true;
    void Promise.all([campusApi.getSessions(), campusApi.getFeedback()]).then(([nextSessions, nextFeedback]) => {
      if (!active) return;
      setSessions(nextSessions);
      setFeedback(nextFeedback);
    }).catch((loadError: unknown) => {
      if (active) setFormError(loadError instanceof Error ? loadError.message : 'Account settings could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function updatePreference(key: PreferenceKey, value: boolean) {
    setFormError('');
    setNotice('');
    try {
      await onPreferencesChange({ [key]: value });
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Your preference could not be saved.');
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    setNotice('');
    if (newPassword.length < 12) {
      setPasswordError('Use at least 12 characters for your new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await campusApi.updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password changed. Other active sessions were signed out.');
      await refreshAccountData();
    } catch (changeError) {
      setPasswordError(changeError instanceof Error ? changeError.message : 'Password could not be changed.');
    } finally {
      setSaving(false);
    }
  }

  async function revokeSession(session: StudentSession) {
    const message = session.current
      ? 'Sign out this device now?'
      : 'Sign out this device?';
    if (!window.confirm(message)) return;
    setSaving(true);
    setFormError('');
    try {
      const result = await campusApi.revokeSession(session.id);
      if (result.currentSession) {
        onLogout();
        return;
      }
      await refreshAccountData();
      setNotice('The selected session was signed out.');
    } catch (revokeError) {
      setFormError(revokeError instanceof Error ? revokeError.message : 'The session could not be revoked.');
    } finally {
      setSaving(false);
    }
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await campusApi.submitFeedback(feedbackKind, feedbackMessage.trim());
      setFeedbackMessage('');
      await refreshAccountData();
      setNotice('Your message was saved to your account.');
    } catch (submitError) {
      setFormError(submitError instanceof Error ? submitError.message : 'Your message could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function copyProfileLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/students/${profileId}`);
      setNotice('Public profile link copied.');
      setFormError('');
    } catch (copyError) {
      setFormError(copyError instanceof Error ? copyError.message : 'The profile link could not be copied.');
    }
  }

  return (
    <div className="page-stack settings-page">
      <PageHeader
        eyebrow="ACCOUNT CONTROL"
        title="Settings"
        description="A clear, considered place to manage your CampusOS account."
        action={
          <span className="settings-private-badge">
            <Icon name="lock" size={14} />
            Private workspace
          </span>
        }
      />
      {formError && <div className="inline-error" role="alert">{formError}</div>}
      {notice && <div className="save-confirmation" role="status"><Icon name="check" size={16} /> {notice}</div>}

      <nav className="settings-jump-nav" aria-label="Settings sections">
        <a href="#settings-display"><Icon name="sun" size={15} /> Display</a>
        <a href="#settings-reminders"><Icon name="bell" size={15} /> Reminders</a>
        <a href="#settings-privacy"><Icon name="profile" size={15} /> Privacy</a>
        <a href="#settings-security"><Icon name="lock" size={15} /> Security</a>
        <a href="#settings-support"><Icon name="message" size={15} /> Help & feedback</a>
      </nav>

      <div className="settings-layout">
        <div className="settings-groups">
          <section id="settings-display" className="surface-card settings-card settings-section-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="sun" size={19} /></span>
              <div className="settings-heading-copy">
                <span className="settings-section-kicker">YOUR VIEW</span>
                <h2>Theme</h2>
                <p>Choose a comfortable look for your workspace.</p>
              </div>
            </div>
            <div className="theme-mode-options" role="group" aria-label="Color theme">
              {([
                { id: 'system', label: 'System', icon: 'monitor' },
                { id: 'light', label: 'Light', icon: 'sun' },
                { id: 'dark', label: 'Dark', icon: 'moon' },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={themeMode === option.id}
                  className={`theme-mode-option ${themeMode === option.id ? 'theme-mode-option-active' : ''}`}
                  onClick={() => onThemeModeChange(option.id)}
                >
                  <Icon name={option.icon} size={17} />
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
            <p className="settings-footnote">
              Theme is saved on this device.
              <InfoPopover label="About theme selection" title="Theme selection">
                System follows your device appearance setting. Light and Dark stay selected on this device until you change them.
              </InfoPopover>
            </p>
          </section>

          <section id="settings-reminders" className="surface-card settings-card settings-section-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="bell" size={19} /></span>
              <div className="settings-heading-copy">
                <span className="settings-section-kicker">STAY IN THE LOOP</span>
                <h2>Reminders</h2>
                <p>Choose what appears in your in-app reminder panel.</p>
              </div>
              <span className="settings-section-tag">IN-APP</span>
            </div>
            <SettingToggle
              title="Assignment reminders"
              description="Show upcoming incomplete assignments in the reminder panel."
              checked={preferences.assignmentNotifications}
              onChange={(value) => void updatePreference('assignmentNotifications', value)}
            />
            <SettingToggle
              title="Timetable reminders"
              description="Show today’s saved class schedule in the reminder panel."
              checked={preferences.timetableNotifications}
              onChange={(value) => void updatePreference('timetableNotifications', value)}
            />
            <SettingToggle
              title="Account setup notices"
              description="Show a reminder when key profile details are missing."
              checked={preferences.accountNotifications}
              onChange={(value) => void updatePreference('accountNotifications', value)}
            />
            <p className="settings-footnote">
              Saved-data reminders
              <InfoPopover
                label="About reminder delivery"
                title="Reminder delivery"
              >
                These are in-app reminders based on your saved data. CampusOS does not send push notifications or email alerts.
              </InfoPopover>
            </p>
          </section>

          <section id="settings-privacy" className="surface-card settings-card settings-section-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="profile" size={19} /></span>
              <div className="settings-heading-copy">
                <span className="settings-section-kicker">YOUR PROFILE</span>
                <h2>Profile visibility</h2>
                <p>Choose whether a limited profile can be viewed by link.</p>
              </div>
              <span className={`settings-section-tag ${preferences.shareProfile ? 'settings-tag-shared' : ''}`}>
                {preferences.shareProfile ? 'SHARED' : 'PRIVATE'}
              </span>
            </div>
            <SettingToggle
              title="Share public profile"
              description="Excludes email, student ID, grades, and private academic records."
              checked={preferences.shareProfile}
              onChange={(value) => void updatePreference('shareProfile', value)}
            />
            {preferences.shareProfile && (
              <button type="button" className="button button-quiet settings-copy-link" onClick={() => void copyProfileLink()}>
                <Icon name="copy" size={15} /> Copy public profile link
              </button>
            )}
          </section>

          <section id="settings-security" className="surface-card settings-card settings-section-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-royal"><Icon name="lock" size={19} /></span>
              <div className="settings-heading-copy">
                <span className="settings-section-kicker">ACCOUNT SECURITY</span>
                <h2>Password & sessions</h2>
                <p>Keep your password current and review signed-in devices.</p>
              </div>
            </div>
            {passwordError && <div className="inline-error" role="alert">{passwordError}</div>}
            <div className="settings-security-grid">
              <form className="settings-password-form" onSubmit={(event) => void changePassword(event)}>
                <label className="field"><span>Current password</span><input type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
                <label className="field"><span>New password</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small>At least 12 characters.</small></label>
                <label className="field"><span>Confirm new password</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
                <button type="submit" className="button button-secondary" disabled={saving}>{saving ? 'Updating…' : 'Change password'}</button>
              </form>
              <div className="settings-session-list">
                <div className="settings-subheading"><strong>Active sessions</strong><span>{loading ? '…' : sessions.length}</span></div>
                {loading ? <p className="settings-footnote">Loading signed-in devices…</p> : sessions.length ? sessions.map((session) => (
                  <div className="settings-session-row" key={session.id}>
                    <span className="session-device-icon"><Icon name="monitor" size={17} /></span>
                    <span className="session-device-copy"><strong>{session.userAgent || 'Unknown browser'}{session.current && <em>THIS DEVICE</em>}</strong><small>{session.remoteAddress || 'Address unavailable'} · Signed in {new Date(session.createdAt).toLocaleString()}</small></span>
                    <button type="button" className="button button-quiet" disabled={saving} onClick={() => void revokeSession(session)} aria-label={`Sign out ${session.current ? 'this device' : 'session'}`}>Sign out</button>
                  </div>
                )) : <p className="settings-footnote">No active sessions found.</p>}
              </div>
            </div>
          </section>

          <section id="settings-support" className="surface-card settings-card settings-section-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-sage"><Icon name="message" size={19} /></span>
              <div className="settings-heading-copy">
                <span className="settings-section-kicker">WE’RE LISTENING</span>
                <h2>Help & feedback</h2>
                <p>Leave a note for your own records or share product feedback.</p>
              </div>
            </div>
            <form className="settings-feedback-form" onSubmit={(event) => void submitFeedback(event)}>
              <label className="field"><span>Message type</span><select value={feedbackKind} onChange={(event) => setFeedbackKind(event.target.value as FeedbackKind)}><option value="help">Help request</option><option value="issue">Report a problem</option><option value="feedback">Product feedback</option></select></label>
              <label className="field"><span>Your message</span><textarea required minLength={10} maxLength={4000} rows={4} value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} placeholder="Tell us what happened or how we can improve CampusOS." /></label>
              <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save message'}</button>
            </form>
            <p className="settings-footnote">
              Privacy and delivery
              <InfoPopover
                label="About saved support messages"
                title="Saved support messages"
              >
                Messages are stored privately with your account. No external support inbox is connected, so this is not a request already delivered to staff.
              </InfoPopover>
            </p>
            {feedback.length > 0 && (
              <div className="settings-feedback-history">
                <strong>Your saved messages</strong>
                {feedback.slice(0, 3).map((entry) => (
                  <div key={entry.id}><span>{entry.kind}</span><p>{entry.message}</p><small>{new Date(entry.createdAt).toLocaleString()}</small></div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="surface-card settings-side-card">
          <div className="settings-side-top">
            <span className="settings-side-art"><Icon name="lock" size={20} /></span>
            <span className="settings-account-state"><i /> ACCOUNT ACTIVE</span>
          </div>
          <p className="eyebrow">YOUR CAMPUSOS ACCOUNT</p>
          <h2>Thoughtful control, without the noise.</h2>
          <p>Your academic workspace and preferences stay connected to your account.</p>
          <div className="settings-account-summary">
            <div><span>Reminders enabled</span><strong>{Number(preferences.assignmentNotifications) + Number(preferences.timetableNotifications) + Number(preferences.accountNotifications)} <small>of 3</small></strong></div>
            <div><span>Active sessions</span><strong>{loading ? '…' : sessions.length}</strong></div>
            <div><span>Profile visibility</span><strong>{preferences.shareProfile ? 'Shared' : 'Private'}</strong></div>
          </div>
          <button type="button" className="button button-danger button-full" onClick={onLogout}>
            <Icon name="logout" size={16} /> Sign out of this device
          </button>
          <span className="local-only-caption">You can sign back in to continue where you left off.</span>
        </aside>
      </div>
    </div>
  );
}

function SettingToggle({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-row-copy">
        <strong>{title}</strong>
        <InfoPopover label={`More about ${title.toLowerCase()}`} title={title}>{description}</InfoPopover>
        <span className="setting-row-description">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        className={`toggle-switch ${checked ? 'toggle-switch-on' : ''}`}
        onClick={() => onChange(!checked)}
      ><span /></button>
    </div>
  );
}

type SettingsProps = Parameters<typeof DesktopSettingsPage>[0];
function subscribeMobile(callback: () => void) {
  const media = window.matchMedia('(max-width: 720px)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function mobileSnapshot() { return window.matchMedia('(max-width: 720px)').matches; }
function desktopSnapshot() { return false; }
export function SettingsPage(props: SettingsProps) {
  const mobile = useSyncExternalStore(subscribeMobile, mobileSnapshot, desktopSnapshot);
  return mobile ? <MobileSettings {...props} /> : <DesktopSettingsPage {...props} />;
}
