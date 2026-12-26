import { useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import './mobile-guide.css';

const steps: { icon: IconName; title: string; text: string }[] = [
  { icon: 'home', title: 'Your daily briefing', text: 'See your next class, deadlines and academic snapshot on Home.' },
  { icon: 'timetable', title: 'Plan your week', text: 'Open Planner for your timetable, assignments and calendar.' },
  { icon: 'progress', title: 'Track your CGPA', text: 'Add results or try hypothetical grades in the CGPA tab.' },
  { icon: 'menu', title: 'Explore More', text: 'Find courses, notes, your profile and settings in More.' },
  { icon: 'search', title: 'Find things quickly', text: 'Use the search button at the top to find courses, assignments and notes.' },
];
export function MobileGuide({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const current = steps[step];
  return <dialog ref={dialog} className="mobile-guide" aria-labelledby="guide-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="guide-content">
      <div className="guide-top"><span>QUICK TOUR · {step + 1}/{steps.length}</span>
        <button type="button" aria-label="Close tour" onClick={onClose}><Icon name="close" size={20}/></button></div>
      <div className="guide-illustration"><Icon name={current.icon} size={34}/><Icon name="arrow" size={18}/></div>
      <h2 id="guide-title">{current.title}</h2><p>{current.text}</p>
      <div className="guide-progress" aria-label={'Step ' + (step + 1) + ' of ' + steps.length}>
        {steps.map((item, index) => <i key={item.title} className={index <= step ? 'current' : ''}/>)}
      </div>
      <div className="guide-actions">
        <button type="button" onClick={onClose}>Skip</button>
        <button type="button" className="guide-next" onClick={() => step === steps.length - 1 ? onClose() : setStep(step + 1)}>
          {step === steps.length - 1 ? 'Finish' : 'Next'} <Icon name="chevronRight" size={18}/>
        </button>
      </div>
    </div>
  </dialog>;
}
