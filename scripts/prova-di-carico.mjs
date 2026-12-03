#!/usr/bin/env node
// Prova di carico delle generazioni lunghe (note revisione v4, riga 1
// «Tenuta sotto sforzo»; v5, priorità 2). Spiegazione e risultati attesi in
// docs/tenuta-sotto-sforzo.md.
//
// Lancia N generazioni insieme contro una funzione del server e, mentre
// girano, fa una lettura semplice del database ogni tot millisecondi: misura
// quanto durano le generazioni, quante falliscono e quanto rallenta il
// database sotto sforzo (il 27/11/2026 il database si è fermato proprio così).
//
// ATTENZIONE: contro la produzione si esegue SOLO con l'ok di Attilio.
// Senza --esegui lo script non chiama nulla. Con --a-secco stampa il piano.
//
//   node scripts/prova-di-carico.mjs --a-secco --funzione generate-content --quante 6 --brand <id>
//   node scripts/prova-di-carico.mjs --esegui  --funzione generate-content --quante 6 --brand <id>
//
// 30 storie insieme: il corpo di serie di generate-stories chiede 6 storie a
// chiamata, quindi 5 chiamate insieme fanno 30 storie:
//   node scripts/prova-di-carico.mjs --a-secco --funzione generate-stories --quante 5
//
// Variabili d'ambiente (mai stampate):
//   SUPABASE_URL         (o VITE_SUPABASE_URL)
//   SUPABASE_ANON_KEY    (o VITE_SUPABASE_PUBLISHABLE_KEY)
//   PROVA_EMAIL, PROVA_PASSWORD   account di prova che possiede il brand
//   (oppure PROVA_TOKEN: un access token già valido di quell'account)

import { readFileSync } from 'node:fs';

const FUNZIONI = {
  'generate-content': (brand) => ({
    topic: 'Mal di schiena da scrivania: tre abitudini da cambiare (prova di carico)',
    postType: 'carousel',
    numSlides: 5,
    brandId: brand,
  }),
  'generate-stories': () => ({
    messages: [{
      role: 'user',
      content: 'Scrivi 6 storie Instagram brevi per uno studio di fisioterapia sul mal di schiena da scrivania. Rispondi in JSON: {"storie":[{"testo":"..."}]}. (prova di carico)',
    }],
    max_tokens: 5000,
    json: true,
    tempo_massimo_s: 100,
  }),
  'generate-reel-script': (brand) => ({
    topic: 'Tre errori quando ti alleni con il mal di schiena (prova di carico)',
    brandId: brand,
    durata: 30,
  }),
  'generate-carousel-images': (brand) => ({
    slides: [
      { tipo: 'cover', keywords_stock: ['back pain', 'office'], titolo: 'Mal di schiena da scrivania' },
      { tipo: 'content', keywords_stock: ['posture', 'desk'], titolo: 'La sedia giusta' },
      { tipo: 'content', keywords_stock: ['stretching'], titolo: 'Due minuti ogni ora' },
    ],
    aspectRatio: '4:5',
    carouselId: `prova-carico-${Date.now()}`,
    brandId: brand,
  }),
  'find-trends': (brand) => ({
    niche: 'fisioterapia',
    platform: 'instagram',
    count: 5,
    brandId: brand,
  }),
};

// Cosa scrive nel database ogni funzione col corpo di serie (letto nel
// codice delle funzioni il 03/12/2026). Il corpo di generate-content NON
// chiede di salvare il post nei contenuti: quello lo chiede solo la pagina
// Post del sito.
const SCRITTURE = {
  'generate-content': [
    'storico delle generazioni (generation_history) e contatore dei limiti (api_rate_limits);',
    'una riga in produced_carousels per post, con le slide disegnate su storage (le avvia il server da solo).',
    'Nei contenuti salvati e in Archivio no: il corpo di serie non lo chiede.',
  ],
  'generate-stories': ['solo il contatore dei limiti (api_rate_limits): le storie non si salvano.'],
  'generate-reel-script': ['storico delle generazioni (generation_history) e contatore dei limiti (api_rate_limits).'],
  'generate-carousel-images': ['immagini su storage, registro delle immagini (carousel_image_logs) e contatore dei limiti (api_rate_limits).'],
  'find-trends': ['solo il contatore dei limiti (api_rate_limits).'],
};

