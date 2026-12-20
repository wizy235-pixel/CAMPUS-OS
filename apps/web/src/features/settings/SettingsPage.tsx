import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { campusApi } from '../../lib/api';
import type { FeedbackEntry, StudentSession, UserPreferences } from '../../lib/api';

type FeedbackKind = FeedbackEntry['kind'];
type PreferenceKey = keyof Omit<UserPreferences, 'updatedAt'>;

export function SettingsPage({
  preferences,
  compactMode,
  onPreferencesChange,
  onCompactModeChange,
  profileId,
  onLogout,
}: {
  preferences: UserPreferences;
  compactMode: boolean;
  onPreferencesChange: (changes: Partial<UserPreferences>) => Promise<void>;
  onCompactModeChange: (enabled: boolean) => void;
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
        eyebrow="YOUR ACCOUNT, YOUR CHOICES"
        title="Settings"
        description="Manage reminders, accessibility, account security, and your profile visibility."
      />
      {formError && <div className="inline-error" role="alert">{formError}</div>}
      {notice && <div className="save-confirmation" role="status"><Icon name="check" size={16} /> {notice}</div>}

      <div className="settings-layout">
        <div className="settings-groups">
          <section className="surface-card settings-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="bell" size={19} /></span>
              <div><h2>Reminders</h2><p>Choose which saved academic details appear in the in-app reminder panel.</p></div>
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
            <p className="settings-footnote">These are in-app reminders based on your saved data; CampusOS does not send push notifications or email alerts.</p>
          </section>

          <section className="surface-card settings-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-royal"><Icon name="sparkle" size={19} /></span>
              <div><h2>Appearance & accessibility</h2><p>Keep the workspace comfortable to read and navigate.</p></div>
            </div>
            <div className="settings-static-row">
              <span><strong>Colour theme</strong><small>Electric Blue · Midnight Navy</small></span>
              <span className="theme-swatch"><i /><i /><i /></span>
            </div>
            <SettingToggle
              title="Compact spacing"
              description="Tighten card and list spacing on this browser."
              checked={compactMode}
              onChange={onCompactModeChange}
            />
            <SettingToggle
              title="Reduce motion"
              description="Limit nonessential transitions throughout the interface."
              checked={preferences.reducedMotion}
              onChange={(value) => void updatePreference('reducedMotion', value)}
            />
          </section>

          <section className="surface-card settings-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="profile" size={19} /></span>
              <div><h2>Profile visibility</h2><p>Control whether a limited public profile can be viewed by link.</p></div>
            </div>
            <SettingToggle
              title="Share public profile"
              description="Excludes email, student ID, grades, and private academic records."
              checked={preferences.shareProfile}
              onChange={(value) => void updatePreference('shareProfile', value)}
            />
            {preferences.shareProfile && <button type="button" className="button button-quiet" onClick={() => void copyProfileLink()}><Icon name="copy" size={15} /> Copy public profile link</button>}
          </section>

          <section className="surface-card settings-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-royal"><Icon name="lock" size={19} /></span>
              <div><h2>Password & sessions</h2><p>Change your password or sign out devices you no longer use.</p></div>
            </div>
            {passwordError && <div className="inline-error" role="alert">{passwordError}</div>}
            <form className="settings-password-form" onSubmit={(event) => void changePassword(event)}>
              <label className="field"><span>Current password</span><input type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
              <label className="field"><span>New password</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><small>At least 12 characters.</small></label>
              <label className="field"><span>Confirm new password</span><input type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
              <button type="submit" className="button button-secondary" disabled={saving}>{saving ? 'Updating…' : 'Change password'}</button>
            </form>
            <div className="settings-session-list">
              <div className="settings-subheading"><strong>Active sessions</strong><span>{sessions.length}</span></div>
              {loading ? <p className="settings-footnote">Loading sessions…</p> : sessions.length ? sessions.map((session) => (
                <div className="settings-session-row" key={session.id}>
                  <span className="session-device-icon"><Icon name="monitor" size={17} /></span>
                  <span className="session-device-copy"><strong>{session.userAgent || 'Unknown browser'}{session.current && <em>THIS DEVICE</em>}</strong><small>{session.remoteAddress || 'Address unavailable'} · Signed in {new Date(session.createdAt).toLocaleString()}</small></span>
                  <button type="button" className="button button-quiet" disabled={saving} onClick={() => void revokeSession(session)}>Sign out</button>
                </div>
              )) : <p className="settings-footnote">No active sessions found.</p>}
            </div>
          </section>

          <section className="surface-card settings-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-sage"><Icon name="message" size={19} /></span>
              <div><h2>Help & feedback</h2><p>Save a support request, report an issue, or share product feedback.</p></div>
            </div>
            <form className="settings-feedback-form" onSubmit={(event) => void submitFeedback(event)}>
              <label className="field"><span>Message type</span><select value={feedbackKind} onChange={(event) => setFeedbackKind(event.target.value as FeedbackKind)}><option value="help">Help request</option><option value="issue">Report a problem</option><option value="feedback">Product feedback</option></select></label>
              <label className="field"><span>Your message</span><textarea required minLength={10} maxLength={4000} rows={4} value={feedbackMessage} onChange={(event) => setFeedbackMessage(event.target.value)} placeholder="Tell us what happened or how we can improve CampusOS." /></label>
              <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save message'}</button>
            </form>
            <p className="settings-footnote">Messages are stored privately with your account. No external support-staff inbox is connected yet, so a saved message is not a request already delivered to a support team.</p>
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
          <span className="settings-side-art"><Icon name="moon" size={22} /></span>
          <p className="eyebrow">YOUR STUDY RHYTHM</p>
          <h2>Find a pace that feels like yours.</h2>
          <p>Your private academic workspace is stored with your CampusOS account.</p>
          <button type="button" className="button button-danger button-full" onClick={onLogout}>
            <Icon name="logout" size={16} /> Sign out of this device
          </button>
          <span className="local-only-caption">Settings sync to your account unless marked for this browser.</span>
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
      <div><strong>{title}</strong><span>{description}</span></div>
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
