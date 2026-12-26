import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { campusApi } from '../../lib/api';
import type { LocationResult, PrivateDocument, ProfilePatch, StudentProfile } from '../../lib/api';
import type { SectionId } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import type { IconName } from '../../components/ui/Icon';
import './mobile-profile.css';
import { ProfileBackdrop } from './ProfileBackdrop';

type Props = {
  profile: StudentProfile; onProfileChange: (profile: ProfilePatch) => Promise<void>;
  onLogout: () => void; onNavigate: (section: SectionId) => void;
  shareProfile: boolean; onShareProfileChange: (share: boolean) => Promise<void>;
};
type Group = 'identity' | 'academics' | 'campus' | 'bio';
const fields: Record<Group, { key: keyof ProfilePatch; label: string; max: number; type?: string }[]> = {
  identity: [{ key: 'bio', label: 'About you', max: 500 }, { key: 'name', label: 'Full name', max: 80 }, { key: 'email', label: 'Email', max: 254, type: 'email' }, { key: 'studentId', label: 'Student ID', max: 40 }],
  academics: [{ key: 'university', label: 'University', max: 120 }, { key: 'program', label: 'Program', max: 120 }, { key: 'year', label: 'Study year', max: 32 }, { key: 'faculty', label: 'Faculty', max: 120 }, { key: 'department', label: 'Department', max: 120 }, { key: 'academicLevel', label: 'Academic level', max: 40 }],
  campus: [{ key: 'campus', label: 'Campus name', max: 160 }],
  bio: [{ key: 'bio', label: 'About you', max: 500 }],
};
const titles: Record<Group, string> = { identity: 'Personal details', academics: 'Academic details', campus: 'Campus', bio: 'About you' };

