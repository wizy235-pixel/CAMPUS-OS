import { useRef } from 'react';
import type { PointerEvent } from 'react';
import './auth-live.css';

export function LiveAuthArt() {
  const art = useRef<HTMLDivElement>(null);
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!art.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    art.current.style.setProperty('--px', ((event.clientX - rect.left) / rect.width - .5) * 14 + 'px');
    art.current.style.setProperty('--py', ((event.clientY - rect.top) / rect.height - .5) * 8 + 'px');
  }
  function reset() {
    art.current?.style.setProperty('--px', '0px');
    art.current?.style.setProperty('--py', '0px');
  }
  return <div ref={art} className="auth-live-art" aria-hidden="true" onPointerMove={move} onPointerLeave={reset}>
    <svg viewBox="0 0 360 126" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="live-ribbon" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#56b4ff" stopOpacity=".08"/><stop offset=".5" stopColor="#8fcaff" stopOpacity=".8"/><stop offset="1" stopColor="#665cff" stopOpacity=".1"/>
        </linearGradient>
        <radialGradient id="live-glow"><stop stopColor="#a3d8ff" stopOpacity=".85"/><stop offset="1" stopColor="#579bff" stopOpacity="0"/></radialGradient>
      </defs>
      <circle className="live-orb" cx="180" cy="54" r="48" fill="url(#live-glow)"/>
      <g className="live-wave" fill="none" stroke="url(#live-ribbon)">
        {Array.from({length: 10}, (_, i) => <path key={i} d={`M-30 ${85+i*4} C65 ${-30+i*5}, 112 ${10+i*4}, 184 ${63+i*3} S290 ${145-i*3}, 390 ${20+i*4}`} strokeWidth="1.2"/>)}
      </g>
      <g className="live-wave live-wave-second" fill="none" stroke="url(#live-ribbon)" opacity=".65">
        {Array.from({length: 6}, (_, i) => <path key={i} d={`M-20 ${45+i*5} C85 ${150-i*4}, 140 ${100-i*5}, 212 ${45+i*4} S305 ${-20+i*6}, 390 ${60+i*5}`} strokeWidth="1"/>)}
      </g>
    </svg>
  </div>;
}
