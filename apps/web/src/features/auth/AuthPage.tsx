import { useState } from 'react';
import { LiveAuthArt } from './LiveAuthArt';
import type { FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { campusApi } from '../../lib/api';
import type { Credentials, Registration, StudentProfile } from '../../lib/api';

export function AuthPage({
  onAuthenticated,
}: {
  onAuthenticated: (profile: StudentProfile) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const profile = mode === 'register'
        ? await campusApi.register({ name, email, password } satisfies Registration)
        : await campusApi.login({ email, password } satisfies Credentials);
      onAuthenticated(profile);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Your request could not be completed. Please try again.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-layout">
        <aside className="auth-story" aria-label="About CampusOS">
          <div className="auth-brand">
            <span className="brand-mark">C</span>
            <span className="brand-name">campus<span>os</span></span>
          </div>
          <span className="auth-story-kicker"><i /> A CALMER WAY TO STUDY</span>
          <h2>Make room for <em>what matters.</em></h2>
          <p className="auth-story-description">Your courses, plans, and notes in one thoughtful space—so you can focus on the next thing, not everything.</p>
          <div className="auth-story-visual" aria-hidden="true">
            <span className="auth-story-ring auth-story-ring-outer" />
            <span className="auth-story-ring auth-story-ring-middle" />
            <span className="auth-story-ring auth-story-ring-inner" />
            <span className="auth-story-beacon"><Icon name="sparkle" size={26} /></span>
            <div className="auth-story-note">
              <span className="auth-story-note-pulse" />
              <span><small>A LITTLE MORE CLARITY</small><strong>Your week, in view.</strong></span>
            </div>
          </div>
          <p className="auth-story-foot">PRIVATE BY DESIGN <span>·</span> BUILT AROUND YOU</p>
        </aside>
        <div className="auth-mobile-character" aria-hidden="true">
          <span className="auth-character-ear auth-character-ear-left" />
          <span className="auth-character-ear auth-character-ear-right" />
          <span className="auth-character-face">
            <i className="auth-character-eye auth-character-eye-left" />
            <i className="auth-character-eye auth-character-eye-right" />
            <i className="auth-character-smile" />
          </span>
          <span className="auth-character-spark"><Icon name="sparkle" size={11} /></span>
        </div>

        <LiveAuthArt />
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-form-heading" key={`auth-heading-${mode}`}>
            <p className="eyebrow">{mode === 'register' ? 'YOUR OWN ACADEMIC SPACE' : 'WELCOME BACK'}</p>
            <h1 className="page-title" id="auth-title">
              {mode === 'register' ? 'Start with a little space.' : 'Make room to focus.'}
            </h1>
            <p className="page-description">
              {mode === 'register'
                ? 'Create a private account for your courses, plans, and study notes.'
                : 'Sign in to pick up where you left off.'}
            </p>
          </div>

          {error && <div className="inline-error" role="alert">{error}</div>}

          <form className="stacked-form auth-form" key={`auth-form-${mode}`} aria-busy={pending} onSubmit={(event) => void submit(event)}>
            {mode === 'register' && (
              <label className="field">
                <span>Your name</span>
                <input
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                minLength={mode === 'register' ? 12 : 1}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {mode === 'register' && <small>Use at least 12 characters.</small>}
            </label>
            <button type="submit" className="button button-primary button-full" disabled={pending}>
              {pending ? 'One moment…' : mode === 'register' ? 'Create account' : 'Sign in'}
              <Icon name="arrow" size={16} />
            </button>
          </form>

          <p className="auth-mode-switch">
            {mode === 'register' ? 'Already have a CampusOS account?' : 'New to CampusOS?'}
            {' '}
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setMode((current) => current === 'login' ? 'register' : 'login');
                setError('');
              }}
            >
              {mode === 'register' ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </section>
      </div>
    </main>
  );
}
