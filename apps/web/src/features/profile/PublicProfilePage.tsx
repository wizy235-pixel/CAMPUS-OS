import { useEffect, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { campusApi } from '../../lib/api';
import type { PublicStudentProfile } from '../../lib/api';

export function PublicProfilePage({ studentId }: { studentId: string }) {
  const [profile, setProfile] = useState<PublicStudentProfile | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void campusApi.getPublicProfile(studentId).then((result) => {
      if (active) setProfile(result);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'This profile is unavailable.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [studentId]);

  if (loading) {
    return <main className="public-profile-page"><div className="surface-card public-profile-card" role="status">Loading shared profile…</div></main>;
  }
  if (!profile) {
    return (
      <main className="public-profile-page">
        <section className="surface-card public-profile-card">
          <div className="public-profile-brand"><span className="brand-mark">C</span><strong>CampusOS</strong></div>
          <span className="empty-panel-icon"><Icon name="profile" size={22} /></span>
          <h1>Profile unavailable</h1>
          <p>{error || 'This student has not enabled public profile sharing.'}</p>
          <a className="button button-primary" href="/">Open CampusOS</a>
        </section>
      </main>
    );
  }

  const details = [profile.faculty, profile.department, profile.academicLevel].filter(Boolean);
  return (
    <main className="public-profile-page">
      <section className="surface-card public-profile-card">
        <div className="public-profile-brand"><span className="brand-mark">C</span><strong>CampusOS</strong><span>STUDENT PROFILE</span></div>
        <div className="public-profile-avatar" aria-hidden="true">{profile.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div>
        <p className="eyebrow">SHARED STUDENT PROFILE</p>
        <h1>{profile.name}</h1>
        <p className="public-profile-program">{profile.program || 'Student'}{profile.year ? ` · ${profile.year}` : ''}</p>
        <p className="public-profile-university">{profile.university || profile.campus || 'University not listed'}</p>
        {details.length > 0 && <p className="public-profile-details">{details.join(' · ')}</p>}
        {profile.bio && <blockquote>{profile.bio}</blockquote>}
        <p className="public-profile-privacy">Shared by the student. Contact details, student ID, grades, and private academic records are not included.</p>
        <a className="text-link" href="/">CampusOS <Icon name="arrow" size={14} /></a>
      </section>
    </main>
  );
}
