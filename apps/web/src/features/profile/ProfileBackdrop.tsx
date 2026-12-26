import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import './profile-backdrop.css';

type Choice = 'midnight' | 'aurora' | 'ocean' | 'photo';
type Saved = { choice: Choice; image?: string };
export function ProfileBackdrop({ profileId, children }: { profileId: string; children: React.ReactNode }) {
  const key = 'campus-profile-backdrop-' + profileId;
  const [saved, setSaved] = useState<Saved>(() => {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || { choice: 'midnight' }; }
    catch { return { choice: 'midnight' }; }
  });
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  function save(next: Saved) {
    try { localStorage.setItem(key, JSON.stringify(next)); setSaved(next); setError(''); }
    catch { setError('This background could not be saved on this device. Try a smaller image.'); }
  }
  function upload(file?: File) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 1024 * 1024) {
      setError('Choose a JPG, PNG or WebP image under 1 MB.'); return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') save({ choice: 'photo', image: reader.result }); };
    reader.onerror = () => setError('The image could not be read.');
    reader.readAsDataURL(file);
  }
  return <div className={'profile-backdrop backdrop-' + saved.choice}>
    {saved.choice === 'photo' && saved.image && <img className="backdrop-image" src={saved.image} alt="" />}
    <div className="backdrop-content">{children}</div>
    <button className="backdrop-customize" type="button" onClick={() => setOpen(!open)} aria-expanded={open}><Icon name="edit" size={17} /> Background</button>
    {open && <div className="backdrop-options">
      <strong>Profile background</strong>
      <div className="backdrop-presets">{(['midnight','aurora','ocean'] as const).map((choice) =>
        <button key={choice} type="button" className={'backdrop-swatch backdrop-' + choice} aria-pressed={saved.choice === choice}
          onClick={() => save({ choice })}>{choice}</button>)}</div>
      <label className="backdrop-upload">Choose image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
        upload(event.target.files?.[0]); event.target.value = '';
      }}/></label>
      <small>Saved on this device only.</small>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => setOpen(false)}>Done</button>
    </div>}
  </div>;
}
