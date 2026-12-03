// Video virali: raccoglie i video degli account da copiare (Reel Instagram
// e TikTok, Italia e USA) e le inserzioni video che restano accese da
// settimane nella Libreria inserzioni di Meta.
//
// Modi di chiamata:
//   cron {azione:'avvia'}      → ogni settimana (lunedì notte, migrazione
//                                 20261201140000): mette in coda i giri;
//                                 le inserzioni solo se l'ultimo giro ha
//                                 più di 25 giorni
//   cron {azione:'raccogli'}   → ogni 10 minuti: avvia i giri in coda (3 alla
//                                 volta) e salva quelli finiti
//   admin {azione:'avvia'}     → come il cron, dal pulsante «Aggiorna la libreria»
//   utente {azione:'account', accountId} → un solo account, subito: serve per
//                                 i competitor appena aggiunti
//   utente {azione:'verifica', piattaforma, handle} → prima di aggiungere un
//                                 account: esiste? è pubblico? lingua, paese
//                                 e nicchia letti dal profilo
//   admin/cron {azione:'conto'}  → di chi è il conto Apify, quanto ha speso nel
//                                 mese e qual è il tetto (la chiave resta qui)
//   admin/cron {azione:'classifica'} → Gemini mette le inserzioni senza
//                                 categoria fra studi, prodotti e fuori tema
//                                 (lo fa anche ogni 'raccogli')
//   admin/cron {azione:'nicchia'} → ricalcola «Fuori nicchia» dai video già
//                                 salvati, senza Apify (lo fanno anche
//                                 'avvia' e il primo 'raccogli' delle 4 UTC)
//
// Su Apify i giri durano minuti: si avviano senza aspettarli e si leggono
// al giro dopo. Il punteggio outlier si ricalcola su tutto lo storico del
// canale salvato qui, non solo sui video dell'ultimo giro.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient, requireAuth, requireCronSecret, requireWithinRateLimit } from "../_shared/auth.ts";
import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { callGeminiWithRetry } from "../_shared/gemini.ts";
import {
  FUORI_NICCHIA,
  NOME_LINGUA,
  SISTEMA_CATEGORIE,
  eFuoriNicchia,
  engagement,
  fuoriNicchia,
  handleInErrore,
  handleValido,
  linguaDelTesto,
  normalizzaHandle,
  paeseDalProfilo,
  leggiCategorie,
  leggiInserzione,
  leggiReelInstagram,
  leggiVideoTiktok,
  medieCanale,
  messaggioPerLePersone,
  outlier,
  promptCategorie,
  urlRicercaInserzioni,
  type CategoriaInserzione,
  type InserzioneDaClassificare,
  type InserzioneLetta,
  type Paese,
  type Piattaforma,
  type VideoLetto,
} from "../_shared/brand/virali.ts";

type Admin = ReturnType<typeof adminClient>;
type Grezzo = Record<string, unknown>;

const APIFY = "https://api.apify.com/v2";
const ATTORI = {
  instagram: "apify~instagram-reel-scraper",
  tiktok: "clockworks~tiktok-scraper",
  inserzioni: "apify~facebook-ads-scraper",
} as const;

// Si sta dentro la quota gratuita di Apify (5 $ al mese, Attilio 01/11/2026:
// «non spendere neanche un euro»), pochi video per canale. Dal 01/12/2026
// (note revisione v4: libreria ferma al 1° novembre) il giro è settimanale:
// dopo il primo giro si leggono solo i video degli ultimi 10 giorni, al
// massimo 5 per canale, e le inserzioni restano mensili. Se la quota del
// mese finisce, i giri restano in coda (spazioApify).
const VIDEO_PRIMO_GIRO = 15;
const VIDEO_GIRI_DOPO = 5;
const GIORNI_GIRI_DOPO = 10;
const INSERZIONI_PER_RICERCA = 15;
const GIORNI_FRA_GIRI_INSERZIONI = 25;
// La quota è condivisa con la sync delle statistiche dei clienti (~0,6 $ al
// mese): i giri dei video virali si fermano prima, lasciando questo margine.
const RISERVA_STATISTICHE_USD = 1;
const ACCOUNT_PER_GIRO = 40;
const GIRI_INSIEME = 3;
// Copertine salvate per canale (8×8 di Kallaway) più tutti gli outlier forti.
const COPERTINE_PER_CANALE = 8;
const OUTLIER_COPERTINA = 3;
const INSERZIONE_GIORNI_COPERTINA = 30;
const BUCKET = "virali";
// Classificazione delle inserzioni: testo soltanto, frazioni di centesimo.
const MODELLO_CATEGORIE = "gemini-2.5-flash";
const CATEGORIE_PER_CHIAMATA = 40;
const CATEGORIE_PER_GIRO = 200;
// La funzione ha 400 secondi: dopo 240 non si apre un altro giro.
const TEMPO_MASSIMO_MS = 240_000;

type AccountRiga = {
  id: string;
  piattaforma: Piattaforma;
  handle: string;
  paese: Paese;
  professione: string;
  brand_id: string | null;
  user_id: string | null;
  ultimo_giro: string | null;
};

