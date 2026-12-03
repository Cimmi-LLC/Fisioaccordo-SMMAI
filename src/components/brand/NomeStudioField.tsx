// Il nome dello studio nel Brand Kit, che va a capo invece di troncarsi.
//
// Revisione v5 (02/12/2026), Telefono: «A 390 px … Nel Kit il nome dello
// studio dentro il campo è troncato». Un campo su una riga taglia i nomi
// lunghi sui telefoni; qui il campo cresce di una riga quando serve e resta
// un campo di una sola riga logica (Invio non va a capo).
import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface Props {
  id: string;
  value: string;
  onChange: (valore: string) => void;
}

// In SSR e nei test useLayoutEffect avvisa: lì basta useEffect.
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const NomeStudioField: React.FC<Props> = ({ id, value, onChange }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const adatta = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, []);

  useLayout(() => { adatta(); }, [value, adatta]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => adatta());
    ro.observe(el);
    return () => ro.disconnect();
  }, [adatta]);

  return (
    <textarea
      ref={ref}
      id={id}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
      autoComplete="organization"
      className="block w-full resize-none overflow-hidden px-3 py-2 text-sm font-semibold leading-snug break-words focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--viola)]"
      style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 9, color: 'var(--ink)', minHeight: 40 }}
    />
  );
};

export default NomeStudioField;
