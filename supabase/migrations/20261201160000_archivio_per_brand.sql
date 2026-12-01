-- Archivio separato per brand (prova dal vivo del 01/12/2026): i reel del
-- brand di prova comparivano nell'Archivio e tra i salvati di FisioAccordo,
-- perché generated_contents non sapeva di quale brand fosse un contenuto.
-- Lo stesso per lo storico dell'Analisi competitor: sotto il brand di prova
-- c'era l'analisi fatta per FisioAccordo, con le sue «Opportunità per te».
-- Il sito funziona anche prima di questa migrazione (salva senza brand e
-- mostra tutto); dopo, ogni brand vede i suoi contenuti più quelli senza brand.
-- ON DELETE CASCADE come produced_carousels e virali_copioni: un brand
-- eliminato si porta via il suo archivio, invece di farlo comparire negli altri.

ALTER TABLE public.generated_contents
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_generated_contents_user_brand
  ON public.generated_contents (user_id, brand_id, created_at DESC);

-- Contenuti già salvati: si assegnano solo quando il brand è certo.
-- Al 01/12/2026: 33 righe, tutte assegnate, nessun disaccordo fra le regole.

-- 1) Chi ha un solo brand.
UPDATE public.generated_contents g
SET brand_id = b.id
FROM (
  SELECT user_id, min(id::text)::uuid AS id
  FROM public.brands
  GROUP BY user_id
  HAVING count(*) = 1
) b
WHERE g.brand_id IS NULL AND g.user_id = b.user_id;

-- 2) Lo storico delle generazioni indica un solo brand
--    (stesso titolo, o stesso tema entro 10 minuti).
UPDATE public.generated_contents g
SET brand_id = s.brand_id
FROM (
  SELECT g2.id, min(h.brand_id::text)::uuid AS brand_id
  FROM public.generated_contents g2
  JOIN public.generation_history h
    ON h.user_id = g2.user_id
   AND h.brand_id IS NOT NULL
   AND (
     lower(trim(h.title)) = lower(trim(g2.title))
     OR (h.topic = g2.topic AND abs(extract(epoch FROM h.created_at - g2.created_at)) < 600)
   )
  WHERE g2.brand_id IS NULL
  GROUP BY g2.id
  HAVING count(DISTINCT h.brand_id) = 1
) s
WHERE g.id = s.id AND g.brand_id IS NULL;

-- 3) Caroselli: il carosello prodotto con lo stesso titolo indica un solo brand.
UPDATE public.generated_contents g
SET brand_id = s.brand_id
FROM (
  SELECT g2.id, min(p.brand_id::text)::uuid AS brand_id
  FROM public.generated_contents g2
  JOIN public.produced_carousels p
    ON p.user_id = g2.user_id
   AND p.brand_id IS NOT NULL
   AND lower(trim(p.title)) = lower(trim(g2.title))
  WHERE g2.brand_id IS NULL
  GROUP BY g2.id
  HAVING count(DISTINCT p.brand_id) = 1
) s
WHERE g.id = s.id AND g.brand_id IS NULL;

-- 4) Quando è stato salvato, l'utente aveva un solo brand.
UPDATE public.generated_contents g
SET brand_id = s.brand_id
FROM (
  SELECT g2.id, min(x.id::text)::uuid AS brand_id
  FROM public.generated_contents g2
  JOIN public.brands x
    ON x.user_id = g2.user_id
   AND x.created_at <= g2.created_at
  WHERE g2.brand_id IS NULL
  GROUP BY g2.id
  HAVING count(*) = 1
) s
WHERE g.id = s.id AND g.brand_id IS NULL;

-- Storico dell'Analisi competitor.
ALTER TABLE public.competitor_analysis
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES public.brands(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_competitor_analysis_user_brand
  ON public.competitor_analysis (user_id, brand_id, created_at DESC);

-- Analisi già salvate (al 01/12/2026: 14 righe, 13 assegnabili così; quella
-- fatta quando l'utente aveva già 3 brand resta senza brand e si vede in tutti).
-- 1) Chi ha un solo brand.
UPDATE public.competitor_analysis c
SET brand_id = b.id
FROM (
  SELECT user_id, min(id::text)::uuid AS id
  FROM public.brands
  GROUP BY user_id
  HAVING count(*) = 1
) b
WHERE c.brand_id IS NULL AND c.user_id = b.user_id;

-- 2) Quando è stata fatta, l'utente aveva un solo brand.
UPDATE public.competitor_analysis c
SET brand_id = s.brand_id
FROM (
  SELECT c2.id, min(x.id::text)::uuid AS brand_id
  FROM public.competitor_analysis c2
  JOIN public.brands x
    ON x.user_id = c2.user_id
   AND x.created_at <= c2.created_at
  WHERE c2.brand_id IS NULL
  GROUP BY c2.id
  HAVING count(*) = 1
) s
WHERE c.id = s.id AND c.brand_id IS NULL;

NOTIFY pgrst, 'reload schema';