type Giro = {
  id: string;
  tipo: "instagram" | "tiktok" | "inserzioni";
  parametri: Grezzo;
  stato: string;
  apify_run_id: string | null;
  dataset_id: string | null;
  avviato_il: string | null;
};

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  const inizio = Date.now();

  try {
    const body = await req.json().catch(() => ({}));
    const azione = String(body?.azione || "");
    const token = Deno.env.get("APIFY_API_TOKEN");
    if (!token) return jsonResponse(req, { error: "Questa funzione non è ancora attiva: scrivici per attivarla." }, 500);
    const admin = adminClient();

    // ── Chiamate del cron ──
    if (req.headers.get("x-cron-secret")) {
      const cron = requireCronSecret(req);
      if (!cron.ok) return jsonResponse(req, { error: cron.error }, cron.status);
      if (azione === "avvia") return jsonResponse(req, await avvia(admin, token));
      if (azione === "raccogli") return jsonResponse(req, await raccogli(admin, token, inizio));
      if (azione === "conto") return jsonResponse(req, await contoApify(token));
      if (azione === "classifica") return jsonResponse(req, await classificaInserzioni(admin));
      if (azione === "nicchia") return jsonResponse(req, await aggiornaNicchie(admin));
      return jsonResponse(req, { error: "azione sconosciuta" }, 400);
    }

    // ── Chiamate dall'app ──
    const auth = await requireAuth(req);
    if (!auth.ok) return jsonResponse(req, { error: auth.error }, auth.status);
    const rl = await requireWithinRateLimit(admin, auth.userId, "virali-raccolta", 6, 60);
    if (!rl.ok) return jsonResponse(req, { error: rl.error }, 429);
    const eAdmin = await isAdmin(admin, auth.userId);

    if (azione === "avvia") {
      if (!eAdmin) return jsonResponse(req, { error: "Solo l'admin aggiorna la libreria comune" }, 403);
      return jsonResponse(req, await avvia(admin, token));
    }

    if (azione === "conto") {
      if (!eAdmin) return jsonResponse(req, { error: "Solo l'admin vede il conto Apify" }, 403);
      return jsonResponse(req, await contoApify(token));
    }

    if (azione === "classifica") {
      if (!eAdmin) return jsonResponse(req, { error: "Solo l'admin classifica le inserzioni" }, 403);
      return jsonResponse(req, await classificaInserzioni(admin));
    }

    if (azione === "nicchia") {
      if (!eAdmin) return jsonResponse(req, { error: "Solo l'admin ricontrolla la libreria comune" }, 403);
      return jsonResponse(req, await aggiornaNicchie(admin));
    }

    if (azione === "verifica") {
      return jsonResponse(req, await verificaProfilo(token, String(body?.piattaforma || ""), String(body?.handle || ""), String(body?.paese || "IT") as Paese, String(body?.professione || "")));
    }

    if (azione === "account") {
      const accountId = String(body?.accountId || "");
      const { data: acc } = await admin.from("virali_account").select("*").eq("id", accountId).maybeSingle();
      const riga = acc as AccountRiga | null;
      if (!riga) return jsonResponse(req, { error: "Account non trovato" }, 404);
      const suo = riga.user_id === auth.userId || (riga.brand_id === null && eAdmin);
      if (!suo) return jsonResponse(req, { error: "Account non tuo" }, 403);
      return jsonResponse(req, await raccogliAccount(admin, token, riga));
    }

    return jsonResponse(req, { error: "azione sconosciuta" }, 400);
  } catch (e) {
    console.error("virali-raccolta:", e instanceof Error ? e.message : e);
    return jsonResponse(req, { error: messaggioPerLePersone(e) }, 500);
  }
});

/** Di chi è il conto Apify, piano, spesa del mese e tetto. Senza la chiave. */
async function contoApify(token: string) {
  const leggi = async (percorso: string) => {
    const res = await fetch(`${APIFY}${percorso}?token=${token}`);
    return res.ok ? ((await res.json())?.data || null) : null;
  };
  const [utente, limiti] = await Promise.all([leggi("/users/me"), leggi("/users/me/limits")]);
  if (!utente) return { ok: false, error: "Apify non risponde con questa chiave" };
  return {
    ok: true,
    utente: utente.username || null,
    email: utente.email || null,
    piano: utente.plan?.id || utente.plan?.description || null,
    usato_usd: limiti?.current?.monthlyUsageUsd ?? null,
    tetto_usd: limiti?.limits?.maxMonthlyUsageUsd ?? null,
    ciclo_inizio: limiti?.monthlyUsageCycle?.startAt ?? null,
    ciclo_fine: limiti?.monthlyUsageCycle?.endAt ?? null,
  };
}

async function isAdmin(admin: Admin, userId: string): Promise<boolean> {
  const { data } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return !!data;
}

// ── Avvio della settimana ───────────────────────────────────────────────

