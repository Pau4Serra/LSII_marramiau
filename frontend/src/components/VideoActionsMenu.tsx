import { KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react';
import './VideoActionsMenu.css';

interface VideoActionsMenuProps {
  videoTitle: string;
  onEdit: () => void;
  onDelete: () => void;
  // Opcional: obre la pàgina d'analítiques del vídeo
  onViewAnalytics?: () => void;
}

// Menú de tres punts per gestionar un vídeo propi (editar detalls, veure analítiques o eliminar-lo)
export default function VideoActionsMenu({ videoTitle, onEdit, onDelete, onViewAnalytics }: VideoActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: globalThis.MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  // La targeta del vídeo és clicable: els clics del menú no han d'obrir el vídeo
  const stop = (event: MouseEvent | KeyboardEvent) => event.stopPropagation();

  const choose = (action: () => void) => (event: MouseEvent) => {
    event.stopPropagation();
    setOpen(false);
    action();
  };

  return (
    <div className="video-actions" ref={containerRef} onClick={stop} onKeyDown={stop}>
      <button
        type="button"
        className="video-actions-toggle"
        aria-label={`More actions for ${videoTitle}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>
      {open && (
        <div className="video-actions-menu" role="menu" aria-label={`Actions for ${videoTitle}`}>
          <button type="button" role="menuitem" onClick={choose(onEdit)}>
            Edit details
          </button>
          {onViewAnalytics && (
            <button type="button" role="menuitem" onClick={choose(onViewAnalytics)}>
              View analytics
            </button>
          )}
          <button type="button" role="menuitem" className="video-actions-delete" onClick={choose(onDelete)}>
            Delete video
          </button>
        </div>
      )}
    </div>
  );
}