const QUANTE_MAX = 20;

function leggiArgomenti(argv) {
  const a = {
    funzione: 'generate-content',
    quante: 3,
    brand: '',
    aSecco: false,
    esegui: false,
    letturaOgniMs: 2000,
    scaglioneMs: 0,
    tempoMassimoS: 180,
    corpo: '',
    soloLetture: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    switch (k) {
      case '--funzione': a.funzione = v; i++; break;
      case '--quante': a.quante = Number(v); i++; break;
      case '--brand': a.brand = v; i++; break;
      case '--lettura-ogni-ms': a.letturaOgniMs = Number(v); i++; break;
      case '--scaglione-ms': a.scaglioneMs = Number(v); i++; break;
      case '--tempo-massimo-s': a.tempoMassimoS = Number(v); i++; break;
      case '--corpo': a.corpo = v; i++; break;
      case '--solo-letture': a.soloLetture = Number(v); i++; break;
      case '--a-secco': a.aSecco = true; break;
      case '--esegui': a.esegui = true; break;
      case '--aiuto': case '-h': case '--help': a.aiuto = true; break;
      default: throw new Error(`Argomento sconosciuto: ${k} (usa --aiuto)`);
    }
  }
  return a;
}

const AIUTO = `Prova di carico delle generazioni lunghe.

  --funzione NOME         ${Object.keys(FUNZIONI).join(', ')} (o un'altra con --corpo)
  --quante N              generazioni lanciate insieme (1-${QUANTE_MAX}, di serie 3)
  --brand ID              brand dell'account di prova (serve a quasi tutte)
  --corpo FILE.json       corpo della richiesta da un file (sostituisce quello di serie)
  --scaglione-ms MS       pausa fra un lancio e l'altro (di serie 0: tutte insieme)
  --lettura-ogni-ms MS    una lettura del database ogni MS durante il carico (di serie 2000)
  --tempo-massimo-s S     tempo massimo di ogni generazione lato script (di serie 180)
  --a-secco               stampa il piano e non chiama nulla
  --solo-letture N        misura il database adesso, senza carico: N letture con la sola
                          chiave pubblica (nessuna generazione, nessuna scrittura,
                          nessun credito; non servono le credenziali)
  --esegui                esegue davvero (solo con l'ok di Attilio se è la produzione)

Esempio, 30 storie insieme (6 storie a chiamata × 5 chiamate):
  node scripts/prova-di-carico.mjs --a-secco --funzione generate-stories --quante 5
`;

function percentile(valori, p) {
  if (valori.length === 0) return null;
  const v = [...valori].sort((x, y) => x - y);
  const i = Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1));
  return v[i];
}

const sec = (ms) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)} s`);
const msS = (ms) => (ms == null ? '-' : `${Math.round(ms)} ms`);

function ambiente() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  return {
    url,
    anon,
    email: process.env.PROVA_EMAIL || '',
    password: process.env.PROVA_PASSWORD || '',
    token: process.env.PROVA_TOKEN || '',
  };
}

function corpoRichiesta(a) {
  if (a.corpo) return JSON.parse(readFileSync(a.corpo, 'utf8'));
  const fn = FUNZIONI[a.funzione];
  if (!fn) throw new Error(`Per ${a.funzione} non c'è un corpo di serie: passalo con --corpo file.json`);
  return fn(a.brand);
}

