import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { MobileAcademic } from './MobileAcademic';
import type { FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageHeader } from '../../components/ui/PageHeader';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import { campusApi } from '../../lib/api';
import type {
  AcademicRecord,
  AcademicSummary,
  AcademicTerm,
  Course,
  GradeScaleEntry,
} from '../../lib/api';

type GradeDraft = { label: string; points: string };
type RecordDraft = {
  termId: string;
  courseCode: string;
  courseTitle: string;
  creditUnits: string;
  gradeLabel: string;
};

const emptyRecord: RecordDraft = {
  termId: '',
  courseCode: '',
  courseTitle: '',
  creditUnits: '',
  gradeLabel: '',
};

function displayGpa(value: number | null) {
  return value === null ? '—' : value.toFixed(2);
}

function DesktopAcademicRecordPage({ courses }: { courses: Course[] }) {
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [gradeScale, setGradeScale] = useState<GradeScaleEntry[]>([]);
  const [records, setRecords] = useState<AcademicRecord[]>([]);
  const [summary, setSummary] = useState<AcademicSummary | null>(null);
  const [gradeDraft, setGradeDraft] = useState<GradeDraft[]>([]);
  const [recordDraft, setRecordDraft] = useState<RecordDraft>(emptyRecord);
  const [termName, setTermName] = useState('');
  const [termStart, setTermStart] = useState('');
  const [termEnd, setTermEnd] = useState('');
  const [editingRecord, setEditingRecord] = useState<string | null>(null);
  const [editingTerm, setEditingTerm] = useState<string | null>(null);
  const [termNameDraft, setTermNameDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const refresh = useCallback(async () => {
    const [nextTerms, nextScale, nextRecords, nextSummary] = await Promise.all([
      campusApi.getAcademicTerms(),
      campusApi.getGradeScale(),
      campusApi.getAcademicRecords(),
      campusApi.getAcademicSummary(),
    ]);
    setTerms(nextTerms);
    setGradeScale(nextScale);
    setRecords(nextRecords);
    setSummary(nextSummary);
    setGradeDraft(nextScale.map(({ label, points }) => ({ label, points: String(points) })));
    setRecordDraft((current) => ({
      ...current,
      termId: current.termId || nextTerms[0]?.id || '',
      gradeLabel: current.gradeLabel || nextScale[0]?.label || '',
    }));
  }, []);

  useEffect(() => {
    let active = true;
    void refresh().catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Academic records could not be loaded.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh]);

  async function runAction(action: () => Promise<unknown>, message: string): Promise<boolean> {
    setSaving(true);
    setError('');
    setSaved('');
    try {
      await action();
      await refresh();
      setSaved(message);
      return true;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Your academic record could not be saved.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveTerm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const completed = await runAction(
      () => campusApi.createAcademicTerm({
        name: termName.trim(),
        startsOn: termStart || null,
        endsOn: termEnd || null,
      }),
      'Academic term added.',
    );
    if (!completed) return;
    setTermName('');
    setTermStart('');
    setTermEnd('');
  }

  async function saveTermName(term: AcademicTerm) {
    const completed = await runAction(
      () => campusApi.updateAcademicTerm(term.id, { name: termNameDraft.trim() }),
      'Academic term updated.',
    );
    if (completed) setEditingTerm(null);
  }

  async function deleteTerm(term: AcademicTerm) {
    const count = records.filter((record) => record.termId === term.id).length;
    const detail = count
      ? ` This will also permanently delete ${count} academic ${count === 1 ? 'record' : 'records'}.`
      : '';
    if (!window.confirm(`Delete “${term.name}”?${detail}`)) return;
    await runAction(() => campusApi.deleteAcademicTerm(term.id), 'Academic term deleted.');
  }

  async function saveScale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entries = gradeDraft
      .filter((entry) => entry.label.trim() !== '' && entry.points !== '')
      .map((entry) => ({ label: entry.label.trim(), points: Number(entry.points) }));
    await runAction(() => campusApi.saveGradeScale(entries), 'Grade scale saved.');
  }

  function editRecord(record: AcademicRecord) {
    setEditingRecord(record.id);
    setRecordDraft({
      termId: record.termId,
      courseCode: record.courseCode,
      courseTitle: record.courseTitle,
      creditUnits: String(record.creditUnits),
      gradeLabel: record.gradeLabel,
    });
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = {
      termId: recordDraft.termId,
      courseCode: recordDraft.courseCode.trim(),
      courseTitle: recordDraft.courseTitle.trim(),
      creditUnits: Number(recordDraft.creditUnits),
      gradeLabel: recordDraft.gradeLabel,
    };
    const completed = await runAction(
      () => editingRecord
        ? campusApi.updateAcademicRecord(editingRecord, payload)
        : campusApi.createAcademicRecord(payload),
      editingRecord ? 'Academic record updated.' : 'Course result added.',
    );
    if (!completed) return;
    setEditingRecord(null);
    setRecordDraft({ ...emptyRecord, termId: terms[0]?.id ?? '', gradeLabel: gradeScale[0]?.label ?? '' });
  }

  async function deleteRecord(record: AcademicRecord) {
    if (!window.confirm(`Remove ${record.courseCode} from your academic record?`)) return;
    await runAction(() => campusApi.deleteAcademicRecord(record.id), 'Academic record removed.');
  }

  if (loading) return <PageSkeleton label="Loading your academic record" lines={6} />;

  return (
    <div className="page-stack academic-record-page">
      <PageHeader
        eyebrow="YOUR RESULTS, YOUR SCALE"
        title="Academic record"
        description="Track completed courses and calculate your credit-weighted GPA using your institution’s grading scale."
      />
      {error && <div className="inline-error" role="alert">{error}</div>}
      {saved && <div className="save-confirmation" role="status"><Icon name="check" size={16} /> {saved}</div>}

      <section className="academic-summary-grid" aria-label="Academic progress summary">
        <article className="surface-card academic-summary-card academic-summary-primary">
          <span className="academic-summary-icon"><Icon name="progress" size={19} /></span>
          <p className="eyebrow">CUMULATIVE GPA</p>
          <strong>{displayGpa(summary?.cgpa ?? null)}</strong>
          <small>{summary?.cgpa === null ? 'Add grades to calculate' : 'Weighted by course credits'}</small>
        </article>
        <article className="surface-card academic-summary-card">
          <span className="academic-summary-icon"><Icon name="courses" size={19} /></span>
          <p className="eyebrow">CREDITS COMPLETED</p>
          <strong>{summary?.totalCredits ?? 0}</strong>
          <small>Across {records.length} saved course results</small>
        </article>
        <article className="surface-card academic-summary-card">
          <span className="academic-summary-icon"><Icon name="calendar" size={19} /></span>
          <p className="eyebrow">ACADEMIC TERMS</p>
          <strong>{terms.length}</strong>
          <small>{gradeScale.length ? `${gradeScale.length} grade labels configured` : 'Set up your grade scale below'}</small>
        </article>
      </section>

      <div className="academic-management-grid">
        <section className="surface-card academic-section">
          <div className="academic-section-heading">
            <div><p className="eyebrow">PERSONALIZE YOUR CALCULATION</p><h2>Grade scale</h2></div>
            <span className="academic-section-icon"><Icon name="sparkle" size={18} /></span>
          </div>
          <p className="section-subtitle">CampusOS does not assume a universal grading system. Enter each label and its point value as used by your school.</p>
          <form onSubmit={(event) => void saveScale(event)}>
            <div className="grade-scale-editor">
              {gradeDraft.map((entry, index) => (
                <div className="grade-scale-row" key={`grade-${index}`}>
                  <label className="field">
                    <span>Grade label</span>
                    <input
                      required
                      maxLength={16}
                      value={entry.label}
                      onChange={(event) => setGradeDraft((current) => current.map((item, row) => row === index ? { ...item, label: event.target.value } : item))}
                      placeholder="A"
                    />
                  </label>
                  <label className="field">
                    <span>Grade points</span>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.001"
                      value={entry.points}
                      onChange={(event) => setGradeDraft((current) => current.map((item, row) => row === index ? { ...item, points: event.target.value } : item))}
                      placeholder="4.0"
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove grade ${entry.label || index + 1}`}
                    onClick={() => setGradeDraft((current) => current.filter((_, row) => row !== index))}
                  ><Icon name="trash" size={15} /></button>
                </div>
              ))}
            </div>
            <div className="academic-form-actions">
              <button type="button" className="button button-quiet" onClick={() => setGradeDraft((current) => [...current, { label: '', points: '' }])}>
                <Icon name="plus" size={15} /> Add grade
              </button>
              <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save grade scale'}</button>
            </div>
          </form>
        </section>

        <section className="surface-card academic-section">
          <div className="academic-section-heading">
            <div><p className="eyebrow">ORGANIZE YOUR HISTORY</p><h2>Academic terms</h2></div>
            <span className="academic-section-icon"><Icon name="calendar" size={18} /></span>
          </div>
          <form className="academic-term-form" onSubmit={(event) => void saveTerm(event)}>
            <label className="field"><span>Term name</span><input required maxLength={100} value={termName} onChange={(event) => setTermName(event.target.value)} placeholder="Fall 2025" /></label>
            <div className="academic-term-dates">
              <label className="field"><span>Starts</span><input type="date" value={termStart} onChange={(event) => setTermStart(event.target.value)} /></label>
              <label className="field"><span>Ends</span><input type="date" value={termEnd} min={termStart || undefined} onChange={(event) => setTermEnd(event.target.value)} /></label>
            </div>
            <button type="submit" className="button button-secondary" disabled={saving}><Icon name="plus" size={15} /> Add term</button>
          </form>
          <div className="academic-term-list">
            {terms.length ? terms.map((term) => (
              <div className="academic-term-row" key={term.id}>
                <span className="academic-term-dot" />
                {editingTerm === term.id ? (
                  <form className="academic-term-edit" onSubmit={(event) => { event.preventDefault(); void saveTermName(term); }}>
                    <input aria-label="Term name" required maxLength={100} value={termNameDraft} onChange={(event) => setTermNameDraft(event.target.value)} />
                    <button className="icon-button" type="submit" aria-label="Save term name"><Icon name="check" size={15} /></button>
                    <button className="icon-button" type="button" aria-label="Cancel term edit" onClick={() => setEditingTerm(null)}><Icon name="close" size={15} /></button>
                  </form>
                ) : (
                  <>
                    <span className="academic-term-copy"><strong>{term.name}</strong><small>{term.startsOn || term.endsOn ? `${term.startsOn ?? 'No start'} – ${term.endsOn ?? 'No end'}` : 'Dates not set'}</small></span>
                    <button className="icon-button" type="button" aria-label={`Rename ${term.name}`} onClick={() => { setEditingTerm(term.id); setTermNameDraft(term.name); }}><Icon name="edit" size={14} /></button>
                    <button className="icon-button" type="button" aria-label={`Delete ${term.name}`} disabled={saving} onClick={() => void deleteTerm(term)}><Icon name="trash" size={14} /></button>
                  </>
                )}
              </div>
            )) : <p className="academic-empty-copy">Add a term before saving course results.</p>}
          </div>
        </section>
      </div>

      <section className="surface-card academic-section academic-records-section">
        <div className="academic-section-heading">
          <div><p className="eyebrow">COURSE-BY-COURSE</p><h2>{editingRecord ? 'Edit result' : 'Add a course result'}</h2></div>
          <span className="academic-section-icon"><Icon name="courses" size={18} /></span>
        </div>
        <form className="academic-record-form" onSubmit={(event) => void saveRecord(event)}>
          <label className="field"><span>Academic term</span><select required value={recordDraft.termId} onChange={(event) => setRecordDraft({ ...recordDraft, termId: event.target.value })}><option value="">Choose a term</option>{terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}</select></label>
          <label className="field"><span>Course code</span><input required maxLength={24} list="course-code-options" value={recordDraft.courseCode} onChange={(event) => { const selected = courses.find((course) => course.code === event.target.value); setRecordDraft({ ...recordDraft, courseCode: event.target.value, courseTitle: selected?.title ?? recordDraft.courseTitle }); }} placeholder="BIO 201" /><datalist id="course-code-options">{courses.map((course) => <option key={course.id} value={course.code}>{course.title}</option>)}</datalist></label>
          <label className="field"><span>Course name</span><input required maxLength={120} value={recordDraft.courseTitle} onChange={(event) => setRecordDraft({ ...recordDraft, courseTitle: event.target.value })} placeholder="Cell Biology" /></label>
          <label className="field"><span>Credits</span><input required type="number" min="0.01" max="30" step="0.01" value={recordDraft.creditUnits} onChange={(event) => setRecordDraft({ ...recordDraft, creditUnits: event.target.value })} placeholder="3" /></label>
          <label className="field"><span>Grade</span><select required value={recordDraft.gradeLabel} onChange={(event) => setRecordDraft({ ...recordDraft, gradeLabel: event.target.value })}><option value="">Choose grade</option>{gradeScale.map((grade) => <option key={grade.id} value={grade.label}>{grade.label} · {grade.points} points</option>)}</select></label>
          <div className="academic-form-actions">
            {editingRecord && <button type="button" className="button button-quiet" onClick={() => { setEditingRecord(null); setRecordDraft(emptyRecord); }}>Cancel edit</button>}
            <button type="submit" className="button button-primary" disabled={saving || !terms.length || !gradeScale.length}>{saving ? 'Saving…' : editingRecord ? 'Save result' : 'Add course result'}</button>
          </div>
        </form>
        {(!terms.length || !gradeScale.length) && <p className="academic-prerequisite-note">Set up at least one academic term and grade label before adding results.</p>}
      </section>

      <section className="surface-card academic-section">
        <div className="academic-section-heading">
          <div><p className="eyebrow">SAVED RESULTS</p><h2>Course history</h2></div>
          <span className="data-source-tag"><span /> LIVE DATABASE</span>
        </div>
        {terms.map((term) => {
          const termRecords = records.filter((record) => record.termId === term.id);
          const termSummary = summary?.terms.find((item) => item.termId === term.id);
          return (
            <div className="academic-history-term" key={term.id}>
              <div className="academic-history-heading"><h3>{term.name}</h3><span>GPA {displayGpa(termSummary?.gpa ?? null)} · {termSummary?.credits ?? 0} credits</span></div>
              {termRecords.length ? (
                <div className="academic-history-list">
                  {termRecords.map((record) => (
                    <article className="academic-history-row" key={record.id}>
                      <span className="academic-grade-badge">{record.gradeLabel}</span>
                      <span className="academic-history-course"><strong>{record.courseCode}</strong><small>{record.courseTitle}</small></span>
                      <span className="academic-history-credit">{record.creditUnits} credits</span>
                      <span className="academic-history-points">{record.gradePoints} pts</span>
                      <button type="button" className="icon-button" aria-label={`Edit ${record.courseCode}`} onClick={() => editRecord(record)}><Icon name="edit" size={15} /></button>
                      <button type="button" className="icon-button" aria-label={`Delete ${record.courseCode}`} disabled={saving} onClick={() => void deleteRecord(record)}><Icon name="trash" size={15} /></button>
                    </article>
                  ))}
                </div>
              ) : <p className="academic-empty-copy">No course results saved for this term.</p>}
            </div>
          );
        })}
        {!terms.length && <p className="academic-empty-copy">Your saved course results will appear here after you add an academic term.</p>}
      </section>
    </div>
  );
}

const mobileQuery = '(max-width: 720px)';
function subscribeToMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
function isMobile() {
  return window.matchMedia(mobileQuery).matches;
}
function desktopSnapshot() {
  return false;
}
export function AcademicRecordPage({ courses, onWorkspaceRefresh }: {
  courses: Course[];
  onWorkspaceRefresh?: () => Promise<void>;
}) {
  const mobile = useSyncExternalStore(subscribeToMobile, isMobile, desktopSnapshot);
  return mobile ? <MobileAcademic courses={courses} onWorkspaceRefresh={onWorkspaceRefresh} /> : <DesktopAcademicRecordPage courses={courses} />;
}