async function avvia(admin: Admin, token: string) {
  // Prima il segno «Fuori nicchia» dai video già salvati: non costa niente
  // e vale anche se Apify oggi non parte.
  const nicchie = await aggiornaNicchie(admin).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
  if (!nicchie.ok) console.error("virali-raccolta: nicchie non ricalcolate:", (nicchie as { error?: string }).error);
  const seiOreFa = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { count: aperti } = await admin
    .from("virali_giri")
    .select("id", { count: "exact", head: true })
    .in("stato", ["in_coda", "in_corso"])
    .gte("creato_il", seiOreFa);
  if ((aperti ?? 0) > 0) return { ok: true, messaggio: "Raccolta già in corso", giri: 0 };

  const { data: accounts, error } = await admin
    .from("virali_account")
    .select("piattaforma, handle, ultimo_giro")
    .eq("attivo", true);
  if (error) throw new Error(error.message);

  // Lo stesso handle può essere in libreria e fra i competitor di più utenti: si legge una volta.
  const visti = new Map<string, { piattaforma: Piattaforma; handle: string; nuovo: boolean }>();
  for (const a of (accounts || []) as Array<{ piattaforma: Piattaforma; handle: string; ultimo_giro: string | null }>) {
    const k = `${a.piattaforma}:${a.handle}`;
    const prima = visti.get(k);
    visti.set(k, { piattaforma: a.piattaforma, handle: a.handle, nuovo: (prima?.nuovo ?? false) || !a.ultimo_giro });
  }

  const giri: Array<{ tipo: string; parametri: Grezzo }> = [];
  for (const piattaforma of ["instagram", "tiktok"] as const) {
    for (const nuovo of [true, false]) {
      const handles = [...visti.values()].filter((a) => a.piattaforma === piattaforma && a.nuovo === nuovo).map((a) => a.handle);
      for (let i = 0; i < handles.length; i += ACCOUNT_PER_GIRO) {
        giri.push({
          tipo: piattaforma,
          parametri: { handles: handles.slice(i, i + ACCOUNT_PER_GIRO), limite: nuovo ? VIDEO_PRIMO_GIRO : VIDEO_GIRI_DOPO, recenti: !nuovo },
        });
      }
    }
  }

  // Le inserzioni restano mensili: un'inserzione accesa da mesi non cambia in
  // una settimana, e ogni ricerca costa quota Apify.
  const { count: inserzioniRecenti } = await admin
    .from("virali_giri")
    .select("id", { count: "exact", head: true })
    .eq("tipo", "inserzioni")
    .gte("creato_il", new Date(Date.now() - GIORNI_FRA_GIRI_INSERZIONI * 86400_000).toISOString());
  if ((inserzioniRecenti ?? 0) === 0) {
    const { data: ricerche } = await admin.from("virali_ricerche").select("id, paese, professione, ricerca").eq("attiva", true);
    for (const r of (ricerche || []) as Array<{ id: string; paese: Paese; professione: string; ricerca: string }>) {
      giri.push({ tipo: "inserzioni", parametri: { ricerca_id: r.id, paese: r.paese, professione: r.professione, ricerca: r.ricerca, limite: INSERZIONI_PER_RICERCA } });
    }
  }

  if (giri.length === 0) return { ok: true, messaggio: "Nessun account o ricerca attiva", giri: 0 };
  const { error: insErr } = await admin.from("virali_giri").insert(giri);
  if (insErr) throw new Error(insErr.message);
  const avviati = await avviaCoda(admin, token);
  return { ok: true, giri: giri.length, avviati };
}

function inputApify(giro: Pick<Giro, "tipo" | "parametri">): Grezzo {
  const p = giro.parametri;
  if (giro.tipo === "instagram") {
    return {
      username: p.handles,
      resultsLimit: p.limite,
      ...(p.recenti ? { onlyPostsNewerThan: `${GIORNI_GIRI_DOPO} days` } : {}),
      // I video fissati in cima sono vecchi successi: costano e falsano l'outlier.
      skipPinnedPosts: true,
      includeSharesCount: true,
    };
  }
  if (giro.tipo === "tiktok") {
    return {
      profiles: p.handles,
      resultsPerPage: p.limite,
      profileScrapeSections: ["videos"],
      profileSorting: "latest",
      excludePinnedPosts: true,
      shouldDownloadVideos: false,
      shouldDownloadCovers: false,
      shouldDownloadSubtitles: false,
      shouldDownloadSlideshowImages: false,
    };
  }
  return {
    startUrls: [{ url: urlRicercaInserzioni(p.paese as Paese, String(p.ricerca)) }],
    resultsLimit: p.limite,
    isDetailsPerAd: false,
    onlyTotal: false,
    includeAboutPage: false,
  };
}

/** C'è ancora quota Apify per i video virali, tenendo il margine per le statistiche dei clienti? */
async function spazioApify(token: string): Promise<{ ok: boolean; usato?: number; tetto?: number }> {
  try {
    const res = await fetch(`${APIFY}/users/me/limits?token=${token}`);
    if (!res.ok) return { ok: true };
    const d = (await res.json())?.data;
    const usato = d?.current?.monthlyUsageUsd;
    const tetto = d?.limits?.maxMonthlyUsageUsd;
    if (typeof usato !== "number" || typeof tetto !== "number") return { ok: true };
    return { ok: usato < tetto - RISERVA_STATISTICHE_USD, usato, tetto };
  } catch {
    return { ok: true };
  }
}

