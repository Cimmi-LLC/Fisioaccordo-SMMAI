#!/usr/bin/env node
// Verifica della migrazione dei crediti su un Postgres vero, senza toccare il
// database del progetto (revisione v7, 03/12/2026).
//
// Cosa fa, su un Postgres in memoria (PGlite):
// 1. crea quello che la migrazione si aspetta di trovare su Supabase
//    (auth.users, auth.uid(), brands, generation_history, user_roles,
//    is_admin(), i ruoli anon e authenticated) e qualche riga di storico;
// 2. esegue la migrazione 20261203120000_crediti_registro.sql;
// 3. esegue la regola SQL sui casi di src/lib/__tests__/crediti-casi.json e
//    scrive i risultati nel file, con l'impronta del blocco della regola:
//    crediti.test.ts confronta questi numeri con quelli di src/lib/crediti.ts;
// 4. prova registro, trigger, permessi, saldo e tetto, e si ferma al primo
//    controllo che non torna.
//
// PGlite non è una dipendenza del progetto (e node_modules qui è condiviso):
// si installa in una cartella a parte e si passa il percorso.
//   mkdir /tmp/pglite && cd /tmp/pglite && npm init -y && npm i @electric-sql/pglite@0.5.16
//   PGLITE=/tmp/pglite/node_modules/@electric-sql/pglite/dist/index.js node scripts/verifica-crediti-sql.mjs
//
// Con --solo-controllo non riscrive il file dei casi: dice solo se i numeri
// salvati sono ancora quelli che dà la migrazione.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RADICE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRAZIONE = resolve(RADICE, 'supabase/migrations/20261203120000_crediti_registro.sql');
const CASI = resolve(RADICE, 'src/lib/__tests__/crediti-casi.json');
const soloControllo = process.argv.includes('--solo-controllo');

/** Il blocco della regola (fra i due segni) e la sua impronta: la stessa che calcola crediti.test.ts. */
function bloccoRegola(sql) {
  const testo = sql.replace(/\r\n/g, '\n');
  const inizio = testo.indexOf('-- >>> REGOLA DEI CREDITI');
  const fine = testo.indexOf('-- <<< REGOLA DEI CREDITI');
  if (inizio < 0 || fine < inizio) throw new Error('Nella migrazione mancano i segni della regola dei crediti.');
  const blocco = testo.slice(inizio, fine);
  return { blocco, impronta: createHash('sha256').update(blocco).digest('hex') };
}

const percorso = process.env.PGLITE;
if (!percorso) {
  console.error('Manca PGLITE: il percorso di @electric-sql/pglite (vedi in cima al file).');
  process.exit(2);
}
const { PGlite } = await import(pathToFileURL(percorso).href);

const db = new PGlite();
const UTENTE_A = '00000000-0000-4000-8000-00000000000a';
const UTENTE_B = '00000000-0000-4000-8000-00000000000b';
const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const BRAND_A = '00000000-0000-4000-8000-0000000000a1';
const BRAND_B = '00000000-0000-4000-8000-0000000000b1';

