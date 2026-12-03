-- Crediti: registro di quello che ogni utente spende e tetto mensile
-- (revisione v7 del reparto social, 03/12/2026: nelle note l'utente non vede
-- quanto ha speso né quanto gli resta).
--
-- PROPOSTA, NON APPLICATA. Il sito funziona uguale prima e dopo questa
-- migrazione: finché non c'è, Impostazioni dice che il saldo arriverà, in alto
-- non compare nulla e in Admin il campo del tetto è disattivato con il perché.
-- Dopo, in alto si legge «Saldo: X crediti» (col tetto) o «Speso questo mese:
-- X crediti» (senza), e prima di generare compare un avviso se il costo
-- stimato supera il saldo. L'avviso non blocca.
--
-- PERCHÉ UNA TABELLA A PARTE (crediti_registro) E NON UNA SOMMA SU generation_history
-- Su generation_history l'utente ha SELECT e DELETE delle sue righe (lo
-- Storico ha il tasto per cancellarle): un conteggio fatto lì si azzera
-- svuotando lo Storico. Il registro invece:
-- - per il sito è in sola lettura: nessuna policy di scrittura per anon e
--   authenticated (e REVOKE delle scritture), lo scrive solo il database;
-- - non ha una chiave esterna verso generation_history: cancellare una riga
--   dello storico non tocca il registro;
-- - tiene i crediti congelati al momento della generazione: se lo studio
--   cambia motore dopo, il passato non cambia.
-- Lo riempiono:
-- - questa migrazione, dalle righe già nello storico (origine «storico»);
-- - un trigger AFTER INSERT su generation_history, per le righe nuove
--   (origine «trigger»). Tutte le generazioni passano già da logGeneration
--   (supabase/functions/_shared/historyLogger.ts): con il trigger la regola
--   resta una sola, nel database, e nessuna funzione può dimenticare di
--   scrivere il registro. Un errore del trigger non blocca mai lo storico:
--   diventa un avviso nei log del database.
-- Nel registro entrano solo le righe con almeno un'immagine.
--
-- LA REGOLA DEI CREDITI
-- È la stessa di src/lib/crediti.ts e deve dare gli stessi numeri: lo
-- controlla src/lib/__tests__/crediti.test.ts sui casi di crediti-casi.json,
-- eseguiti su Postgres da scripts/verifica-crediti-sql.mjs (l'impronta del
-- blocco qui sotto è scritta nei casi: se il blocco cambia, il test chiede di
-- rieseguire lo script).
-- 1. Contano solo le immagini fatte dal modello delle immagini. Le
--    generazioni di solo testo sono gratis, come dicono le Impostazioni; le
--    slide disegnate dallo strumento (metadata.layout = true) sono gratis; la
--    creazione del template del brand (template_genesis) non è nel listino
--    mostrato alle persone, quindi non conta.
-- 2. Le immagini si leggono solo nelle fasi in cui il modello ha lavorato:
--    produce-slides, resume-slides, regenerate-slide, scoperte-automatiche
--    (caroselli) e foto-storie (foto generate per le storie, registrate da
--    generate-carousel-images dal 03/12/2026). Dal campo metadata.immagini
--    delle righe nuove, altrimenti dal costo stimato scritto dal server, 0,04 $
--    a immagine (COST_NB2_IMAGE_1K). Al massimo 1000 immagini per riga.
-- 3. Il motore: metadata.image_model se c'è, altrimenti quello del brand
--    quando la riga entra nel registro (per le righe storiche: il motore di
--    oggi, perché prima non veniva registrato), altrimenti nano-2.
-- 4. Crediti = immagini × crediti a immagine del motore (nano-2 1, nano-pro 3,
--    gpt-2 5, stock 0; un motore sconosciuto vale come nano-2).
-- Lo stato della riga (success, partial, failed) non serve: una riga fallita
-- ha 0 immagini nel costo stimato.
--
-- Al 03/12/2026 (lettura dal database, sola lettura) entrerebbero 29 righe
-- storiche di 5 utenti: 117 immagini, 121 crediti, tutte di caroselli fatti
-- col modello (produce-slides, regenerate-slide, scoperte-automatiche),
-- l'ultima il 10/11/2026. Nessuna a dicembre: dopo la migrazione «Speso questo
-- mese» parte da 0 per tutti. Le foto generate per le storie prima di oggi
-- non sono nello storico (stanno solo in carousel_image_logs, senza un segno
-- sicuro che fossero storie) e non si contano.
--
-- TETTO MENSILE (crediti_tetti): uno per utente, lo imposta l'admin dalla
-- pagina Admin (crediti_imposta_tetto). Vuoto = nessun tetto. Il mese è quello
-- di Roma e riparte il 1° alle 00:00.
--
-- PER APPLICARLA: serve public.is_admin() (c'è dal 2026, user_roles) e le
-- tabelle brands e generation_history come sono oggi. Si applica una volta
-- sola; rieseguirla non duplica le righe (ON CONFLICT DO NOTHING).

-- >>> REGOLA DEI CREDITI (stessa di src/lib/crediti.ts)

CREATE OR REPLACE FUNCTION public.crediti_per_immagine(p_motore text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_motore
    WHEN 'nano-2' THEN 1
    WHEN 'nano-pro' THEN 3
    WHEN 'gpt-2' THEN 5
    WHEN 'stock' THEN 0
    ELSE 1 -- motore sconosciuto: vale il predefinito, nano-2
  END
$$;

CREATE OR REPLACE FUNCTION public.crediti_motore(p_metadata jsonb, p_motore_brand text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_metadata) = 'object'
     AND jsonb_typeof(p_metadata -> 'image_model') = 'string'
     AND (p_metadata ->> 'image_model') IN ('nano-2', 'nano-pro', 'gpt-2', 'stock')
      THEN p_metadata ->> 'image_model'
    WHEN p_motore_brand IN ('nano-2', 'nano-pro', 'gpt-2', 'stock')
      THEN p_motore_brand
    ELSE 'nano-2'
  END
$$;

CREATE OR REPLACE FUNCTION public.crediti_immagini(p_metadata jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_metadata IS NULL OR jsonb_typeof(p_metadata) <> 'object' THEN 0
    WHEN jsonb_typeof(p_metadata -> 'phase') IS DISTINCT FROM 'string' THEN 0
    WHEN (p_metadata ->> 'phase') NOT IN ('produce-slides', 'resume-slides', 'regenerate-slide', 'scoperte-automatiche', 'foto-storie') THEN 0
    WHEN (p_metadata -> 'layout') = 'true'::jsonb THEN 0
    WHEN jsonb_typeof(p_metadata -> 'immagini') = 'number'
      THEN least(1000, greatest(0, round((p_metadata ->> 'immagini')::numeric)))::integer
    WHEN jsonb_typeof(p_metadata -> 'estimated_cost_usd') = 'number'
      THEN least(1000, greatest(0, round(round((p_metadata ->> 'estimated_cost_usd')::numeric, 4) / 0.04)))::integer
    ELSE 0
  END
$$;

CREATE OR REPLACE FUNCTION public.crediti_di_generazione(p_metadata jsonb, p_motore_brand text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT public.crediti_immagini(p_metadata)
       * public.crediti_per_immagine(public.crediti_motore(p_metadata, p_motore_brand))
$$;

-- <<< REGOLA DEI CREDITI

-- Inizio del mese di Roma (il tetto e il «speso questo mese» ripartono da qui).
CREATE OR REPLACE FUNCTION public.crediti_inizio_mese(p_quando timestamptz DEFAULT now())
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT date_trunc('month', p_quando AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'Europe/Rome'
$$;

-- ── Registro ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.crediti_registro (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  -- La riga di generation_history da cui viene. Niente chiave esterna: se
  -- l'utente cancella la riga dello storico, il registro resta.
  generation_id uuid NOT NULL UNIQUE,
  generation_type text NOT NULL,
  fase text,
  motore text NOT NULL,
  immagini integer NOT NULL CHECK (immagini >= 0),
  crediti integer NOT NULL CHECK (crediti >= 0),
  generato_il timestamptz NOT NULL,
  registrato_il timestamptz NOT NULL DEFAULT now(),
  origine text NOT NULL CHECK (origine IN ('storico', 'trigger'))
);

CREATE INDEX IF NOT EXISTS idx_crediti_registro_utente_data
  ON public.crediti_registro (user_id, generato_il DESC);

ALTER TABLE public.crediti_registro ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crediti_registro: ognuno legge le sue righe" ON public.crediti_registro;
CREATE POLICY "crediti_registro: ognuno legge le sue righe"
  ON public.crediti_registro FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "crediti_registro: l'admin legge tutto" ON public.crediti_registro;
CREATE POLICY "crediti_registro: l'admin legge tutto"
  ON public.crediti_registro FOR SELECT TO authenticated
  USING (public.is_admin());

-- In sola lettura per il sito: nessuna policy di scrittura e niente permessi.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.crediti_registro FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.crediti_registro FROM anon;
GRANT SELECT ON public.crediti_registro TO authenticated;

-- ── Trigger: le generazioni nuove entrano nel registro ───────────────────

CREATE OR REPLACE FUNCTION public.crediti_registra_generazione()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_motore_brand text;
BEGIN
  BEGIN
    IF public.crediti_immagini(NEW.metadata) > 0 THEN
      SELECT b.image_model INTO v_motore_brand FROM public.brands b WHERE b.id = NEW.brand_id;
      INSERT INTO public.crediti_registro
        (user_id, brand_id, generation_id, generation_type, fase, motore, immagini, crediti, generato_il, origine)
      VALUES (
        NEW.user_id,
        NEW.brand_id,
        NEW.id,
        NEW.generation_type,
        NEW.metadata ->> 'phase',
        public.crediti_motore(NEW.metadata, v_motore_brand),
        public.crediti_immagini(NEW.metadata),
        public.crediti_di_generazione(NEW.metadata, v_motore_brand),
        NEW.created_at,
        'trigger'
      )
      ON CONFLICT (generation_id) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Il registro non deve mai far perdere una riga dello storico.
    RAISE WARNING 'crediti_registro: generazione % non registrata (%)', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.crediti_registra_generazione() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS crediti_registra_generazione ON public.generation_history;
CREATE TRIGGER crediti_registra_generazione
  AFTER INSERT ON public.generation_history
  FOR EACH ROW EXECUTE FUNCTION public.crediti_registra_generazione();

-- ── Righe storiche (dopo il trigger: nessuna riga persa nel mezzo) ───────

INSERT INTO public.crediti_registro
  (user_id, brand_id, generation_id, generation_type, fase, motore, immagini, crediti, generato_il, origine)
SELECT
  h.user_id,
  h.brand_id,
  h.id,
  h.generation_type,
  h.metadata ->> 'phase',
  public.crediti_motore(h.metadata, b.image_model),
  public.crediti_immagini(h.metadata),
  public.crediti_di_generazione(h.metadata, b.image_model),
  h.created_at,
  'storico'
FROM public.generation_history h
LEFT JOIN public.brands b ON b.id = h.brand_id
WHERE public.crediti_immagini(h.metadata) > 0
ON CONFLICT (generation_id) DO NOTHING;

-- ── Tetto mensile ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.crediti_tetti (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tetto_mensile integer NOT NULL CHECK (tetto_mensile BETWEEN 0 AND 1000000),
  aggiornato_da uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  aggiornato_il timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.crediti_tetti ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "crediti_tetti: ognuno legge il suo" ON public.crediti_tetti;
CREATE POLICY "crediti_tetti: ognuno legge il suo"
  ON public.crediti_tetti FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "crediti_tetti: l'admin legge tutto" ON public.crediti_tetti;
CREATE POLICY "crediti_tetti: l'admin legge tutto"
  ON public.crediti_tetti FOR SELECT TO authenticated
  USING (public.is_admin());

-- Si scrive solo con crediti_imposta_tetto (controlla che sia l'admin).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.crediti_tetti FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.crediti_tetti FROM anon;
GRANT SELECT ON public.crediti_tetti TO authenticated;

-- ── Funzioni per il sito ─────────────────────────────────────────────────

-- Saldo di chi chiama: crediti spesi nel mese e tetto (NULL = nessun tetto).
-- SECURITY INVOKER: legge con i permessi dell'utente, quindi solo le sue righe.
CREATE OR REPLACE FUNCTION public.crediti_saldo()
RETURNS TABLE (speso_mese integer, tetto_mensile integer, dal timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    coalesce((
      SELECT sum(r.crediti)
      FROM public.crediti_registro r
      WHERE r.user_id = auth.uid() AND r.generato_il >= public.crediti_inizio_mese()
    ), 0)::integer,
    (SELECT t.tetto_mensile FROM public.crediti_tetti t WHERE t.user_id = auth.uid()),
    public.crediti_inizio_mese()
$$;

-- Admin: per ogni utente, studi, crediti spesi nel mese e tetto.
CREATE OR REPLACE FUNCTION public.crediti_admin_elenco()
RETURNS TABLE (user_id uuid, email text, studi text, speso_mese integer, tetto_mensile integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Solo l''amministratore vede i crediti di tutti gli utenti.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    u.id,
    u.email::text,
    (SELECT string_agg(b.nome_business, ', ' ORDER BY b.created_at) FROM public.brands b WHERE b.user_id = u.id),
    coalesce((
      SELECT sum(r.crediti)
      FROM public.crediti_registro r
      WHERE r.user_id = u.id AND r.generato_il >= public.crediti_inizio_mese()
    ), 0)::integer,
    t.tetto_mensile
  FROM auth.users u
  LEFT JOIN public.crediti_tetti t ON t.user_id = u.id
  ORDER BY 4 DESC, 2;
END;
$$;

-- Admin: imposta il tetto mensile di un utente. NULL = nessun tetto.
CREATE OR REPLACE FUNCTION public.crediti_imposta_tetto(p_user_id uuid, p_tetto integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Solo l''amministratore può impostare il tetto dei crediti.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Manca l''utente: ricarica la pagina e riprova.';
  END IF;
  IF p_tetto IS NULL THEN
    DELETE FROM public.crediti_tetti t WHERE t.user_id = p_user_id;
    RETURN NULL;
  END IF;
  IF p_tetto < 0 OR p_tetto > 1000000 THEN
    RAISE EXCEPTION 'Il tetto va da 0 a 1.000.000 crediti.';
  END IF;
  INSERT INTO public.crediti_tetti AS t (user_id, tetto_mensile, aggiornato_da, aggiornato_il)
  VALUES (p_user_id, p_tetto, auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE
    SET tetto_mensile = EXCLUDED.tetto_mensile,
        aggiornato_da = EXCLUDED.aggiornato_da,
        aggiornato_il = now();
  RETURN p_tetto;
END;
$$;

REVOKE ALL ON FUNCTION public.crediti_saldo() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crediti_admin_elenco() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crediti_imposta_tetto(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crediti_saldo() TO authenticated;
GRANT EXECUTE ON FUNCTION public.crediti_admin_elenco() TO authenticated;
GRANT EXECUTE ON FUNCTION public.crediti_imposta_tetto(uuid, integer) TO authenticated;