/** Avvia i giri in coda finché ce ne sono al massimo 3 in corso e c'è quota. */
async function avviaCoda(admin: Admin, token: string): Promise<number> {
  const { count: inCoda } = await admin.from("virali_giri").select("id", { count: "exact", head: true }).eq("stato", "in_coda");
  if (!inCoda) return 0;
  const spazio = await spazioApify(token);
  if (!spazio.ok) {
    console.warn(`Quota Apify del mese quasi finita (${spazio.usato} $ su ${spazio.tetto} $): i giri restano in coda`);
    return 0;
  }
  const { count: inCorso } = await admin.from("virali_giri").select("id", { count: "exact", head: true }).eq("stato", "in_corso");
  let liberi = GIRI_INSIEME - (inCorso ?? 0);
  if (liberi <= 0) return 0;
  const { data: coda } = await admin.from("virali_giri").select("*").eq("stato", "in_coda").order("creato_il").limit(liberi);
  let avviati = 0;
  for (const giro of (coda || []) as Giro[]) {
    if (liberi <= 0) break;
    const res = await fetch(`${APIFY}/acts/${ATTORI[giro.tipo]}/runs?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inputApify(giro)),
    });
    if (!res.ok) {
      const testo = (await res.text()).slice(0, 300);
      console.error(`Apify non avvia ${giro.tipo}: ${res.status} ${testo}`);
      // Memoria, giri contemporanei o tetto di spesa mensile di Apify: si riprova al prossimo giro.
      if (res.status === 402 || res.status === 429 || /memory|concurrent|limit exceeded|platform-feature-disabled/i.test(testo)) break;
      await admin.from("virali_giri").update({ stato: "errore", errore: `Avvio: ${res.status} ${testo}` }).eq("id", giro.id);
      continue;
    }
    const run = (await res.json())?.data;
    await admin.from("virali_giri").update({
      stato: "in_corso",
      apify_run_id: run?.id,
      dataset_id: run?.defaultDatasetId,
      avviato_il: new Date().toISOString(),
    }).eq("id", giro.id);
    avviati++;
    liberi--;
  }
  return avviati;
}

// ── Raccolta dei giri finiti ────────────────────────────────────────────

async function raccogli(admin: Admin, token: string, inizio: number) {
  const { data: giri } = await admin.from("virali_giri").select("*").eq("stato", "in_corso").order("avviato_il");
  const esiti: Array<Record<string, unknown>> = [];
  for (const giro of (giri || []) as Giro[]) {
    if (Date.now() - inizio > TEMPO_MASSIMO_MS) break;
    const res = await fetch(`${APIFY}/actor-runs/${giro.apify_run_id}?token=${token}`);
    if (!res.ok) { esiti.push({ giro: giro.id, stato: `lettura ${res.status}` }); continue; }
    const run = (await res.json())?.data || {};
    const stato = String(run.status || "");
    if (stato === "SUCCEEDED") {
      try {
        const items = await leggiDataset(token, giro.dataset_id || run.defaultDatasetId);
        const salvati = giro.tipo === "inserzioni"
          ? await salvaInserzioni(admin, items, giro.parametri)
          : await salvaVideo(admin, giro.tipo, items, (giro.parametri.handles as string[]) || []);
        await admin.from("virali_giri").update({
          stato: "raccolto",
          risultati: salvati,
          costo_usd: typeof run.usageTotalUsd === "number" ? run.usageTotalUsd : null,
          raccolto_il: new Date().toISOString(),
        }).eq("id", giro.id);
        esiti.push({ giro: giro.id, tipo: giro.tipo, salvati });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/^Dataset 40[23]$/.test(msg)) {
          // Il giro è finito ma Apify non dà i dati finché il conto è oltre il tetto mensile:
          // resta in corso e si rilegge al prossimo giro, senza pagarlo due volte.
          await admin.from("virali_giri").update({ errore: "Apify: tetto mensile superato, dataset da rileggere" }).eq("id", giro.id);
          esiti.push({ giro: giro.id, attesa: msg });
          continue;
        }
        await admin.from("virali_giri").update({ stato: "errore", errore: msg.slice(0, 500) }).eq("id", giro.id);
        esiti.push({ giro: giro.id, errore: msg });
      }
    } else if (["FAILED", "ABORTED", "TIMED-OUT"].includes(stato)) {
      await admin.from("virali_giri").update({ stato: "errore", errore: `Apify: ${stato}` }).eq("id", giro.id);
      esiti.push({ giro: giro.id, errore: stato });
    } else if (giro.avviato_il && Date.now() - Date.parse(giro.avviato_il) > 3 * 3600_000) {
      await admin.from("virali_giri").update({ stato: "errore", errore: `Apify: fermo da 3 ore (${stato})` }).eq("id", giro.id);
      esiti.push({ giro: giro.id, errore: "fermo" });
    }
  }
  const avviati = await avviaCoda(admin, token);
  // Inserzioni appena salvate (o rimaste indietro): studi, prodotti, fuori tema.
  const categorie = Date.now() - inizio < TEMPO_MASSIMO_MS
    ? await classificaInserzioni(admin).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
    : null;
  // Una volta al giorno (il primo giro dopo le 4 UTC) si ricontrolla la
  // nicchia degli account dai video salvati: senza Apify, senza costi.
  const ora = new Date();
  const nicchie = ora.getUTCHours() === 4 && ora.getUTCMinutes() < 10 && Date.now() - inizio < TEMPO_MASSIMO_MS
    ? await aggiornaNicchie(admin).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }))
    : null;
  return { ok: true, raccolti: esiti, avviati, categorie, nicchie };
}

// ── Nicchia degli account, senza Apify ──────────────────────────────────

/**
 * Note revisione v5 (02/12/2026): «Fuori nicchia» non segnava nessuno e al
 * terzo posto della classifica c'era un video motivazionale in inglese di un
 * profilo di corsa e lifestyle. Il segno lo metteva solo salvaVideo, cioè
 * solo durante un giro di lettura, e dal 2 novembre non ne era partito
 * nessuno. Qui si ricalcola dai video già salvati, con la stessa regola:
 * nessuna chiamata ad Apify. Si tocca solo un ultimo_errore vuoto o già
 * «Fuori nicchia» («Profilo non trovato o privato» resta).
 */
async function aggiornaNicchie(admin: Admin) {
  const { data: righe, error } = await admin
    .from("virali_account")
    .select("id, piattaforma, handle, nome, professione, ultimo_errore")
    .eq("attivo", true);
  if (error) throw new Error(error.message);
  type Riga = { id: string; piattaforma: string; handle: string; nome: string | null; professione: string; ultimo_errore: string | null };
  const accounts = (righe || []) as Riga[];
  // Le didascalie di tutti i video salvati, a pagine da 1000 righe.
  const testi = new Map<string, string[]>();
  for (let da = 0; ; da += 1000) {
    const { data, error: e } = await admin
      .from("virali_video")
      .select("id, piattaforma, handle, didascalia, trascrizione")
      .order("id")
      .range(da, da + 999);
    if (e) throw new Error(e.message);
    const pagina = (data || []) as Array<{ piattaforma: string; handle: string; didascalia: string | null; trascrizione: string | null }>;
    for (const v of pagina) {
      const k = `${v.piattaforma}:${v.handle}`;
      const lista = testi.get(k) || [];
      lista.push([v.didascalia, String(v.trascrizione || "").slice(0, 300)].filter(Boolean).join(" "));
      testi.set(k, lista);
    }
    if (pagina.length < 1000) break;
  }
  let segnati = 0;
  let tolti = 0;
  for (const a of accounts) {
    if (a.ultimo_errore && !eFuoriNicchia(a.ultimo_errore)) continue;
    const fuori = fuoriNicchia({ nome: a.nome, didascalie: testi.get(`${a.piattaforma}:${a.handle}`) || [] }, a.professione);
    if ((fuori || null) === (a.ultimo_errore || null)) continue;
    const { error: u } = await admin.from("virali_account").update({ ultimo_errore: fuori }).eq("id", a.id);
    if (u) { console.error("Nicchia non aggiornata:", a.handle, u.message); continue; }
    if (fuori) segnati++;
    else tolti++;
  }
  return { ok: true, account: accounts.length, segnati, tolti };
}

async function leggiDataset(token: string, datasetId: string): Promise<Grezzo[]> {
  const tutti: Grezzo[] = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const res = await fetch(`${APIFY}/datasets/${datasetId}/items?token=${token}&clean=true&format=json&offset=${offset}&limit=1000`);
    if (!res.ok) throw new Error(`Dataset ${res.status}`);
    const pagina = await res.json();
    if (!Array.isArray(pagina) || pagina.length === 0) break;
    tutti.push(...pagina);
    if (pagina.length < 1000) break;
  }
  return tutti;
}

/** Un solo account, subito (competitor appena aggiunto). */
async function raccogliAccount(admin: Admin, token: string, acc: AccountRiga) {
  const spazio = await spazioApify(token);
  if (!spazio.ok) {
    // Revisione v6: senza «Apify» e senza «quota» (il traduttore degli errori
    // la scambiava per «troppe richieste di fila»).
    await admin.from("virali_account").update({ ultimo_errore: "Letture del mese finite: si legge al prossimo giro" }).eq("id", acc.id);
    return { ok: false, error: "Le letture gratuite del mese sono finite: il competitor si legge al prossimo giro." };
  }
  const giro = { tipo: acc.piattaforma, parametri: { handles: [acc.handle], limite: VIDEO_PRIMO_GIRO, recenti: false } } as const;
  const res = await fetch(`${APIFY}/acts/${ATTORI[acc.piattaforma]}/run-sync-get-dataset-items?token=${token}&timeout=150`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(inputApify(giro)),
  });
  if (!res.ok) {
    const testo = (await res.text()).slice(0, 200);
    // Revisione v6: il motivo tecnico resta nei log, a schermo una frase.
    console.error(`virali-raccolta: lettura di @${acc.handle} non riuscita`, res.status, testo);
    await admin.from("virali_account").update({ ultimo_errore: "Lettura non riuscita: si riprova al prossimo giro" }).eq("id", acc.id);
    return { ok: false, error: "Lettura non riuscita: si riprova al prossimo giro." };
  }
  const items = await res.json();
  const salvati = await salvaVideo(admin, acc.piattaforma, Array.isArray(items) ? items : [], [acc.handle]);
  const { data: dopo } = await admin.from("virali_account").select("ultimo_errore").eq("id", acc.id).maybeSingle();
  return { ok: true, video: salvati, errore: (dopo as { ultimo_errore?: string | null } | null)?.ultimo_errore || null };
}

// ── Verifica di un profilo prima di aggiungerlo ─────────────────────────
// Note revisione v4: un profilo inesistente scritto come @nome non dava né
// un messaggio né una riga; il paese era quello del menu, mai verificato.

async function verificaProfilo(token: string, piattaforma: string, grezzo: string, scelto: Paese, professione: string) {
  const handle = normalizzaHandle(grezzo);
  if (!handleValido(handle)) return { ok: false, error: "Il nome del profilo non è valido: incolla il link del profilo o scrivi @nome." };
  if (piattaforma !== "instagram" && piattaforma !== "tiktok") return { ok: false, error: "Scegli Instagram o TikTok." };
  const spazio = await spazioApify(token);
  // A quota finita non si blocca l'aggiunta: si salva col paese del menu e si legge al prossimo giro.
  if (!spazio.ok) return { ok: true, trovato: true, non_verificato: true, handle, paese: scelto };

  let nome = "";
  let bio = "";
  let regione: string | null = null;
  let didascalie: string[] = [];
  if (piattaforma === "instagram") {
    const res = await fetch(`${APIFY}/acts/apify~instagram-scraper/run-sync-get-dataset-items?token=${token}&timeout=90`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ directUrls: [`https://www.instagram.com/${handle}/`], resultsType: "details", resultsLimit: 1 }),
    });
    if (!res.ok) return { ok: false, error: "Non riesco a controllare il profilo adesso: riprova tra qualche minuto." };
    const items = await res.json().catch(() => []);
    const d = (Array.isArray(items) ? items[0] : null) as Grezzo | null;
    if (!d || d.error || !d.username || d.private === true) return { ok: true, trovato: false, handle, messaggio: `@${handle}: profilo non trovato o privato.` };
    nome = String(d.fullName || "");
    bio = String(d.biography || "");
    didascalie = (Array.isArray(d.latestPosts) ? (d.latestPosts as Grezzo[]) : []).map((p) => String(p?.caption || "")).filter(Boolean).slice(0, 12);
  } else {
    const res = await fetch(`${APIFY}/acts/${ATTORI.tiktok}/run-sync-get-dataset-items?token=${token}&timeout=90`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(inputApify({ tipo: "tiktok", parametri: { handles: [handle], limite: 6 } })),
    });
    if (!res.ok) return { ok: false, error: "Non riesco a controllare il profilo adesso: riprova tra qualche minuto." };
    const items = await res.json().catch(() => []);
    const validi = (Array.isArray(items) ? items as Grezzo[] : []).filter((it) => it && !it.error);
    const autore = (validi[0]?.authorMeta || null) as Grezzo | null;
    if (!autore || autore.privateAccount === true) return { ok: true, trovato: false, handle, messaggio: `@${handle}: profilo non trovato o privato.` };
    nome = String(autore.nickName || "");
    bio = String(autore.signature || "");
    regione = typeof autore.region === "string" ? autore.region : (typeof validi[0]?.region === "string" ? validi[0].region as string : null);
    didascalie = validi.map((it) => String(it.text || "")).filter(Boolean);
  }
  const lingua = linguaDelTesto([bio, ...didascalie].join("\n"));
  return {
    ok: true,
    trovato: true,
    handle,
    nome: nome || null,
    lingua,
    lingua_nome: lingua ? NOME_LINGUA[lingua] : null,
    paese: paeseDalProfilo({ regione, lingua, scelto }),
    fuori_nicchia: professione ? fuoriNicchia({ nome, bio, didascalie }, professione) : null,
  };
}

