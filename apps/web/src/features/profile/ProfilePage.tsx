import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MobileProfile } from './MobileProfile';
import type { FormEvent } from 'react';
import type { ProfilePatch, StudentProfile } from '../../lib/api';
import type { SectionId } from '../../types/app';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { InfoPopover } from '../../components/ui/InfoPopover';
import { campusApi } from '../../lib/api';
import type { LocationResult, PrivateDocument } from '../../lib/api';

function DesktopProfilePage({
  profile,
  onProfileChange,
  onLogout,
  onNavigate,
  shareProfile,
  onShareProfileChange,
}: {
  profile: StudentProfile;
  onProfileChange: (profile: ProfilePatch) => Promise<void>;
  onLogout: () => void;
  onNavigate: (section: SectionId) => void;
  shareProfile: boolean;
  onShareProfileChange: (share: boolean) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [campusSearch, setCampusSearch] = useState(profile.campus);
  const [campusResults, setCampusResults] = useState<LocationResult[]>([]);
  const [campusSearchError, setCampusSearchError] = useState('');
  const [searchingCampus, setSearchingCampus] = useState(false);
  const [campusLocation, setCampusLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [campusLocationStatus, setCampusLocationStatus] = useState('');
  const [documents, setDocuments] = useState<PrivateDocument[]>([]);
  const [documentError, setDocumentError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [shareError, setShareError] = useState('');
  const [copied, setCopied] = useState(false);
  const studentIdFileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void campusApi.getDocuments().then((items) => {
      if (active) setDocuments(items);
    }).catch((loadError: unknown) => {
      if (active) setDocumentError(loadError instanceof Error ? loadError.message : 'Private documents could not be loaded.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const query = campusSearch.trim();
    if (query.length < 3 || !editing || (draft.campusLatitude !== null && draft.campusLongitude !== null)) {
      setCampusResults([]);
      setSearchingCampus(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchingCampus(true);
      setCampusSearchError('');
      void campusApi.searchLocations(query, campusLocation ?? undefined).then((results) => {
        if (active) setCampusResults(results);
      }).catch((searchError: unknown) => {
        if (active) setCampusSearchError(searchError instanceof Error ? searchError.message : 'Campus search is unavailable.');
      }).finally(() => {
        if (active) setSearchingCampus(false);
      });
    }, 450);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [campusSearch, campusLocation, draft.campusLatitude, draft.campusLongitude, editing]);

  function useCurrentLocation() {
    setCampusLocationStatus('');
    setCampusSearchError('');
    if (!navigator.geolocation) {
      setCampusLocationStatus('Location is not available in this browser. You can still search by name.');
      return;
    }

    setCampusLocationStatus('Waiting for location permission…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCampusLocation({ latitude: coords.latitude, longitude: coords.longitude });
        setCampusLocationStatus('Nearby university search is on. Your location is not saved to your profile.');
      },
      (locationError) => {
        setCampusLocation(null);
        setCampusLocationStatus(
          locationError.code === locationError.PERMISSION_DENIED
            ? 'Location permission was not granted. You can still search by name.'
            : locationError.code === locationError.TIMEOUT
              ? 'Location lookup timed out. Try again or search by name.'
              : 'Could not get your location. Try again or search by name.',
        );
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 12_000 },
    );
  }

  function startEditing() {
    setDraft(profile);
    setSaved(false);
    setError('');
    setCampusSearch(profile.campus);
    setEditing(true);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.name.trim().length < 2) {
      setError('Enter a name with at least two characters.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onProfileChange({
        name: draft.name.trim(),
        email: draft.email.trim(),
        studentId: draft.studentId.trim(),
        university: draft.university.trim(),
        program: draft.program.trim(),
        year: draft.year.trim(),
        bio: draft.bio.trim(),
        faculty: draft.faculty.trim(),
        department: draft.department.trim(),
        academicLevel: draft.academicLevel.trim(),
        campus: draft.campus.trim(),
        campusLatitude: draft.campusLatitude,
        campusLongitude: draft.campusLongitude,
      });
      setEditing(false);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Profile could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const initials = profile.name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const profilePicture = documents.find((document) => document.kind === 'profile_picture');
  const studentIdDocument = documents.find((document) => document.kind === 'student_id');
  const campusMapUrl = profile.campusLatitude !== null && profile.campusLongitude !== null
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${profile.campusLongitude - 0.015}%2C${profile.campusLatitude - 0.01}%2C${profile.campusLongitude + 0.015}%2C${profile.campusLatitude + 0.01}&layer=mapnik&marker=${profile.campusLatitude}%2C${profile.campusLongitude}`
    : null;

  async function handleUpload(kind: PrivateDocument['kind'], file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setDocumentError('');
    try {
      await campusApi.uploadDocument(kind, file);
      if (kind === 'profile_picture') window.dispatchEvent(new Event('campus-profile-photo-changed'));
      setDocuments(await campusApi.getDocuments());
    } catch (uploadError) {
      setDocumentError(uploadError instanceof Error ? uploadError.message : 'The private document could not be uploaded.');
    } finally {
      setUploading(false);
    }
  }

  async function removeDocument(kind: PrivateDocument['kind']) {
    if (!window.confirm('Permanently remove this private file from your account?')) return;
    setDocumentError('');
    try {
      await campusApi.deleteDocument(kind);
      if (kind === 'profile_picture') window.dispatchEvent(new Event('campus-profile-photo-changed'));
      setDocuments(await campusApi.getDocuments());
    } catch (removeError) {
      setDocumentError(removeError instanceof Error ? removeError.message : 'The private document could not be removed.');
    }
  }

  async function copyPublicLink() {
    setShareError('');
    setCopied(false);
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/students/${profile.id}`);
      setCopied(true);
    } catch (copyError) {
      setShareError(copyError instanceof Error ? copyError.message : 'The public profile link could not be copied.');
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="THE PERSON BEHIND THE PLAN"
        title="Student Profile"
        description="A small space to keep your student details and intentions together."
        action={!editing && (
          <button type="button" className="button button-secondary" onClick={startEditing}>
            <Icon name="edit" size={16} />
            Edit profile
          </button>
        )}
      />
      {error && <div className="inline-error" role="alert">{error}</div>}
      {saved && <div className="save-confirmation" role="status"><Icon name="check" size={16} /> Profile updated.</div>}

      <div className="profile-layout">
        <section className="surface-card profile-card">
          <div className="profile-cover">
            <span className="profile-cover-orbit" />
            <span className="profile-cover-orbit profile-cover-orbit-two" />
          </div>
          <div className="profile-main">
            <div className="profile-avatar">
              {profilePicture
                ? <img src={campusApi.documentUrl('profile_picture', profilePicture.uploadedAt)} alt={`${profile.name}'s profile`} />
                : initials}
            </div>
            {!editing ? (
              <>
                <span className="profile-account-tag">CAMPUSOS ACCOUNT</span>
                <h2>{profile.name}</h2>
                <p className="profile-program">{profile.program || 'Add your program details'}</p>
                <p className="profile-university">{profile.university || 'Add your university'}</p>
                {(profile.faculty || profile.department || profile.academicLevel) && (
                  <p className="profile-academic-details">
                    {[profile.faculty, profile.department, profile.academicLevel].filter(Boolean).join(' · ')}
                  </p>
                )}
                {profile.bio && <p className="profile-bio">{profile.bio}</p>}
                <div className="profile-facts">
                  <div><span>Student ID</span><strong>{profile.studentId || 'Not added'}</strong></div>
                  <div><span>Study year</span><strong>{profile.year || 'Not added'}</strong></div>
                  <div><span>Email</span><strong>{profile.email}</strong></div>
                </div>
                <section className="profile-campus-section">
                  <div className="profile-subheading"><Icon name="mapPin" size={16} /><strong>Campus</strong></div>
                  <p>{profile.campus || 'No campus selected'}</p>
                  {campusMapUrl && (
                    <>
                      <iframe title={`Map of ${profile.campus}`} src={campusMapUrl} loading="lazy" referrerPolicy="no-referrer" />
                      <small>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
                    </>
                  )}
                </section>
              </>
            ) : (
              <form className="profile-edit-form" onSubmit={(event) => void saveProfile(event)}>
                <p className="eyebrow">EDIT YOUR PROFILE</p>
                <div className="profile-form-grid">
                  <label className="field">
                    <span>Full name</span>
                    <input required minLength={2} maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Email address</span>
                    <input required type="email" maxLength={254} value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} />
                  </label>
                  <div className="field profile-student-id-field">
                    <label htmlFor="student-id">Student ID</label>
                    <div className="profile-student-id-control">
                      <input id="student-id" maxLength={40} value={draft.studentId} onChange={(event) => setDraft({ ...draft, studentId: event.target.value })} />
                      <button
                        type="button"
                        className="icon-button profile-attachment-button"
                        aria-label="Attach student ID document"
                        title="Attach a private student ID document"
                        disabled={uploading}
                        onClick={() => studentIdFileInput.current?.click()}
                      >
                        <Icon name="attachment" size={16} />
                      </button>
                      <input
                        ref={studentIdFileInput}
                        className="profile-file-input"
                        hidden
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        aria-label="Choose student ID document"
                        tabIndex={-1}
                        onChange={(event) => {
                          void handleUpload('student_id', event.target.files?.[0]);
                          event.target.value = '';
                        }}
                      />
                    </div>
                    <small className="profile-file-status">
                      {uploading
                        ? 'Uploading private document…'
                        : studentIdDocument
                          ? `${studentIdDocument.fileName} · private and unverified`
                          : 'Optional: attach a private student ID document'}
                    </small>
                    {documentError && <p className="inline-error" role="alert">{documentError}</p>}
                  </div>
                  <label className="field">
                    <span>Study year</span>
                    <input maxLength={32} value={draft.year} onChange={(event) => setDraft({ ...draft, year: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>University</span>
                    <input maxLength={120} value={draft.university} onChange={(event) => setDraft({ ...draft, university: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Program</span>
                    <input maxLength={120} value={draft.program} onChange={(event) => setDraft({ ...draft, program: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Faculty</span>
                    <input maxLength={120} value={draft.faculty} onChange={(event) => setDraft({ ...draft, faculty: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Department</span>
                    <input maxLength={120} value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Academic level</span>
                    <input maxLength={40} value={draft.academicLevel} onChange={(event) => setDraft({ ...draft, academicLevel: event.target.value })} placeholder="Undergraduate" />
                  </label>
                  <div className="field profile-campus-search-field">
                    <label htmlFor="profile-campus">Campus or university</label>
                    <div className="campus-search-input-row">
                      <input
                        id="profile-campus"
                        maxLength={160}
                        value={draft.campus}
                        onChange={(event) => {
                          setCampusSearch(event.target.value);
                          setDraft({ ...draft, campus: event.target.value, campusLatitude: null, campusLongitude: null });
                        }}
                        placeholder="Search a campus or university"
                      />
                      <button
                        type="button"
                        className="button button-quiet campus-location-button"
                        onClick={useCurrentLocation}
                        disabled={campusLocationStatus === 'Waiting for location permission…'}
                      >
                        <Icon name="mapPin" size={15} />
                        <span>{campusLocationStatus === 'Waiting for location permission…' ? 'Locating' : 'Near me'}</span>
                      </button>
                    </div>
                    {campusLocationStatus && (
                      <small className="campus-location-status" role="status" aria-live="polite">
                        {campusLocationStatus}
                      </small>
                    )}
                  </div>
                  {campusSearch.trim().length >= 3 && (
                    <div className="campus-search-results">
                      {searchingCampus && <p role="status">Searching OpenStreetMap…</p>}
                      {campusSearchError && <p className="inline-error" role="alert">{campusSearchError}</p>}
                      {campusResults.map((result) => (
                        <button key={`${result.latitude}-${result.longitude}`} type="button" onClick={() => {
                          const campusName = result.displayName.slice(0, 160);
                          setDraft({ ...draft, campus: campusName, campusLatitude: result.latitude, campusLongitude: result.longitude });
                          setCampusSearch(campusName);
                          setCampusResults([]);
                        }}>
                          <Icon name="mapPin" size={15} /><span>{result.displayName}</span>
                        </button>
                      ))}
                      <small>
                        University results from OpenStreetMap. Location is optional and used only to narrow this search.
                        <InfoPopover label="About university search location" title="Location and university search">
                          Your device asks for permission only when you choose “Near me”. CampusOS uses those coordinates only to search nearby university results and does not save them to your profile. Search may share the query and approximate search area with OpenStreetMap.
                        </InfoPopover>
                        {' '}© OpenStreetMap contributors.
                      </small>
                    </div>
                  )}
                  {draft.campusLatitude !== null && draft.campusLongitude !== null && (
                    <button type="button" className="text-link campus-clear-button" onClick={() => setDraft({ ...draft, campus: '', campusLatitude: null, campusLongitude: null })}>Clear selected campus location</button>
                  )}
                  <label className="field profile-bio-field">
                    <span>A little about you</span>
                    <textarea maxLength={500} rows={3} value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} />
                  </label>
                </div>
                <div className="form-actions">
                  <button type="button" className="button button-quiet" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>
                  <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
                </div>
              </form>
            )}
          </div>
        </section>

        <aside className="profile-side-column">
          <section className="surface-card profile-documents-card">
            <p className="eyebrow">PRIVATE ACCOUNT FILES</p>
            <h2>Documents</h2>
            <p>
              Private, account-only files
              <InfoPopover label="About private documents" title="Private documents">
                Files are private to your account, stored outside the public web directory, and limited to 10 MB.
              </InfoPopover>
            </p>
            {documentError && !editing && <div className="inline-error" role="alert">{documentError}</div>}
            <DocumentControl
              label="Profile photo"
              document={profilePicture}
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onUpload={(file) => void handleUpload('profile_picture', file)}
              onDelete={() => void removeDocument('profile_picture')}
            />
            <DocumentControl
              label="Student ID document"
              document={studentIdDocument}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={uploading}
              onUpload={(file) => void handleUpload('student_id', file)}
              onDelete={() => void removeDocument('student_id')}
            />
            <p className="document-verification-note">
              Student identity
              <InfoPopover label="About student ID verification" title="Identity verification">
                CampusOS does not verify student identity. Uploaded documents remain unverified.
              </InfoPopover>
            </p>
          </section>

          <section className="surface-card profile-share-card">
            <div className="settings-heading">
              <span className="settings-icon settings-icon-blue"><Icon name="profile" size={18} /></span>
              <div><h2>Profile visibility</h2><p>Choose whether a limited profile is publicly viewable.</p></div>
            </div>
            <label className="profile-share-toggle">
              <span><strong>Share public profile</strong><small>Excludes email, student ID, and academic records.</small></span>
              <input
                type="checkbox"
                checked={shareProfile}
                onChange={(event) => {
                  setShareError('');
                  void onShareProfileChange(event.target.checked).catch((changeError: unknown) => {
                    setShareError(changeError instanceof Error ? changeError.message : 'Profile visibility could not be updated.');
                  });
                }}
              />
            </label>
            {shareProfile && <button type="button" className="button button-quiet button-full" onClick={() => void copyPublicLink()}><Icon name="copy" size={15} />{copied ? 'Link copied' : 'Copy public profile link'}</button>}
            {shareError && <p className="inline-error" role="alert">{shareError}</p>}
          </section>
          <section className="surface-card profile-intention">
            <span className="form-heading-icon"><Icon name="sparkle" size={19} /></span>
            <p className="eyebrow">A GENTLE REMINDER</p>
            <h2>“You don’t have to do it all today.”</h2>
            <p>Make one thoughtful choice. Let that be enough for now.</p>
          </section>
          <section className="surface-card profile-account-card">
            <p className="eyebrow">YOUR ACCOUNT</p>
            <div className="account-status-row">
              <span className="account-status-icon"><Icon name="profile" size={18} /></span>
              <div><strong>Private workspace</strong><span>Your academic data belongs to your account.</span></div>
            </div>
            <button type="button" className="button button-quiet button-full" onClick={() => onNavigate('settings')}>
              <Icon name="settings" size={16} />
              Settings &amp; preferences
            </button>
            <button type="button" className="button button-danger button-full" onClick={onLogout}>
              <Icon name="logout" size={16} />
              Sign out
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function DocumentControl({
  label,
  document,
  accept,
  disabled,
  onUpload,
  onDelete,
}: {
  label: string;
  document: PrivateDocument | undefined;
  accept: string;
  disabled: boolean;
  onUpload: (file: File | undefined) => void;
  onDelete: () => void;
}) {
  return (
    <div className="document-control">
      <div className="document-control-details">
        <strong>{label}</strong>
        <span>{document ? `${document.fileName} · ${Math.ceil(document.sizeBytes / 1024)} KB` : 'No file uploaded'}</span>
        {document && <small>{document.verifiedAt ? 'Verified' : 'Not verified'}</small>}
      </div>
      <div className="document-control-actions">
        <label className="button button-quiet document-upload-button">
          {disabled ? 'Uploading…' : document ? 'Replace' : 'Upload'}
          <input
            type="file"
            accept={accept}
            disabled={disabled}
            aria-label={`${document ? 'Replace' : 'Upload'} ${label.toLowerCase()}`}
            onChange={(event) => {
              onUpload(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
        </label>
        {document && <button type="button" className="icon-button" disabled={disabled} aria-label={`Delete ${label.toLowerCase()}`} onClick={onDelete}><Icon name="trash" size={15} /></button>}
      </div>
    </div>
  );
}

type ProfileProps = Parameters<typeof DesktopProfilePage>[0];
const mobileQuery = '(max-width: 720px)';
function subscribeToMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function isMobile() { return window.matchMedia(mobileQuery).matches; }
function desktopSnapshot() { return false; }
export function ProfilePage(props: ProfileProps) {
  const mobile = useSyncExternalStore(subscribeToMobile, isMobile, desktopSnapshot);
  return mobile ? <MobileProfile {...props} /> : <DesktopProfilePage {...props} />;
}
