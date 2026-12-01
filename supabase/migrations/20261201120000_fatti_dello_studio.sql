-- Note revisione v4 del reparto social (27/11/2026), «Fatti inventati sullo
-- studio»: chiesto «cosa succede e quanto dura la prima visita», lo script
-- rispondeva «La prima visita dura un'ora» senza che il Kit lo dicesse.
-- Campo libero del Brand Kit con i fatti veri dello studio (durata della
-- visita, come si prenota, orari): sono gli unici numeri sullo studio che i
-- generatori possono citare. Senza, non ne citano.
--
-- Il codice legge la colonna con select('*') e la tratta come vuota se manca:
-- funziona anche prima che questa migrazione sia applicata.

ALTER TABLE public.brands
  ADD COLUMN IF NOT EXISTS fatti_studio TEXT NOT NULL DEFAULT '';

NOTIFY pgrst, 'reload schema';