// ── Salvataggio dei video ───────────────────────────────────────────────

async function salvaVideo(admin: Admin, piattaforma: Piattaforma, items: Grezzo[], handles: string[]): Promise<number> {
  const oggi = new Date();
  const seguiti = new Set(handles);
  const leggi = piattaforma === "instagram" ? leggiReelInstagram : leggiVideoTiktok;
  // Si tengono solo i video degli account seguiti (non le collaborazioni pubblicate da altri).
  const letti = items.map((it) => leggi(it)).filter((v): v is VideoLetto => !!v && seguiti.has(v.handle));

  // Paese e professione vengono dall'account: prima la riga della libreria, poi quella di un utente.
  const { data: righe } = await admin
    .from("virali_account")
    .select("id, handle, paese, professione, brand_id")
    .eq("piattaforma", piattaforma)
    .in("handle", handles);
  const accounts = ((righe || []) as Array<{ id: string; handle: string; paese: string; professione: string; brand_id: string | null }>)
    .sort((a, b) => Number(a.brand_id !== null) - Number(b.brand_id !== null));
  const datiAccount = new Map<string, { paese: string; professione: string }>();
  for (const a of accounts) if (!datiAccount.has(a.handle)) datiAccount.set(a.handle, { paese: a.paese, professione: a.professione });

  const adesso = oggi.toISOString();
  const daSalvare = letti.map((v) => ({
    piattaforma,
    handle: v.handle,
    external_id: v.external_id,
    shortcode: v.shortcode,
    url: v.url,
    paese: datiAccount.get(v.handle)?.paese || "IT",
    professione: datiAccount.get(v.handle)?.professione || "fisioterapista",
    didascalia: v.didascalia,
    pubblicato_il: v.pubblicato_il,
    durata_s: v.durata_s,
    views: v.views,
    likes: v.likes,
    commenti: v.commenti,
    condivisioni: v.condivisioni,
    salvataggi: v.salvataggi,
    engagement: engagement(v),
    video_url: v.video_url,
    ...(v.trascrizione ? { trascrizione: v.trascrizione } : {}),
    aggiornato_il: adesso,
  }));
  for (let i = 0; i < daSalvare.length; i += 300) {
    const { error } = await admin.from("virali_video").upsert(daSalvare.slice(i, i + 300), { onConflict: "piattaforma,external_id" });
    if (error) throw new Error(`Salvataggio video: ${error.message}`);
  }

  // Outlier su tutto lo storico salvato del canale.
  const { data: storico } = await admin
    .from("virali_video")
    .select("id, piattaforma, handle, external_id, url, views, pubblicato_il, outlier, copertina, didascalia, trascrizione")
    .eq("piattaforma", piattaforma)
    .in("handle", handles);
  type Storico = { id: string; piattaforma: string; handle: string; external_id: string; url: string; views: number | null; pubblicato_il: string | null; outlier: number | null; copertina: string | null; didascalia: string | null; trascrizione: string | null };
  const tutti = (storico || []) as Storico[];
  const medie = medieCanale(tutti, oggi);
  const aggiornati = tutti.map((v) => ({ ...v, outlier: outlier(v.views, medie.get(v.handle)) }));
  const cambiati = aggiornati
    .filter((v, i) => v.outlier !== tutti[i].outlier)
    .map(({ id, piattaforma: p, handle, external_id, url, outlier: o }) => ({ id, piattaforma: p, handle, external_id, url, outlier: o }));
  // Nome e bio dell'autore, quando la piattaforma li dà (TikTok sì, i reel Instagram solo il nome).
  const autori = new Map<string, { nome: string; bio: string }>();
  for (const it of items) {
    const meta = (it?.authorMeta || {}) as Grezzo;
    const h = String(it?.ownerUsername || meta.name || "").toLowerCase();
    if (!h || autori.has(h)) continue;
    autori.set(h, { nome: String(it?.ownerFullName || meta.nickName || ""), bio: String(meta.signature || "") });
  }
  for (let i = 0; i < cambiati.length; i += 300) {
    const { error } = await admin.from("virali_video").upsert(cambiati.slice(i, i + 300), { onConflict: "id" });
    if (error) console.error("Aggiornamento outlier:", error.message);
  }

  // Stato degli account: follower, media, errori.
  const errori = new Set(handleInErrore(items));
  const conVideo = new Set(letti.map((v) => v.handle));
  const follower = new Map<string, number>();
  for (const v of letti) if (v.follower !== null) follower.set(v.handle, v.follower);
  for (const handle of handles) {
    // Note revisione v4: un profilo di running e lifestyle era terzo in
    // classifica come fisioterapista. Se l'account parla d'altro rispetto
    // alla sua professione, lo si segna: l'app toglie i suoi video dalla classifica.
    const professione = datiAccount.get(handle)?.professione || "fisioterapista";
    const suoi = tutti.filter((v) => v.handle === handle).map((v) => [v.didascalia, String(v.trascrizione || "").slice(0, 300)].filter(Boolean).join(" "));
    const fuori = fuoriNicchia({ ...(autori.get(handle) || {}), didascalie: suoi }, professione);
    const errore = errori.has(handle)
      ? "Profilo non trovato o privato"
      : !conVideo.has(handle) && !suoi.length ? "Nessun video trovato nell'ultimo giro" : fuori;
    // Revisione v6 (03/12/2026): ultimo_giro è la data dell'ultima lettura
    // RIUSCITA. Prima si scriveva anche sui profili in errore e a schermo
    // «ultima lettura riuscita» poteva essere un giro andato male. «Fuori
    // nicchia» è una lettura riuscita (il profilo si legge, parla d'altro).
    const riuscita = !errori.has(handle) && (conVideo.has(handle) || suoi.length > 0);
    const patch: Record<string, unknown> = riuscita ? { ultimo_giro: adesso, ultimo_errore: errore } : { ultimo_errore: errore };
    if (medie.has(handle)) patch.media_views = Math.round(medie.get(handle)!);
    if (follower.has(handle)) patch.follower = follower.get(handle);
    await admin.from("virali_account").update(patch).eq("piattaforma", piattaforma).eq("handle", handle);
  }

  // Copertine: i link delle piattaforme scadono, si salvano subito le migliori di ogni canale.
  const fresche = new Map(letti.filter((v) => v.copertina_url).map((v) => [v.external_id, v.copertina_url as string]));
  const perCanale = new Map<string, typeof aggiornati>();
  for (const v of aggiornati) {
    if (!fresche.has(v.external_id)) continue;
    const lista = perCanale.get(v.handle) || [];
    lista.push(v);
    perCanale.set(v.handle, lista);
  }
  const daScaricare: Array<{ id: string; url: string; percorso: string }> = [];
  for (const lista of perCanale.values()) {
    lista.sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0) || (b.views ?? 0) - (a.views ?? 0));
    lista.forEach((v, i) => {
      if (v.copertina) return;
      if (i < COPERTINE_PER_CANALE || (v.outlier ?? 0) >= OUTLIER_COPERTINA) {
        daScaricare.push({ id: v.id, url: fresche.get(v.external_id)!, percorso: `video/${piattaforma}/${v.external_id}.jpg` });
      }
    });
  }
  await salvaCopertine(admin, "virali_video", daScaricare);
  return daSalvare.length;
}

