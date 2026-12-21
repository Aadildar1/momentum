import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Check({ checked, color, onClick, label }: { checked: boolean; color?: string; onClick: () => void; label: string }) {
  return (
    <button
      className={`check${checked ? ' on' : ''}`}
      style={color ? ({ '--c': color } as React.CSSProperties) : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={checked}
      aria-label={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M6 12.5l4 4L18 8.5" />
      </svg>
    </button>
  );
}

export function ProgressBar({ value }: { value: number | null }) {
  return (
    <div className="pbar" role="progressbar" aria-valuenow={Math.round((value ?? 0) * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
    </div>
  );
}
