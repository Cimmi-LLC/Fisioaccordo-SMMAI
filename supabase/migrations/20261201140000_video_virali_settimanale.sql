-- Video virali: la libreria si rilegge una volta a settimana invece che una
-- volta al mese (note revisione v4 del 27/11/2026: card vecchie di mesi).
--
-- Il giro «virali-avvia» era il 2 di ogni mese alle 3:00 (vedi
-- 20261101210000_video_virali_quota_gratuita.sql). Da qui: ogni lunedì alle
-- 3:00 UTC. Il comando resta quello di 20261103180000_cron_secret_dal_vault.sql:
-- cambia solo l'orario.
--
-- Sulla quota di Apify: ogni giro settimanale legge solo i video degli ultimi
-- 10 giorni (5 per account, invece di 30) e le inserzioni si cercano al
-- massimo una volta ogni 25 giorni (lo decide la funzione virali-raccolta).
-- La funzione si ferma da sola quando la quota del mese è finita.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'virali-avvia') THEN
    PERFORM cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname = 'virali-avvia'), schedule := '0 3 * * 1');
  END IF;
END
$$;