// ── Salvataggio delle inserzioni ────────────────────────────────────────

async function salvaInserzioni(admin: Admin, items: Grezzo[], parametri: Grezzo): Promise<number> {
  const oggi = new Date();
  const lette = items.map((it) => leggiInserzione(it, oggi)).filter((a): a is InserzioneLetta => !!a);
  // Stessa inserzione con più varianti nello stesso giro: una riga.
  const uniche = [...new Map(lette.map((a) => [a.ad_id, a])).values()];
  const adesso = oggi.toISOString();
  const righe = uniche.map(({ copertina_url: _c, ...a }) => ({
    ...a,
    paese: String(parametri.paese || "IT"),
    professione: String(parametri.professione || "fisioterapista"),
    ricerca: String(parametri.ricerca || ""),
    aggiornato_il: adesso,
  }));
  for (let i = 0; i < righe.length; i += 300) {
    const { error } = await admin.from("virali_inserzioni").upsert(righe.slice(i, i + 300), { onConflict: "ad_id" });
    if (error) throw new Error(`Salvataggio inserzioni: ${error.message}`);
  }

  const { data: salvate } = await admin
    .from("virali_inserzioni")
    .select("id, ad_id, copertina, giorni")
    .in("ad_id", uniche.map((a) => a.ad_id));
  const fresche = new Map(uniche.filter((a) => a.copertina_url).map((a) => [a.ad_id, a.copertina_url as string]));
  const daScaricare = ((salvate || []) as Array<{ id: string; ad_id: string; copertina: string | null; giorni: number | null }>)
    .filter((a) => !a.copertina && fresche.has(a.ad_id) && (a.giorni ?? 0) >= INSERZIONE_GIORNI_COPERTINA)
    .map((a) => ({ id: a.id, url: fresche.get(a.ad_id)!, percorso: `inserzioni/${a.ad_id}.jpg` }));
  await salvaCopertine(admin, "virali_inserzioni", daScaricare);
  return righe.length;
}