export function MobileProfile({ profile, onProfileChange, onLogout, onNavigate, shareProfile, onShareProfileChange }: Props) {
  const [group, setGroup] = useState<Group | null>(null);
  const [documents, setDocuments] = useState<PrivateDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [documentError, setDocumentError] = useState('');
  const [confirmKind, setConfirmKind] = useState<PrivateDocument['kind'] | null>(null);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  async function loadDocuments() {
    setDocuments(await campusApi.getDocuments());
  }
  useEffect(() => {
    let active = true;
    void campusApi.getDocuments().then((items) => { if (active) setDocuments(items); })
      .catch((error: unknown) => { if (active) setDocumentError(error instanceof Error ? error.message : 'Files could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function upload(kind: PrivateDocument['kind'], file?: File) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setDocumentError('Choose a file smaller than 10 MB.'); return; }
    setBusy(true); setDocumentError('');
    try { await campusApi.uploadDocument(kind, file); await loadDocuments(); if (kind === 'profile_picture') window.dispatchEvent(new Event('campus-profile-photo-changed')); }
    catch (error) { setDocumentError(error instanceof Error ? error.message : 'Upload failed.'); }
    finally { setBusy(false); }
  }
  async function remove(kind: PrivateDocument['kind']) {
    setBusy(true); setDocumentError('');
    try { await campusApi.deleteDocument(kind); await loadDocuments(); if (kind === 'profile_picture') window.dispatchEvent(new Event('campus-profile-photo-changed')); setConfirmKind(null); }
    catch (error) { setDocumentError(error instanceof Error ? error.message : 'Removal failed.'); }
    finally { setBusy(false); }
  }
  async function changeShare(value: boolean) {
    setSharing(true); setMessage('');
    try { await onShareProfileChange(value); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Visibility could not be updated.'); }
    finally { setSharing(false); }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(window.location.origin + '/students/' + profile.id); setCopied(true); }
    catch { setMessage('The profile link could not be copied.'); }
  }
  const photo = documents.find((item) => item.kind === 'profile_picture');
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  function edit(next: Group) { setMessage(''); setGroup(next); }
  function section(kind: Group, icon: IconName, rows: [string, string][]) {
    return <section className="mob-profile-card">
      <div className="mob-profile-heading"><span className="mob-profile-icon"><Icon name={icon} size={21} /></span>
        <h2>{titles[kind]}</h2><button type="button" className="mob-profile-edit" aria-label={'Edit ' + titles[kind]} onClick={() => edit(kind)}><Icon name="edit" size={19} /></button>
      </div>
      <dl className="mob-profile-fields">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not added'}</dd></div>)}</dl>
    </section>;
  }
  return <div className="mob-profile">
    <header className="mob-profile-title"><p>YOUR ACCOUNT</p><h1>Student profile</h1></header>
    <ProfileBackdrop profileId={profile.id}>
    <section className="mob-profile-hero">
      <div className="mob-profile-avatar">{photo ? <img src={campusApi.documentUrl('profile_picture', photo.uploadedAt)} alt="Profile photo" /> : initials}</div>
      <div className="mob-profile-name"><h2>{profile.name}</h2><p>{profile.program || 'Program not added'}</p><span>{profile.university || 'University not added'}</span></div>

    </section>
    </ProfileBackdrop>
    {message && <p className="mob-profile-notice" role="status">{message}</p>}
    {section('identity', 'profile', [['Full name', profile.name], ['Email', profile.email], ['Student ID', profile.studentId]])}
    {section('academics', 'progress', [['University', profile.university], ['Program', profile.program], ['Study year', profile.year], ['Faculty', profile.faculty], ['Department', profile.department], ['Academic level', profile.academicLevel]])}
    {section('campus', 'mapPin', [['Campus', profile.campus]])}

    <section className="mob-profile-card">
      <div className="mob-profile-heading"><span className="mob-profile-icon"><Icon name="attachment" size={21} /></span><h2>Photos & documents</h2></div>
      <p className="mob-profile-help">Private account files · up to 10 MB each</p>
      {documentError && <div className="mob-profile-notice" role="alert">{documentError} <button type="button" onClick={() => {
        setDocumentError(''); void loadDocuments().catch(() => setDocumentError('Files could not be loaded.'));
      }}>Reload files</button></div>}
      {(['profile_picture', 'student_id'] as const).map((kind) => {
        const file = documents.find((item) => item.kind === kind);
        const label = kind === 'profile_picture' ? 'Profile photo' : 'Student ID document';
        return <div className="mob-document" key={kind}>
          <div className="mob-document-info"><span className="mob-profile-icon"><Icon name={kind === 'profile_picture' ? 'profile' : 'attachment'} size={20} /></span>
            <div><strong>{label}</strong><small>{loading ? 'Loading…' : file ? file.fileName + ' · ' + Math.ceil(file.sizeBytes / 1024) + ' KB' : 'No file uploaded'}</small>
            {file && kind === 'student_id' && <small>{file.verifiedAt ? 'Verified' : 'Not verified'}</small>}</div></div>
          <div className="mob-document-actions">
            <label className="mob-profile-action"><Icon name="plus" size={17} />{file ? 'Replace' : 'Upload'}
              <input type="file" disabled={busy || loading} accept={kind === 'profile_picture' ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'}
                aria-label={(file ? 'Replace ' : 'Upload ') + label} onChange={(event) => { void upload(kind, event.target.files?.[0]); event.target.value = ''; }} />
            </label>
            {file && <button type="button" className="mob-profile-edit" disabled={busy} aria-label={'Remove ' + label} onClick={() => setConfirmKind(kind)}><Icon name="trash" size={18} /></button>}
          </div>
          {confirmKind === kind && <div className="mob-document-confirm"><p>Remove this private file permanently?</p>
            <button type="button" onClick={() => setConfirmKind(null)} disabled={busy}>Cancel</button>
            <button type="button" onClick={() => void remove(kind)} disabled={busy}>Remove</button></div>}
        </div>;
      })}
      <p className="mob-profile-help">{busy ? 'Updating files…' : 'Student ID uploads remain unverified.'}</p>
    </section>
    <section className="mob-profile-card">
      <div className="mob-profile-heading"><span className="mob-profile-icon"><Icon name="profile" size={21} /></span><h2>Visibility</h2></div>
      <label className="mob-share"><span><strong>Public profile</strong><small>Excludes email, student ID and academic records.</small></span>
        <input type="checkbox" checked={shareProfile} disabled={sharing} onChange={(event) => void changeShare(event.target.checked)} /></label>
      {shareProfile && <button type="button" className="mob-profile-action" onClick={() => void copyLink()}><Icon name="copy" size={17} />{copied ? 'Link copied' : 'Copy profile link'}</button>}
    </section>
    <section className="mob-profile-card">
      <div className="mob-profile-heading"><span className="mob-profile-icon"><Icon name="settings" size={21} /></span><h2>Account</h2></div>
      <button type="button" className="mob-account-link" onClick={() => onNavigate('settings')}><Icon name="settings" size={19} /> Settings <Icon name="chevronRight" size={18} /></button>
      <button type="button" className="mob-account-link" onClick={onLogout}><Icon name="logout" size={19} /> Sign out</button>
    </section>
    {group && <ProfileEditor key={group} group={group} profile={profile} onClose={() => setGroup(null)} onSave={async (patch) => {
      await onProfileChange(patch); setGroup(null); setMessage('Profile updated.');
    }} />}
  </div>;
}

function ProfileEditor({ group, profile, onClose, onSave }: {
  group: Group; profile: StudentProfile; onClose: () => void; onSave: (patch: ProfilePatch) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields[group].map(({ key }) => [key, String(profile[key] ?? '')])));
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    profile.campusLatitude != null && profile.campusLongitude != null ? { latitude: profile.campusLatitude, longitude: profile.campusLongitude } : null);
  const [results, setResults] = useState<LocationResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    const previous = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = previous; };
  }, []);
  async function search() {
    if ((values.campus ?? '').trim().length < 3) { setError('Enter at least three characters to search.'); return; }
    setSearching(true); setError(''); setResults([]);
    try { setResults(await campusApi.searchLocations(values.campus)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Campus search failed.'); }
    finally { setSearching(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const patch = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()])) as ProfilePatch;
    if (group === 'campus') {
      patch.campusLatitude = coordinates?.latitude ?? null;
      patch.campusLongitude = coordinates?.longitude ?? null;
    }
    try { await onSave(patch); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Profile could not be saved.'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="mob-profile-dialog" aria-labelledby="mob-profile-editor-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="mob-profile-sheet">
      <div className="mob-profile-heading"><h2 id="mob-profile-editor-title">Edit {titles[group].toLowerCase()}</h2>
        <button type="button" className="mob-profile-edit" aria-label="Close editor" disabled={busy} onClick={onClose}><Icon name="close" size={20} /></button></div>
      {error && <p role="alert">{error}</p>}
      <form className="mob-profile-form" onSubmit={(event) => void submit(event)}>
        {fields[group].map(({ key, label, max, type }) => <label key={key}>{label}
          {key === 'bio' ? <textarea maxLength={max} rows={5} value={values[key]} onChange={(event) => setValues({ ...values, [key]: event.target.value })} /> :
            <input required={key === 'name' || key === 'email'} minLength={key === 'name' ? 2 : undefined} type={type ?? 'text'} maxLength={max} value={values[key]}
              onChange={(event) => { setValues({ ...values, [key]: event.target.value }); if (key === 'campus') { setCoordinates(null); setResults([]); } }} />}
        </label>)}
        {group === 'campus' && <>
          <button type="button" className="mob-profile-action" disabled={searching} onClick={() => void search()}><Icon name="search" size={18} />{searching ? 'Searching…' : 'Find campus'}</button>
          <small>Search sends your campus name to OpenStreetMap.</small>
          {results.map((result) => <button type="button" className="mob-profile-action" key={result.latitude + ',' + result.longitude}
            onClick={() => { setValues({ campus: result.displayName.slice(0, 160) }); setCoordinates(result); setResults([]); }}>
            <Icon name="mapPin" size={18} />{result.displayName}</button>)}
        </>}
        <button type="submit" className="mob-profile-save" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </div>
  </dialog>;
}
