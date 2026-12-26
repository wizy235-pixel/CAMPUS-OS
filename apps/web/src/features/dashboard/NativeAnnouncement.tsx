import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import './native-announcement.css';

export function NativeAnnouncement() {
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem('campus-native-announcement-v1') === 'dismissed'; }
    catch { return false; }
  });
  if (dismissed) return null;
  function dismiss() {
    setDismissed(true);
    try { localStorage.setItem('campus-native-announcement-v1', 'dismissed'); } catch { /* Session dismissal still works. */ }
  }
  return <aside className="native-announcement" aria-label="Campus OS Android announcement">
    <div className="native-art" aria-hidden="true">
      <span className="native-orbit native-orbit-one" /><span className="native-orbit native-orbit-two" />
      <span className="native-phone"><i /><b><Icon name="sparkle" size={23} /></b></span>
    </div>
    <div className="native-copy">
      <span className="native-kicker"><i /> IN DEVELOPMENT</span>
      <h2>Campus OS is going native</h2>
      <p>Our fully native Android app is in the works, with a fresh mobile experience and study reminders. Your web workspace stays available.</p>
    </div>
    <button type="button" className="native-dismiss" onClick={dismiss} aria-label="Dismiss Android announcement"><Icon name="close" size={18} /></button>
  </aside>;
}