let controlli = 0;
function deve(condizione, cosa) {
  controlli++;
  if (!condizione) {
    console.error('NON TORNA: ' + cosa);
    process.exit(1);
  }
}
async function riga(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function come(utente, fn) {
  await db.exec(`SELECT set_config('request.jwt.claim.sub', '${utente}', false); SET ROLE authenticated;`);
  try { return await fn(); } finally { await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`); }
}
async function fallisce(fn) {
  try { await fn(); return null; } catch (e) { return e instanceof Error ? e.message : String(e); }
}

// 1. Quello che su Supabase c'è già (solo le colonne che servono).
await db.exec(`
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  GRANT USAGE ON SCHEMA public TO anon, authenticated;

  CREATE TABLE public.brands (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id),
    nome_business text, image_model text DEFAULT 'nano-2', genome jsonb, created_at timestamptz DEFAULT now()
  );
  CREATE TABLE public.generation_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
    generation_type text NOT NULL CHECK (generation_type = ANY (ARRAY['post','carousel','story','reel','competitor','viral_analysis','image_swap','expand_topic','template_genesis'])),
    topic text, title text, preview jsonb DEFAULT '{}', metadata jsonb DEFAULT '{}',
    status text NOT NULL DEFAULT 'success' CHECK (status = ANY (ARRAY['success','failed','partial'])),
    error_message text, created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE public.generation_history ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "users see own history" ON public.generation_history FOR SELECT USING (auth.uid() = user_id);
  CREATE POLICY "users delete own history" ON public.generation_history FOR DELETE USING (auth.uid() = user_id);
  GRANT SELECT, DELETE ON public.generation_history TO authenticated;

  CREATE TABLE public.user_roles (user_id uuid PRIMARY KEY REFERENCES auth.users(id), role text NOT NULL CHECK (role = 'admin'));
  CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') $$;

  INSERT INTO auth.users VALUES ('${UTENTE_A}', 'studio-a@esempio.invalid'), ('${UTENTE_B}', 'studio-b@esempio.invalid'), ('${ADMIN}', 'admin@esempio.invalid');
  INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin');
  INSERT INTO public.brands (id, user_id, nome_business, image_model) VALUES
    ('${BRAND_A}', '${UTENTE_A}', 'Studio di prova A', 'nano-pro'),
    ('${BRAND_B}', '${UTENTE_B}', 'Studio di prova B', 'nano-2');

  -- Storico già presente prima della migrazione.
  INSERT INTO public.generation_history (user_id, brand_id, generation_type, metadata, created_at) VALUES
    ('${UTENTE_A}', '${BRAND_A}', 'carousel', '{"phase":"produce-slides","estimated_cost_usd":0.2}', now()),
    ('${UTENTE_A}', '${BRAND_A}', 'carousel', '{"phase":"produce-slides","layout":true,"estimated_cost_usd":0}', now()),
    ('${UTENTE_A}', '${BRAND_A}', 'post', '{"postType":"post-singolo"}', now()),
    ('${UTENTE_A}', '${BRAND_A}', 'carousel', '{"phase":"regenerate-slide","estimated_cost_usd":0.04}', '2026-07-23 18:00+00'),
    ('${UTENTE_B}', NULL, 'carousel', '{"phase":"scoperte-automatiche","estimated_cost_usd":0.24}', now());
`);

// 2. La migrazione, così com'è nel repo.
const sqlMigrazione = readFileSync(MIGRAZIONE, 'utf8');
await db.exec(sqlMigrazione);
// Rieseguirla non deve duplicare nulla.
await db.exec(sqlMigrazione);

// 3. La regola sui casi d'esempio.
const { impronta } = bloccoRegola(sqlMigrazione);
const file = JSON.parse(readFileSync(CASI, 'utf8'));
const versione = (await riga('SELECT version() AS v')).v.split(' on ')[0];
let diversi = 0;
for (const caso of file.casi) {
  const r = await riga(
    `SELECT public.crediti_immagini($1::jsonb) AS immagini,
            public.crediti_motore($1::jsonb, $2) AS motore,
            public.crediti_di_generazione($1::jsonb, $2) AS crediti`,
    [caso.metadata === null ? null : JSON.stringify(caso.metadata), caso.motore_brand],
  );
  const sql = { immagini: r.immagini, motore: r.motore, crediti: r.crediti };
  if (JSON.stringify(sql) !== JSON.stringify(caso.sql)) diversi++;
  caso.sql = sql;
}
if (soloControllo) {
  deve(file.impronta_regola_sql === impronta, 'il file dei casi è stato scritto con un\'altra versione della regola SQL');
  deve(diversi === 0, `${diversi} casi danno numeri diversi da quelli salvati`);
} else {
  file.impronta_regola_sql = impronta;
  file.eseguito_con = `PGlite (${versione})`;
  writeFileSync(CASI, JSON.stringify(file, null, 2) + '\n');
}

// 4. Registro, trigger, permessi, saldo, tetto.
const n = async (sql, params) => Number((await riga(sql, params)).n);

deve(await n(`SELECT count(*) AS n FROM public.crediti_registro WHERE origine = 'storico'`) === 3,
  'le righe storiche con immagini sono 3 (produce-slides, regenerate-slide, scoperta), non le altre');
deve(await n(`SELECT crediti AS n FROM public.crediti_registro WHERE fase = 'produce-slides'`) === 15,
  'carosello di 5 immagini col brand su Nano Banana Pro = 15 crediti');
deve(await n(`SELECT crediti AS n FROM public.crediti_registro WHERE fase = 'scoperte-automatiche'`) === 6,
  'riga senza brand: motore predefinito, 6 immagini = 6 crediti');

// Trigger: le righe nuove entrano da sole, quelle senza immagini no.
await db.exec(`
  INSERT INTO public.generation_history (user_id, brand_id, generation_type, metadata) VALUES
    ('${UTENTE_A}', '${BRAND_A}', 'story', '{"phase":"foto-storie","immagini":2,"image_model":"nano-2"}'),
    ('${UTENTE_A}', '${BRAND_A}', 'reel', '{"professione":"fisioterapista"}');
`);
deve(await n(`SELECT count(*) AS n FROM public.crediti_registro WHERE origine = 'trigger'`) === 1, 'il trigger registra solo la riga con immagini');
deve(await n(`SELECT crediti AS n FROM public.crediti_registro WHERE fase = 'foto-storie'`) === 2,
  'foto delle storie: vale il motore scritto nella riga (2 × Nano Banana 2), non quello del brand');

// Un errore nel registro non deve far perdere la riga dello storico.
await db.exec(`ALTER TABLE public.crediti_registro ADD CONSTRAINT prova_rifiuto CHECK (motore <> 'gpt-2')`);
await db.exec(`INSERT INTO public.generation_history (user_id, brand_id, generation_type, title, metadata) VALUES
  ('${UTENTE_B}', '${BRAND_B}', 'story', 'riga di prova del rifiuto', '{"phase":"foto-storie","immagini":1,"image_model":"gpt-2"}')`);
deve(await n(`SELECT count(*) AS n FROM public.generation_history WHERE title = 'riga di prova del rifiuto'`) === 1,
  'lo storico tiene la riga anche se il registro la rifiuta');
await db.exec(`ALTER TABLE public.crediti_registro DROP CONSTRAINT prova_rifiuto`);

// L'utente svuota lo Storico: il registro resta.
const primaDiCancellare = await n(`SELECT count(*) AS n FROM public.crediti_registro WHERE user_id = '${UTENTE_A}'`);
await come(UTENTE_A, () => db.exec(`DELETE FROM public.generation_history`));
deve(await n(`SELECT count(*) AS n FROM public.generation_history WHERE user_id = '${UTENTE_A}'`) === 0, 'l\'utente può svuotare il suo storico');
deve(await n(`SELECT count(*) AS n FROM public.crediti_registro WHERE user_id = '${UTENTE_A}'`) === primaDiCancellare,
  'svuotare lo storico non tocca il registro');

// Il sito non scrive il registro né i tetti.
for (const tentativo of [
  `INSERT INTO public.crediti_registro (user_id, generation_id, generation_type, motore, immagini, crediti, generato_il, origine)
     VALUES ('${UTENTE_A}', gen_random_uuid(), 'post', 'nano-2', 0, 0, now(), 'trigger')`,
  `UPDATE public.crediti_registro SET crediti = 0`,
  `DELETE FROM public.crediti_registro`,
  `INSERT INTO public.crediti_tetti (user_id, tetto_mensile) VALUES ('${UTENTE_A}', 999999)`,
  `DELETE FROM public.crediti_tetti`,
]) {
  deve((await fallisce(() => come(UTENTE_A, () => db.exec(tentativo))))?.includes('permission denied'), 'il sito non può: ' + tentativo.split('\n')[0]);
}

// Ognuno vede solo le sue righe; l'admin tutte.
deve(await come(UTENTE_B, () => n(`SELECT count(*) AS n FROM public.crediti_registro`)) === 1, 'l\'utente B vede solo le sue righe');
deve(await come(ADMIN, () => n(`SELECT count(*) AS n FROM public.crediti_registro`)) === 4, 'l\'admin vede tutte le righe');

// Saldo: senza tetto, solo il mese di Roma.
const saldoA = await come(UTENTE_A, () => riga(`SELECT * FROM public.crediti_saldo()`));
deve(saldoA.speso_mese === 15 + 2 && saldoA.tetto_mensile === null,
  `saldo di A: 17 crediti spesi nel mese (la riga di luglio non conta), nessun tetto; arrivato ${JSON.stringify(saldoA)}`);
deve((await riga(`SELECT public.crediti_inizio_mese('2026-12-01 00:30+01') = '2026-12-01 00:00+01' AS ok`)).ok,
  'il mese parte alla mezzanotte di Roma');
deve((await riga(`SELECT public.crediti_inizio_mese('2026-11-30 23:30+00') = '2026-12-01 00:00+01' AS ok`)).ok,
  'le 23:30 UTC del 30/11 sono già dicembre a Roma');

// Tetto: solo l'admin lo imposta; vuoto = nessun tetto.
deve((await fallisce(() => come(UTENTE_A, () => db.query(`SELECT public.crediti_imposta_tetto($1, 1000)`, [UTENTE_A]))))?.includes('Solo l\'amministratore'),
  'un utente non si imposta il tetto');
deve((await fallisce(() => come(UTENTE_A, () => db.query(`SELECT * FROM public.crediti_admin_elenco()`))))?.includes('Solo l\'amministratore'),
  'un utente non vede l\'elenco dei crediti');
await come(ADMIN, () => db.query(`SELECT public.crediti_imposta_tetto($1, 10)`, [UTENTE_A]));
const conTetto = await come(UTENTE_A, () => riga(`SELECT * FROM public.crediti_saldo()`));
deve(conTetto.speso_mese === 17 && conTetto.tetto_mensile === 10, 'A ora ha un tetto di 10 crediti');
deve(await come(UTENTE_B, () => n(`SELECT count(*) AS n FROM public.crediti_tetti`)) === 0, 'B non vede il tetto di A');
deve((await fallisce(() => come(ADMIN, () => db.query(`SELECT public.crediti_imposta_tetto($1, -1)`, [UTENTE_A]))))?.includes('Il tetto va da 0'),
  'tetto negativo rifiutato');
const elenco = await come(ADMIN, () => db.query(`SELECT * FROM public.crediti_admin_elenco()`));
const rigaA = elenco.rows.find((r) => r.user_id === UTENTE_A);
deve(elenco.rows.length === 3 && rigaA.speso_mese === 17 && rigaA.tetto_mensile === 10 && rigaA.studi === 'Studio di prova A',
  `elenco admin: tre utenti, A con 17 spesi e tetto 10; arrivato ${JSON.stringify(elenco.rows)}`);
await come(ADMIN, () => db.query(`SELECT public.crediti_imposta_tetto($1, NULL)`, [UTENTE_A]));
deve((await come(UTENTE_A, () => riga(`SELECT * FROM public.crediti_saldo()`))).tetto_mensile === null, 'tetto vuoto = nessun tetto');

// Anon non chiama le funzioni del saldo.
await db.exec(`SET ROLE anon`);
const anon = await fallisce(() => db.query(`SELECT * FROM public.crediti_saldo()`));
await db.exec(`RESET ROLE`);
deve(anon?.includes('permission denied'), 'anon non legge il saldo');

console.log(`Migrazione dei crediti: ${controlli} controlli a posto su ${versione}. ${file.casi.length} casi della regola ${soloControllo ? 'uguali a quelli salvati' : 'scritti in crediti-casi.json'}.`);
