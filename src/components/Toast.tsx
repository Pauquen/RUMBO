export function Toast({ mensaje, onClose }: { mensaje: string | null; onClose: () => void }) {
  if (!mensaje) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{mensaje}</span>
      <button type="button" onClick={onClose} aria-label="Cerrar aviso">
        ✕
      </button>
    </div>
  );
}
