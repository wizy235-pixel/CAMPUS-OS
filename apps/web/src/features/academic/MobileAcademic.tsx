import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { campusApi } from '../../lib/api';
import type { AcademicRecord, AcademicSummary, AcademicTerm, Course, GradeScaleEntry } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import { PageSkeleton } from '../../components/ui/PageSkeleton';
import './mobile-academic.css';

type Tab = 'results' | 'calculator' | 'setup';
type Editor = { kind: 'result'; item?: AcademicRecord } | { kind: 'term'; item?: AcademicTerm } | { kind: 'scale' };
type Scenario = { id: number; grade: string; credits: string };
type Data = { terms: AcademicTerm[]; scale: GradeScaleEntry[]; records: AcademicRecord[]; summary: AcademicSummary };

function gpa(value: number | null | undefined) {
  return value == null ? '—' : value.toFixed(2);
}

export function MobileAcademic({ courses, onWorkspaceRefresh }: { courses: Course[]; onWorkspaceRefresh?: () => Promise<void> }) {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('results');
  const [termFilter, setTermFilter] = useState('all');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const nextScenario = useRef(0);
  const load = useCallback(async () => {
    const [terms, scale, records, summary] = await Promise.all([
      campusApi.getAcademicTerms(), campusApi.getGradeScale(),
      campusApi.getAcademicRecords(), campusApi.getAcademicSummary(),
    ]);
    setData({ terms, scale, records, summary });
    setTermFilter((current) => current === 'all' || terms.some((term) => term.id === current) ? current : 'all');
  }, []);
  useEffect(() => {
    let active = true;
    void load().catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'Academic records could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  async function retry() {
    setLoading(true);
    setMessage('');
    try { await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Academic records could not be loaded.'); }
    finally { setLoading(false); }
  }
  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      setEditor(null);
      try {
        await load();
        await onWorkspaceRefresh?.();
        setMessage('Changes saved.');
      } catch {
        setMessage('Changes were saved. Refresh your workspace to see the latest results.');
      }
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The change could not be saved.');
      return false;
    } finally { setBusy(false); }
  }

  const projection = useMemo(() => {
    if (!data || !scenarios.length) return null;
    let credits = data.records.reduce((sum, record) => sum + record.creditUnits, 0);
    let points = data.records.reduce((sum, record) => sum + record.creditUnits * record.gradePoints, 0);
    for (const scenario of scenarios) {
      const grade = data.scale.find((entry) => entry.label === scenario.grade);
      const units = Number(scenario.credits);
      if (!grade || !Number.isFinite(units) || units < .01 || units > 30) return null;
      credits += units;
      points += units * grade.points;
    }
    return credits > 0 ? points / credits : null;
  }, [data, scenarios]);
  function updateScenario(id: number, changes: Partial<Scenario>) {
    setScenarios((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }
  function addScenario() {
    const id = nextScenario.current++;
    setScenarios((current) => [...current, { id, grade: '', credits: '' }]);
  }
  function openEditor(next: Editor) {
    setMessage('');
    setEditor(next);
  }

  return <div className="mobile-academic">
    <header className="ma-heading"><p>ACADEMIC WORKSPACE</p><h1>CGPA</h1><span>Your grades and academic progress.</span></header>
    {message && <div className="ma-notice" role="status">{message} {!editor && <button type="button" onClick={() => setMessage('')}>Dismiss</button>}</div>}
    {loading ? <PageSkeleton label="Loading academic records" lines={4} /> : !data ? (
      <button type="button" className="ma-primary" onClick={() => void retry()}>Retry loading records</button>
    ) : <>
      <section className="ma-summary" aria-label="Cumulative GPA summary">
        <div className="ma-summary-label"><span className="ma-icon"><Icon name="progress" size={23} /></span>Cumulative GPA</div>
        <strong className="ma-score">{gpa(data.summary.cgpa)}</strong>
        <p>{data.summary.cgpa == null ? 'Add course results to calculate your CGPA.' : 'Credit-weighted across saved results'}</p>
        <div className="ma-stats"><span><b>{data.summary.totalCredits}</b> Credits</span><span><b>{data.terms.length}</b> Terms</span></div>
      </section>
      <nav className="ma-tabs" aria-label="Academic views">
        {(['results', 'calculator', 'setup'] as const).map((value) => <button type="button" key={value} aria-pressed={tab === value}
          onClick={() => { setTab(value); setMessage(''); }}>{value === 'setup' ? 'Setup' : value === 'results' ? 'Results' : 'Calculator'}</button>)}
      </nav>
      {tab === 'results' && <section className="ma-section">
        <div className="ma-section-head"><h2>Course results</h2><button type="button" className="ma-link" onClick={() => data.terms.length && data.scale.length ? openEditor({ kind: 'result' }) : setTab('setup')}><Icon name="plus" size={17} /> Add result</button></div>
        <label className="ma-filter">Academic term
          <select value={termFilter} onChange={(event) => setTermFilter(event.target.value)}>
            <option value="all">All terms</option>{data.terms.map((term) => <option value={term.id} key={term.id}>{term.name}</option>)}
          </select>
        </label>
        {!data.terms.length ? <p className="ma-empty">Add a term and grade scale in Setup to begin.</p> :
          data.terms.filter((term) => termFilter === 'all' || termFilter === term.id).map((term) => {
            const results = data.records.filter((record) => record.termId === term.id);
            const summary = data.summary.terms.find((entry) => entry.termId === term.id);
            return <div className="ma-panel" key={term.id}>
              <div className="ma-term-head"><h3>{term.name}</h3><span>GPA {gpa(summary?.gpa)} · {summary?.credits ?? 0} credits</span></div>
              {results.length ? results.map((record) => <button type="button" key={record.id} className="ma-result" onClick={() => openEditor({ kind: 'result', item: record })}>
                <span className="ma-grade">{record.gradeLabel}</span>
                <span className="ma-copy"><strong>{record.courseCode} · {record.courseTitle}</strong><small>{record.creditUnits} credits · {record.gradePoints} points</small></span>
                <Icon name="chevronRight" size={18} />
              </button>) : <p className="ma-empty">No results for this term yet.</p>}
            </div>;
          })}
      </section>}
      {tab === 'calculator' && <section className="ma-section">
        <div className="ma-section-head"><h2>What-if calculator</h2></div>
        <div className="ma-panel ma-calculator">
          <p>Try additional course grades to estimate your cumulative GPA. These entries stay on this screen.</p>
          <div className="ma-projection"><small>Projected CGPA</small><strong>{gpa(projection)}</strong></div>
          {!data.scale.length ? <button type="button" className="ma-link" onClick={() => setTab('setup')}>Set up grade scale</button> : <>
            {scenarios.map((scenario, index) => <div className="ma-scenario" key={scenario.id}>
              <div className="ma-section-head"><h3>Course {index + 1}</h3><button type="button" className="ma-icon-button" aria-label={'Remove hypothetical course ' + (index + 1)} onClick={() => setScenarios((current) => current.filter((item) => item.id !== scenario.id))}><Icon name="trash" size={18} /></button></div>
              <div className="ma-pair">
                <label>Grade<select value={scenario.grade} onChange={(event) => updateScenario(scenario.id, { grade: event.target.value })}>
                  <option value="">Choose</option>{data.scale.map((entry) => <option key={entry.id} value={entry.label}>{entry.label} · {entry.points}</option>)}
                </select></label>
                <label>Credits<input type="number" min=".01" max="30" step=".01" value={scenario.credits} onChange={(event) => updateScenario(scenario.id, { credits: event.target.value })} /></label>
              </div>
            </div>)}
            <button type="button" className="ma-link" onClick={addScenario}><Icon name="plus" size={17} /> Add hypothetical course</button>
            {scenarios.length > 0 && <button type="button" className="ma-link" onClick={() => setScenarios([])}>Reset calculator</button>}
          </>}
        </div>
      </section>}
      {tab === 'setup' && <section className="ma-section">
        <div className="ma-panel">
          <div className="ma-section-head"><h2>Grade scale</h2><button type="button" className="ma-link" onClick={() => openEditor({ kind: 'scale' })}>Edit scale</button></div>
          <p className="ma-help">Use your institution’s grade labels and point values.</p>
          <div className="ma-chips">{data.scale.map((entry) => <span key={entry.id}>{entry.label} · {entry.points}</span>)}</div>
          {!data.scale.length && <p className="ma-empty">No grade scale configured.</p>}
        </div>
        <div className="ma-panel">
          <div className="ma-section-head"><h2>Academic terms</h2><button type="button" className="ma-link" onClick={() => openEditor({ kind: 'term' })}><Icon name="plus" size={17} /> Add term</button></div>
          {data.terms.map((term) => <button type="button" className="ma-result" key={term.id} onClick={() => openEditor({ kind: 'term', item: term })}>
            <span className="ma-icon"><Icon name="calendar" size={20} /></span><span className="ma-copy"><strong>{term.name}</strong><small>{term.startsOn || 'No start'} – {term.endsOn || 'No end'}</small></span><Icon name="chevronRight" size={18} />
          </button>)}
          {!data.terms.length && <p className="ma-empty">No academic terms yet.</p>}
        </div>
      </section>}
      {editor && <AcademicEditor key={editor.kind + ('item' in editor ? editor.item?.id ?? 'new' : '')} editor={editor} data={data} courses={courses}
        busy={busy} message={message} onClose={() => { setEditor(null); setMessage(''); }} mutate={mutate} />}
    </>}
  </div>;
}

function AcademicEditor({ editor, data, courses, busy, message, onClose, mutate }: {
  editor: Editor; data: Data; courses: Course[]; busy: boolean; message: string; onClose: () => void;
  mutate: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const result = editor.kind === 'result' ? editor.item : undefined;
  const term = editor.kind === 'term' ? editor.item : undefined;
  const [code, setCode] = useState(result?.courseCode ?? '');
  const [title, setTitle] = useState(result?.courseTitle ?? '');
  const [scale, setScale] = useState(() => data.scale.map((entry) => ({ label: entry.label, points: String(entry.points) })));
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = previousOverflow; };
  }, []);
  const used = (label: string) => data.records.some((record) => record.gradeLabel === label);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const fields = new FormData(event.currentTarget);
    if (editor.kind === 'scale') {
      const entries = scale.map((entry) => ({ label: entry.label.trim().toUpperCase(), points: Number(entry.points) }));
      if (scale.some((entry) => !entry.points.trim()) || entries.some((entry) =>
        !/^[A-Z0-9][A-Z0-9+.-]{0,15}$/.test(entry.label) || !Number.isFinite(entry.points) || entry.points < 0 || entry.points > 9999.999
      ) || new Set(entries.map((entry) => entry.label)).size !== entries.length) {
        setError('Enter unique grade labels and valid nonnegative point values.');
        return;
      }
      if (data.records.some((record) => !entries.some((entry) => entry.label === record.gradeLabel))) {
        setError('A grade used in saved results cannot be removed.');
        return;
      }
      await mutate(() => campusApi.saveGradeScale(entries));
    } else if (editor.kind === 'term') {
      const startsOn = String(fields.get('startsOn') || '') || null;
      const endsOn = String(fields.get('endsOn') || '') || null;
      if (startsOn && endsOn && endsOn < startsOn) { setError('The end date must follow the start date.'); return; }
      const payload = { name: String(fields.get('name')).trim(), startsOn, endsOn };
      if (!payload.name) { setError('Enter a term name.'); return; }
      await mutate(() => term ? campusApi.updateAcademicTerm(term.id, payload) : campusApi.createAcademicTerm(payload));
    } else {
      const payload = {
        termId: String(fields.get('termId')), courseCode: code.trim(), courseTitle: title.trim(),
        creditUnits: Number(fields.get('credits')), gradeLabel: String(fields.get('grade')),
      };
      if (!payload.courseCode || !payload.courseTitle) { setError('Enter a course code and name.'); return; }
      await mutate(() => result ? campusApi.updateAcademicRecord(result.id, payload) : campusApi.createAcademicRecord(payload));
    }
  }
  function remove() {
    if (result) void mutate(() => campusApi.deleteAcademicRecord(result.id));
    else if (term) void mutate(() => campusApi.deleteAcademicTerm(term.id));
  }
  const termCount = term ? data.records.filter((record) => record.termId === term.id).length : 0;
  return <dialog ref={dialog} className="ma-dialog" aria-labelledby="ma-editor-title" onCancel={(event) => {
    event.preventDefault(); if (!busy) onClose();
  }} onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <div className="ma-sheet">
      <div className="ma-section-head">
        <h2 id="ma-editor-title">{editor.kind === 'scale' ? 'Grade scale' : (editor.item ? 'Edit ' : 'Add ') + (editor.kind === 'term' ? 'term' : 'result')}</h2>
        <button type="button" className="ma-icon-button" aria-label="Close editor" disabled={busy} onClick={onClose}><Icon name="close" size={20} /></button>
      </div>
      {(error || message) && <p className="ma-notice" role="alert">{error || message}</p>}
      <form className="ma-form" onSubmit={(event) => void submit(event)}>
        {editor.kind === 'scale' && <>
          <p className="ma-help">Changing point values recalculates results using this scale. Grades used by saved results must remain.</p>
          {scale.map((entry, index) => <div className="ma-scale-row" key={index}>
            <label>Grade<input required maxLength={16} readOnly={used(entry.label)} value={entry.label}
              onChange={(event) => setScale((current) => current.map((row, i) => i === index ? { ...row, label: event.target.value } : row))} /></label>
            <label>Points<input required type="number" min="0" max="9999.999" step=".001" value={entry.points}
              onChange={(event) => setScale((current) => current.map((row, i) => i === index ? { ...row, points: event.target.value } : row))} /></label>
            <button type="button" className="ma-icon-button" aria-label={'Remove grade ' + (entry.label || index + 1)} disabled={used(entry.label)}
              onClick={() => setScale((current) => current.filter((_, i) => i !== index))}><Icon name="trash" size={18} /></button>
          </div>)}
          <button type="button" className="ma-link" disabled={scale.length >= 40} onClick={() => setScale((current) => [...current, { label: '', points: '' }])}><Icon name="plus" size={17} /> Add grade</button>
        </>}
        {editor.kind === 'term' && <>
          <label>Term name<input name="name" required maxLength={100} defaultValue={term?.name ?? ''} /></label>
          <label>Starts<input name="startsOn" type="date" defaultValue={term?.startsOn ?? ''} /></label>
          <label>Ends<input name="endsOn" type="date" defaultValue={term?.endsOn ?? ''} /></label>
        </>}
        {editor.kind === 'result' && <>
          <label>Academic term<select name="termId" required defaultValue={result?.termId ?? data.terms[0]?.id ?? ''}>
            <option value="">Choose term</option>{data.terms.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select></label>
          <label>Course code<input required maxLength={24} list="ma-course-options" value={code} onChange={(event) => {
            const value = event.target.value;
            setCode(value);
            const match = courses.find((course) => course.code.toLowerCase() === value.toLowerCase());
            if (match) setTitle(match.title);
          }} /></label>
          <datalist id="ma-course-options">{courses.map((course) => <option key={course.id} value={course.code}>{course.title}</option>)}</datalist>
          <label>Course name<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label>Credits<input name="credits" required type="number" min=".01" max="30" step=".01" defaultValue={result?.creditUnits ?? ''} /></label>
          <label>Grade<select name="grade" required defaultValue={result?.gradeLabel ?? ''}>
            <option value="">Choose grade</option>{data.scale.map((entry) => <option key={entry.id} value={entry.label}>{entry.label} · {entry.points} points</option>)}
          </select></label>
        </>}
        <button type="submit" className="ma-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      {(result || term) && (confirmDelete ? <div className="ma-confirm">
        <p>Delete this {term ? 'term' : 'result'}?{termCount ? ' This also deletes ' + termCount + ' saved results.' : ''}</p>
        <button type="button" className="ma-link" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
        <button type="button" className="ma-danger" disabled={busy} onClick={remove}>Confirm delete</button>
      </div> : <button type="button" className="ma-danger" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete {term ? 'term' : 'result'}</button>)}
    </div>
  </dialog>;
}