function stampaPiano(a, env, corpo) {
  const host = env.url ? new URL(env.url).host : '(manca SUPABASE_URL)';
  const durataStimata = Math.max(a.tempoMassimoS, 150);
  console.log('PIANO DELLA PROVA DI CARICO (a secco: nessuna chiamata)');
  console.log('');
  console.log(`  Progetto:            ${host}`);
  console.log(`  Funzione:            ${a.funzione}`);
  console.log(`  Generazioni insieme: ${a.quante}${a.scaglioneMs ? ` (una ogni ${a.scaglioneMs} ms)` : ' (tutte nello stesso istante)'}`);
  console.log(`  Brand di prova:      ${a.brand || '(nessuno)'}`);
  console.log(`  Lettura del database: GET /rest/v1/brands?select=id&id=eq.<brand>&limit=1 ogni ${a.letturaOgniMs} ms`);
  console.log(`                        (5 letture prima del carico per la base, poi durante, poi 5 dopo)`);
  console.log(`  Tempo massimo script: ${a.tempoMassimoS} s per generazione (il server chiude a 135 s, il gateway a 150 s)`);
  console.log(`  Durata massima stimata: circa ${Math.ceil((durataStimata + (a.quante * a.scaglioneMs) / 1000 + 20) / 60)} minuti`);
  console.log(`  Accesso:             ${env.token ? 'PROVA_TOKEN presente' : env.email && env.password ? 'PROVA_EMAIL e PROVA_PASSWORD presenti' : 'MANCANO le credenziali dell\'account di prova'}`);
  console.log(`  Chiave pubblica:     ${env.anon ? 'presente' : 'MANCANTE'}`);
  console.log('');
  console.log('  Corpo di ogni richiesta:');
  console.log(JSON.stringify(corpo, null, 2).split('\n').map((r) => '    ' + r).join('\n'));
  console.log('');
  const scritture = a.corpo ? null : SCRITTURE[a.funzione];
  console.log('  Cosa scrive nel database:');
  for (const r of scritture || ['quello che scrive questa funzione col corpo passato: controllalo nel suo codice.']) console.log(`    ${r}`);
  if (a.funzione === 'generate-stories' && !a.corpo) console.log(`  Storie in tutto: ${a.quante * 6} (6 a chiamata).`);
  console.log('  Da cancellare dopo la prova: le righe del brand di prova create in questa finestra.');
  console.log('');
  console.log('  Per eseguirla davvero: --esegui (contro la produzione solo con l\'ok di Attilio).');
}

