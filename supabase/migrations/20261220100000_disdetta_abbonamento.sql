-- Disdetta dell'abbonamento dall'app (20/12/2026).
--
-- Decisione del titolare: per disdire basta un pulsante e una domanda sul
-- motivo («per darci la possibilità di migliorare»); la prima volta che uno
-- prova a disdire gli si offre un mese in regalo; poi si disdice in due clic.
--
-- Va applicata DOPO 20261211100000_abbonamento_e_crediti_acquistati.sql (usa
-- la tabella abbonamenti).
--
-- Chi scrive: solo la funzione disdetta-abbonamento (service role). Il sito
-- non legge queste tabelle: chiede lo stato alla funzione.
--
-- Non tocca accesso_app, accesso_mio, crediti_conti né crediti_saldo: chi ha
-- disdetto resta «abbonamento» finché Stripe non chiude l'abbonamento alla
-- fine del periodo pagato (lo dice stripe-webhook, come prima).

-- ── Sull'abbonamento: disdetta in corso e mese in regalo già dato ─────────
ALTER TABLE public.abbonamenti
  -- Disdetto: l'abbonamento resta attivo fino a questo giorno (fine del
  -- periodo pagato). Vuoto = nessuna disdetta in corso.
  ADD COLUMN IF NOT EXISTS disdetta_dal timestamptz,
  -- Quando ha accettato il mese in regalo: si dà una volta sola per account.
  ADD COLUMN IF NOT EXISTS mese_regalato_il timestamptz;

-- ── Le risposte alla domanda «perché disdici?» ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.abbonamento_disdette (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Gli stessi codici di supabase/functions/_shared/disdetta.ts (MOTIVI_DISDETTA).
  motivo text NOT NULL CHECK (motivo IN (
    'costa_troppo', 'la_uso_poco', 'contenuti', 'manca_funzione',
    'difficile', 'altro_strumento', 'chiudo_attivita', 'altro'
  )),
  -- Il testo libero, facoltativo.
  dettaglio text NOT NULL DEFAULT '' CHECK (char_length(dettaglio) <= 1000),
  -- A questa persona è stato offerto il mese in regalo?
  offerta_mostrata boolean NOT NULL DEFAULT false,
  -- in_sospeso: ha risposto e si è fermata lì; mese_regalato: ha accettato il
  -- mese e resta; disdetta: ha disdetto.
  esito text NOT NULL DEFAULT 'in_sospeso' CHECK (esito IN ('in_sospeso', 'mese_regalato', 'disdetta')),
  creata_il timestamptz NOT NULL DEFAULT now(),
  chiusa_il timestamptz
);
CREATE INDEX IF NOT EXISTS idx_abbonamento_disdette_utente ON public.abbonamento_disdette (user_id, creata_il DESC);

ALTER TABLE public.abbonamento_disdette ENABLE ROW LEVEL SECURITY;
-- I motivi li legge solo l'admin (pagina Admin, per migliorare l'app).
DROP POLICY IF EXISTS "abbonamento_disdette: l'admin legge tutto" ON public.abbonamento_disdette;
CREATE POLICY "abbonamento_disdette: l'admin legge tutto"
  ON public.abbonamento_disdette FOR SELECT TO authenticated
  USING (public.is_admin());
REVOKE ALL ON public.abbonamento_disdette FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.abbonamento_disdette TO authenticated;
