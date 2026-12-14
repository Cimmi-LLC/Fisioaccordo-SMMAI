-- Abbonamento, prova gratuita e crediti comprati (11/12/2026).
--
-- Decisioni del titolare:
-- - 14 giorni di prova gratuita dall'iscrizione, senza carta;
-- - poi abbonamento base a 49 € al mese, pagato su Stripe;
-- - 200 crediti al mese compresi (anche nella prova);
-- - se il pagamento non va a buon fine l'app si ferma: niente generazioni e
--   niente pubblicazioni finché non si sistema;
-- - con il «coupon Fisioaccordo» l'abbonamento base costa 0 € (lo gestisce
--   Stripe: per l'app è un abbonamento attivo come gli altri);
-- - crediti in più a pacchetti (100, 500, 1.000), comprati su Stripe.
--
-- Va applicata DOPO 20261203120000_crediti_registro.sql (usa il registro).
--
-- Chi scrive queste tabelle: solo la funzione stripe-webhook (service role).
-- Il sito le legge con accesso_mio() e crediti_saldo().

-- ── Abbonamento di ogni utente ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.abbonamenti (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Fine della prova gratuita. Vuota = 14 giorni dall'iscrizione.
  prova_fine timestamptz,
  -- Esente: account che non paga mai (deciso a mano dall'admin).
  esente boolean NOT NULL DEFAULT false,
  stripe_customer_id text UNIQUE,
  stripe_subscription_id text UNIQUE,
  -- Lo stato come lo dice Stripe: active, trialing, past_due, unpaid,
  -- canceled, incomplete (addebito SEPA in corso), incomplete_expired, paused.
  stripe_stato text,
  periodo_fine timestamptz,
  coupon text,
  aggiornato_il timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.abbonamenti ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "abbonamenti: ognuno legge il suo" ON public.abbonamenti;
CREATE POLICY "abbonamenti: ognuno legge il suo"
  ON public.abbonamenti FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "abbonamenti: l'admin legge tutto" ON public.abbonamenti;
CREATE POLICY "abbonamenti: l'admin legge tutto"
  ON public.abbonamenti FOR SELECT TO authenticated
  USING (public.is_admin());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.abbonamenti FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.abbonamenti FROM anon;
GRANT SELECT ON public.abbonamenti TO authenticated;

-- Chi era già iscritto prima di oggi non si ferma di colpo: i suoi 14 giorni
-- partono da quando questa migrazione viene applicata.
INSERT INTO public.abbonamenti (user_id, prova_fine)
SELECT u.id, now() + interval '14 days'
  FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- ── Crediti comprati ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.crediti_acquisti (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  crediti integer NOT NULL CHECK (crediti > 0 AND crediti <= 1000000),
  importo_centesimi integer NOT NULL CHECK (importo_centesimi >= 0),
  -- La sessione di pagamento di Stripe: lo stesso pagamento non si conta due volte.
  stripe_session_id text NOT NULL UNIQUE,
  comprato_il timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crediti_acquisti_utente ON public.crediti_acquisti (user_id);

ALTER TABLE public.crediti_acquisti ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "crediti_acquisti: ognuno legge i suoi" ON public.crediti_acquisti;
CREATE POLICY "crediti_acquisti: ognuno legge i suoi"
  ON public.crediti_acquisti FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "crediti_acquisti: l'admin legge tutto" ON public.crediti_acquisti;
CREATE POLICY "crediti_acquisti: l'admin legge tutto"
  ON public.crediti_acquisti FOR SELECT TO authenticated
  USING (public.is_admin());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.crediti_acquisti FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.crediti_acquisti FROM anon;
GRANT SELECT ON public.crediti_acquisti TO authenticated;

-- ── Eventi di Stripe già letti (lo stesso evento può arrivare due volte) ──
CREATE TABLE IF NOT EXISTS public.stripe_eventi (
  id text PRIMARY KEY,
  tipo text NOT NULL,
  ricevuto_il timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stripe_eventi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_eventi FROM PUBLIC, anon, authenticated;

-- ── Chi può usare l'app ────────────────────────────────────────────────────
-- Crediti compresi ogni mese per chi non è admin.
CREATE OR REPLACE FUNCTION public.crediti_compresi_mese()
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$ SELECT 200 $$;

CREATE OR REPLACE FUNCTION public.utente_admin(p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_user AND role = 'admin')
$$;
REVOKE ALL ON FUNCTION public.utente_admin(uuid) FROM PUBLIC, anon, authenticated;

-- motivo: admin, esente, abbonamento, pagamento_in_corso, prova, prova_finita,
-- pagamento_fallito, abbonamento_chiuso.
-- «incomplete» dopo un pagamento finito su Stripe vuol dire addebito SEPA in
-- corso (si conferma in qualche giorno): l'app resta aperta; se l'addebito
-- non va, Stripe manda invoice.payment_failed e si passa a pagamento_fallito.
CREATE OR REPLACE FUNCTION public.accesso_app(p_user uuid)
RETURNS TABLE (consentito boolean, motivo text, prova_fine timestamptz, stripe_stato text, periodo_fine timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH u AS (
    SELECT
      au.id,
      coalesce(a.prova_fine, au.created_at + interval '14 days') AS prova_fine,
      coalesce(a.esente, false) AS esente,
      a.stripe_stato,
      a.periodo_fine
    FROM auth.users au
    LEFT JOIN public.abbonamenti a ON a.user_id = au.id
    WHERE au.id = p_user
  )
  SELECT
    CASE
      WHEN public.utente_admin(u.id) OR u.esente THEN true
      WHEN u.stripe_stato IN ('active', 'trialing', 'incomplete') THEN true
      WHEN u.stripe_stato IN ('past_due', 'unpaid') THEN false
      ELSE now() < u.prova_fine
    END,
    CASE
      WHEN public.utente_admin(u.id) THEN 'admin'
      WHEN u.esente THEN 'esente'
      WHEN u.stripe_stato IN ('active', 'trialing') THEN 'abbonamento'
      WHEN u.stripe_stato = 'incomplete' THEN 'pagamento_in_corso'
      WHEN u.stripe_stato IN ('past_due', 'unpaid') THEN 'pagamento_fallito'
      WHEN now() < u.prova_fine THEN 'prova'
      WHEN u.stripe_stato IS NOT NULL THEN 'abbonamento_chiuso'
      ELSE 'prova_finita'
    END,
    u.prova_fine,
    u.stripe_stato,
    u.periodo_fine
  FROM u
$$;
-- Solo le funzioni del server (service role) chiedono per un altro utente.
REVOKE ALL ON FUNCTION public.accesso_app(uuid) FROM PUBLIC, anon, authenticated;

-- Per il sito: lo stato di chi è collegato.
CREATE OR REPLACE FUNCTION public.accesso_mio()
RETURNS TABLE (consentito boolean, motivo text, prova_fine timestamptz, stripe_stato text, periodo_fine timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.accesso_app(auth.uid())
$$;
REVOKE ALL ON FUNCTION public.accesso_mio() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accesso_mio() TO authenticated;

-- ── Saldo: crediti del mese + crediti comprati ─────────────────────────────
-- I crediti del mese (200, o il tetto messo dall'admin) si usano per primi e
-- ripartono il 1° del mese (ora di Roma); quelli comprati non scadono e si
-- usano quando quelli del mese sono finiti. Gli admin senza tetto: nessun limite.
CREATE OR REPLACE FUNCTION public.crediti_conti(p_user uuid)
RETURNS TABLE (speso_mese integer, tetto_mensile integer, acquistati_residui integer, rimasti integer, dal timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tetto integer;
  v_admin boolean := public.utente_admin(p_user);
  v_speso integer;
  v_comprati integer;
  v_oltre integer;
BEGIN
  SELECT t.tetto_mensile INTO v_tetto FROM public.crediti_tetti t WHERE t.user_id = p_user;
  IF v_tetto IS NULL AND NOT v_admin THEN
    v_tetto := public.crediti_compresi_mese();
  END IF;

  SELECT coalesce(sum(r.crediti), 0)::integer INTO v_speso
    FROM public.crediti_registro r
   WHERE r.user_id = p_user AND r.generato_il >= public.crediti_inizio_mese();

  SELECT coalesce(sum(a.crediti), 0)::integer INTO v_comprati
    FROM public.crediti_acquisti a WHERE a.user_id = p_user;

  -- Quanto è andato oltre i crediti del mese, mese per mese (anche questo),
  -- dal mese del primo acquisto: è la parte pagata con i crediti comprati.
  IF v_tetto IS NULL OR v_comprati = 0 THEN
    v_oltre := 0;
  ELSE
    SELECT coalesce(sum(greatest(0, m.speso - v_tetto)), 0)::integer INTO v_oltre
      FROM (
        SELECT sum(r.crediti) AS speso
          FROM public.crediti_registro r
         WHERE r.user_id = p_user
           AND r.generato_il >= public.crediti_inizio_mese(
             (SELECT min(a.comprato_il) FROM public.crediti_acquisti a WHERE a.user_id = p_user))
         GROUP BY date_trunc('month', r.generato_il AT TIME ZONE 'Europe/Rome')
      ) m;
  END IF;

  speso_mese := v_speso;
  tetto_mensile := v_tetto;
  acquistati_residui := greatest(0, v_comprati - v_oltre);
  rimasti := CASE WHEN v_tetto IS NULL THEN NULL
                  ELSE greatest(0, v_tetto - v_speso) + greatest(0, v_comprati - v_oltre) END;
  dal := public.crediti_inizio_mese();
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.crediti_conti(uuid) FROM PUBLIC, anon, authenticated;

-- crediti_saldo() cambia forma (si aggiungono i crediti comprati e il resto):
-- va tolta e rifatta.
DROP FUNCTION IF EXISTS public.crediti_saldo();
CREATE FUNCTION public.crediti_saldo()
RETURNS TABLE (speso_mese integer, tetto_mensile integer, acquistati_residui integer, rimasti integer, dal timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.crediti_conti(auth.uid())
$$;
REVOKE ALL ON FUNCTION public.crediti_saldo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crediti_saldo() TO authenticated;
