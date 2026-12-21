import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export function InfoPopover({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <span className="info-popover" ref={root}>
      <button
        type="button"
        className="info-popover-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">i</span>
      </button>
      {open && (
        <span className="info-popover-card" id={id} role="dialog" aria-label={title}>
          <strong>{title}</strong>
          <span>{children}</span>
        </span>
      )}
    </span>
  );
}