async function accedi(env) {
  if (env.token) return env.token;
  const r = await fetch(`${env.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.email, password: env.password }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.access_token) throw new Error(`Accesso dell'account di prova non riuscito (HTTP ${r.status})`);
  return j.access_token;
}

async function lettura(env, token, brand) {
  const inizio = performance.now();
  const filtro = brand ? `&id=eq.${encodeURIComponent(brand)}` : '';
  try {
    const r = await fetch(`${env.url}/rest/v1/brands?select=id${filtro}&limit=1`, {
      headers: { apikey: env.anon, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(60_000),
    });
    await r.text();
    return { ms: performance.now() - inizio, status: r.status };
  } catch (e) {
    return { ms: performance.now() - inizio, status: 0, errore: e?.name || String(e) };
  }
}

async function generazione(env, token, a, corpo, n, t0) {
  const partenza = performance.now();
  try {
    const r = await fetch(`${env.url}/functions/v1/${a.funzione}`, {
      method: 'POST',
      headers: { apikey: env.anon, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(a.tempoMassimoS * 1000),
    });
    const testo = await r.text();
    let j = null;
    try { j = JSON.parse(testo); } catch { /* non JSON */ }
    const errore = !r.ok ? `HTTP ${r.status}` : j?.error ? String(j.error).slice(0, 140) : null;
    return { n, inizioS: (partenza - t0) / 1000, ms: performance.now() - partenza, status: r.status, errore };
  } catch (e) {
    return { n, inizioS: (partenza - t0) / 1000, ms: performance.now() - partenza, status: 0, errore: e?.name === 'TimeoutError' ? `nessuna risposta in ${a.tempoMassimoS} s` : String(e).slice(0, 140) };
  }
}

function riassuntoLetture(nome, letture) {
  const ok = letture.filter((l) => l.status >= 200 && l.status < 300).map((l) => l.ms);
  const ko = letture.length - ok.length;
  console.log(`  ${nome.padEnd(8)} ${String(letture.length).padStart(3)} letture  mediana ${msS(percentile(ok, 50))}  p95 ${msS(percentile(ok, 95))}  massimo ${msS(ok.length ? Math.max(...ok) : null)}  fallite ${ko}`);
}

async function main() {
  const a = leggiArgomenti(process.argv.slice(2));
  if (a.aiuto) { console.log(AIUTO); return; }
  if (!Number.isInteger(a.quante) || a.quante < 1 || a.quante > QUANTE_MAX) throw new Error(`--quante deve essere fra 1 e ${QUANTE_MAX}`);
  if (!(a.letturaOgniMs >= 250)) throw new Error('--lettura-ogni-ms almeno 250');
  const env = ambiente();

  if (a.soloLetture) {
    if (!Number.isInteger(a.soloLetture) || a.soloLetture < 1 || a.soloLetture > 200) throw new Error('--solo-letture deve essere fra 1 e 200');
    if (!env.url || !env.anon) throw new Error('Mancano SUPABASE_URL o SUPABASE_ANON_KEY');
    console.log(`Database adesso, senza carico: ${a.soloLetture} letture semplici su ${new URL(env.url).host} (solo chiave pubblica, nessuna scrittura)`);
    const base = [];
    for (let i = 0; i < a.soloLetture; i++) {
      base.push(await lettura(env, env.anon, ''));
      await new Promise((r) => setTimeout(r, a.letturaOgniMs));
    }
    riassuntoLetture('adesso', base);
    return;
  }

  const corpo = corpoRichiesta(a);

  if (a.aSecco || !a.esegui) {
    stampaPiano(a, env, corpo);
    if (!a.aSecco) console.log('\n(Nessuna chiamata fatta: manca --esegui.)');
    return;
  }

  if (!env.url || !env.anon) throw new Error('Mancano SUPABASE_URL o SUPABASE_ANON_KEY');
  const token = await accedi(env);

  console.log(`Prova di carico: ${a.quante} × ${a.funzione} su ${new URL(env.url).host}`);
  const prima = [];
  for (let i = 0; i < 5; i++) prima.push(await lettura(env, token, a.brand));

  const t0 = performance.now();
  const durante = [];
  let finito = false;
  const letture = (async () => {
    while (!finito) {
      const l = await lettura(env, token, a.brand);
      durante.push({ ...l, aS: (performance.now() - t0) / 1000 });
      if (l.ms > 3000 || l.status >= 500 || l.status === 0) {
        console.log(`  ! lettura lenta o fallita a ${((performance.now() - t0) / 1000).toFixed(0)} s: ${msS(l.ms)} (HTTP ${l.status}${l.errore ? ', ' + l.errore : ''})`);
      }
      await new Promise((r) => setTimeout(r, a.letturaOgniMs));
    }
  })();

  const lanci = [];
  for (let n = 1; n <= a.quante; n++) {
    lanci.push(generazione(env, token, a, corpo, n, t0).then((esito) => {
      console.log(`  generazione ${String(esito.n).padStart(2)}: ${sec(esito.ms).padStart(7)}  HTTP ${esito.status}${esito.errore ? '  ' + esito.errore : ''}`);
      return esito;
    }));
    if (a.scaglioneMs && n < a.quante) await new Promise((r) => setTimeout(r, a.scaglioneMs));
  }
  const esiti = await Promise.all(lanci);
  finito = true;
  await letture;

  const dopo = [];
  for (let i = 0; i < 5; i++) dopo.push(await lettura(env, token, a.brand));

  const riuscite = esiti.filter((e) => !e.errore);
  const tempi = esiti.map((e) => e.ms);
  console.log('');
  console.log('RISULTATO');
  console.log(`  Generazioni: ${riuscite.length} riuscite su ${esiti.length}`);
  console.log(`  Durata: mediana ${sec(percentile(tempi, 50))}, p95 ${sec(percentile(tempi, 95))}, massimo ${sec(Math.max(...tempi))}`);
  const perErrore = new Map();
  for (const e of esiti.filter((x) => x.errore)) perErrore.set(e.errore, (perErrore.get(e.errore) || 0) + 1);
  for (const [err, n] of perErrore) console.log(`  Errore ×${n}: ${err}`);
  console.log('  Database (lettura semplice):');
  riassuntoLetture('prima', prima);
  riassuntoLetture('durante', durante);
  riassuntoLetture('dopo', dopo);
}

main().catch((e) => {
  console.error('Prova di carico interrotta:', e?.message || e);
  process.exit(1);
});
