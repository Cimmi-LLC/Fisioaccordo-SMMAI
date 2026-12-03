import React from 'react';

/**
 * Riquadro «Da rivedere»: promesse che un profilo sanitario non pubblica
 * (guarigione, risultati garantiti o duraturi, «senza farmaci», sintomi che
 * spariscono, tempi promessi) e cose che il brand ha scritto di non dire.
 * Le trova il server dopo la stesura (daRivedere in metodoCopy.ts): qui si
 * mostrano a chi pubblica o registra, con le parole esatte.
 */
const DaRivedere: React.FC<{
  voci?: string[] | null;
  /**
   * Correzioni già fatte dal server dopo la stesura («Ho corretto «martedì 7
   * gennaio» in «giovedì 7 gennaio»…»): si dicono sempre (revisione v5,
   * «quando corregge lo dice sempre»), nello stesso riquadro.
   */
  corrette?: string[] | null;
  quando?: string;
  className?: string;
}> = ({
  voci, corrette, quando = 'pubblicare', className = '',
}) => {
  const daRivedere = (voci || []).filter(Boolean);
  const fatte = (corrette || []).filter(Boolean);
  if (daRivedere.length === 0 && fatte.length === 0) return null;
  return (
    <div
      className={`rounded-xl p-3 text-left ${className}`}
      style={{ backgroundColor: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', color: 'var(--ink)' }}
    >
      {daRivedere.length > 0 && (
        <>
          <p className="text-[13px] font-bold">Da rivedere prima di {quando}</p>
          <p className="text-[12px] mb-1" style={{ color: 'var(--ink2)' }}>
            Nel testo sono rimaste promesse che un profilo sanitario non pubblica, o cose che il tuo brand non dice. Correggile a mano.
          </p>
          <ul className="list-disc pl-5 space-y-0.5 text-[12px]">
            {daRivedere.map((v, i) => <li key={i}>{v}</li>)}
          </ul>
        </>
      )}
      {fatte.length > 0 && (
        <div className={daRivedere.length > 0 ? 'mt-2' : ''} data-testid="correzioni-fatte">
          <p className="text-[13px] font-bold">Già corretto dallo strumento</p>
          <p className="text-[12px] mb-1" style={{ color: 'var(--ink2)' }}>
            Queste frasi le ho cambiate io dopo la scrittura: controlla che ti vadano bene.
          </p>
          <ul className="list-disc pl-5 space-y-0.5 text-[12px]">
            {fatte.map((v, i) => <li key={i}>{v}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
};

export default DaRivedere;
