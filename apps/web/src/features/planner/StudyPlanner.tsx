import { useState } from 'react';
import { campusApi } from '../../lib/api';
import type { CalendarEvent } from '../../lib/api';
import { Icon } from '../../components/ui/Icon';
import './study-planner.css';

function key(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
function offset(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
function parse(value: string) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function distance(a: Date, b: Date) {
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000);
}
function label(date: Date) {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
type Session = { title: string; date: string; minutes: number };

export function StudyPlanner({ events, onRefresh }: { events: CalendarEvent[]; onRefresh: () => Promise<void> }) {
  const today = new Date();
  const exams = events.filter(e => e.kind === 'exam' && distance(parse(e.date), today) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const [selected, setSelected] = useState('');
  const [minutes, setMinutes] = useState(45);
  const [horizon, setHorizon] = useState(7);
  const [preview, setPreview] = useState<Session[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const exam = exams.find(e => e.id === selected) ?? exams[0];
  const days = exam ? distance(parse(exam.date), today) : 0;

  function generate() {
    if (!exam) return;
    const sessions: Session[] = [];
    const count = Math.min(days, horizon);
    for (let i = 0; i < count; i++) {
      const date = key(offset(today, days - count + i));
      const title = 'Study: ' + exam.title + ' · ' + (i === count - 1 ? 'Final review' : 'Session ' + (i + 1));
      sessions.push({ title, date, minutes });
    }
    setPreview(sessions);
    setMessage(sessions.length ? '' : 'The exam is today. There are no days before it to schedule.');
  }
  async function save() {
    setBusy(true);
    setMessage('');
    let saved = 0;
    try {
      for (const session of preview) {
        if (events.some(e => e.title === session.title && e.date === session.date && e.kind === 'personal')) continue;
        await campusApi.createCalendarEvent({ title: session.title, date: session.date, kind: 'personal' });
        saved++;
      }
      await onRefresh();
      setPreview([]);
      setMessage(saved ? 'Study sessions added to your calendar.' : 'These sessions are already on your calendar.');
    } catch {
      if (saved) {
        try { await onRefresh(); } catch { /* Refresh can be retried by reloading. */ }
      }
      setPreview([]);
      setMessage(saved ? 'Some sessions were saved. Check your calendar before generating again.' : 'Could not save the plan. Please try again.');
    } finally { setBusy(false); }
  }
  async function addExam(data: FormData) {
    const title = String(data.get('title') ?? '').trim();
    const date = String(data.get('date') ?? '');
    if (!title || !date) return;
    setBusy(true);
    try {
      await campusApi.createCalendarEvent({ title, date, kind: 'exam' });
      await onRefresh();
      setAdding(false);
      setMessage('Exam added.');
    } catch { setMessage('Could not confirm the exam was added. Check your calendar before retrying.'); }
    finally { setBusy(false); }
  }
  return <section className="study-planner">
    <header><span className="study-kicker"><Icon name="calendar" size={18} /> Exam preparation</span>
      <h2>Smart study planner</h2><p>Plan a manageable daily revision routine before your exam.</p></header>
    {exam && <div className="study-count"><strong>{days === 0 ? 'Today' : days + (days === 1 ? ' day' : ' days')}</strong>
      <span>{exam.title} · {label(parse(exam.date))}</span></div>}
    <button type="button" className="study-secondary" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add an exam'}</button>
    {adding && <form className="study-fields" onSubmit={e => { e.preventDefault(); void addExam(new FormData(e.currentTarget)); }}>
      <label>Exam name<input name="title" required maxLength={100} /></label>
      <label>Exam date<input name="date" type="date" min={key(today)} required /></label>
      <button disabled={busy} className="study-primary">Save exam</button>
    </form>}
    {!exam && <p>Add an upcoming exam to start planning.</p>}
    {exam && <>
      <div className="study-fields">
        <label>Exam<select value={exam.id} onChange={e => { setSelected(e.target.value); setPreview([]); setMessage(''); }}>
          {exams.map(e => <option key={e.id} value={e.id}>{e.title} · {e.date}</option>)}
        </select></label>
        <label>Daily study time<select value={minutes} onChange={e => { setMinutes(Number(e.target.value)); setPreview([]); }}>
          {[15, 30, 45, 60, 90, 120].map(n => <option key={n} value={n}>{n} minutes</option>)}
        </select></label>
        <label>Planning window<select value={horizon} onChange={e => { setHorizon(Number(e.target.value)); setPreview([]); }}>
          <option value={7}>Up to 7 days</option><option value={14}>Up to 14 days</option>
        </select></label>
      </div>
      <button type="button" className="study-primary" disabled={busy} onClick={generate}>Generate plan</button>
    </>}
    {preview.length > 0 && <div className="study-preview"><h3>Plan preview</h3>
      <p>Sessions are saved as date-only calendar events. Duration is shown here for planning.</p>
      {preview.map(s => <div className="study-session" key={s.date}><span><strong>{label(parse(s.date))}</strong><small>{s.title}</small></span><b>{s.minutes} min</b></div>)}
      <button type="button" className="study-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Add to calendar'}</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </section>;
}