// ── Categorie delle inserzioni ──────────────────────────────────────────

/** Gemini mette le inserzioni accese senza categoria fra studi, prodotti e fuori tema. */
async function classificaInserzioni(admin: Admin) {
  const gemini = Deno.env.get("GEMINI_API_KEY");
  if (!gemini) return { ok: false, error: "La classificazione non è ancora attiva: manca la chiave del servizio di scrittura." };
  const { data, error } = await admin
    .from("virali_inserzioni")
    .select("id, pagina, testo, titolo, link, professione")
    .eq("attiva", true)
    .is("categoria", null)
    .order("giorni", { ascending: false, nullsFirst: false })
    .limit(CATEGORIE_PER_GIRO);
  if (error) throw new Error(error.message);
  const lista = (data || []) as Array<InserzioneDaClassificare & { id: string }>;
  const conteggio: Record<CategoriaInserzione, number> = { studio: 0, prodotto: 0, fuori_tema: 0 };
  let senzaRisposta = 0;
  for (let i = 0; i < lista.length; i += CATEGORIE_PER_CHIAMATA) {
    const blocco = lista.slice(i, i + CATEGORIE_PER_CHIAMATA);
    const res = await callGeminiWithRetry({
      apiKey: gemini,
      model: MODELLO_CATEGORIE,
      body: {
        system_instruction: { parts: [{ text: SISTEMA_CATEGORIE }] },
        contents: [{ role: "user", parts: [{ text: promptCategorie(blocco) }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      },
    });
    if (!res.ok) {
      console.error(`Categorie inserzioni: Gemini ${res.status}`);
      senzaRisposta += blocco.length;
      continue;
    }
    let categorie: Array<CategoriaInserzione | null>;
    try {
      categorie = leggiCategorie(testoGemini(res.data), blocco.length);
    } catch (e) {
      console.error("Categorie inserzioni: risposta illeggibile", e instanceof Error ? e.message : e);
      senzaRisposta += blocco.length;
      continue;
    }
    for (const categoria of ["studio", "prodotto", "fuori_tema"] as const) {
      const ids = blocco.filter((_, k) => categorie[k] === categoria).map((a) => a.id);
      if (ids.length === 0) continue;
      const { error: upErr } = await admin.from("virali_inserzioni").update({ categoria }).in("id", ids);
      if (upErr) throw new Error(`Categorie inserzioni: ${upErr.message}`);
      conteggio[categoria] += ids.length;
    }
    senzaRisposta += categorie.filter((c) => c === null).length;
  }
  return { ok: true, lette: lista.length, ...conteggio, senza_risposta: senzaRisposta };
}

function testoGemini(data: unknown): string {
  const parts = (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("");
}

// ── Copertine ───────────────────────────────────────────────────────────

async function salvaCopertine(admin: Admin, tabella: "virali_video" | "virali_inserzioni", lista: Array<{ id: string; url: string; percorso: string }>) {
  let i = 0;
  const lavora = async () => {
    while (i < lista.length) {
      const c = lista[i++];
      try {
        const res = await fetch(c.url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) continue;
        const tipo = res.headers.get("content-type") || "image/jpeg";
        if (!tipo.startsWith("image/")) continue;
        const dati = new Uint8Array(await res.arrayBuffer());
        if (dati.byteLength > 3_000_000) continue;
        const { error } = await admin.storage.from(BUCKET).upload(c.percorso, dati, { contentType: tipo, upsert: true });
        if (error) { console.warn("Copertina non salvata:", error.message); continue; }
        await admin.from(tabella).update({ copertina: c.percorso }).eq("id", c.id);
      } catch {
        // link scaduto o lento: la card resta senza copertina
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, lista.length) }, lavora));
}
