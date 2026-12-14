import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { adminClient, assertBrandOwnership, requireAuth, requireWithinRateLimit } from "../_shared/auth.ts";
import { controllaAccesso } from "../_shared/accesso.ts";
import { resolveProfession, soloDalBrand, type ProfessionBrandLike } from "../_shared/brand/profession.ts";
import { bloccoChiPubblica, delMovimento, profiloDelTema } from "../_shared/brand/specialisti.ts";
import { REGOLA_CLAIM, regolaCoseDelBrand } from "../_shared/brand/metodoCopy.ts";
import { regolaAltraProfessione, regolaCampoDelloStudio, regolaData, regolaSemaforo } from "../_shared/brand/semaforo.ts";
import { REGOLA_IDEE, esempiPerTema, filtraIdee, temaFuoriDaiServizi, testoDelKit, type KitPerIdee, type VideoPerEsempio } from "../_shared/brand/ideeSicure.ts";
import { eFuoriNicchia, messaggioPerLePersone, messaggioServizio } from "../_shared/brand/virali.ts";
import { MESSAGGIO_TEMPO_SCADUTO, eTempoScaduto, fetchEntro } from "../_shared/durata.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Note revisione v4 (27/11/2026):
// - i reel cercati per hashtag su Apify non si vedevano da nessuna parte e
//   costavano quota: al loro posto, per ogni tema, 1-2 video della libreria
//   Video virali della stessa professione che ne parlano (esempiPerTema);
// - le idee passano dal filtro di chi pubblica in sanità (promesse,
//   promozioni, voucher, storie di successo): quelle che non vanno si tolgono.

type Grezzo = Record<string, unknown>;

/** Video della libreria della professione, senza gli account fuori nicchia. */
async function videoDellaLibreria(admin: ReturnType<typeof adminClient>, professione: string): Promise<VideoPerEsempio[]> {
  try {
    const { data: fuori } = await admin.from("virali_account").select("handle, ultimo_errore").not("ultimo_errore", "is", null);
    const esclusi = new Set(((fuori || []) as Array<{ handle: string; ultimo_errore: string | null }>).filter((a) => eFuoriNicchia(a.ultimo_errore)).map((a) => a.handle));
    const { data } = await admin
      .from("virali_video_vista")
      .select("id, handle, piattaforma, url, views, outlier, durata_s, didascalia, trascrizione, analisi")
      .eq("professione", professione)
      .eq("sponsorizzata_probabile", false)
      .order("outlier", { ascending: false, nullsFirst: false })
      .limit(300);
    return ((data || []) as VideoPerEsempio[]).filter((v) => !esclusi.has(v.handle));
  } catch (e) {
    console.error("find-trends: libreria non letta", e);
    return [];
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Auth + rate limit: 10 ricerche al minuto per utente
    const auth = await requireAuth(req);
    const supabaseAdmin = adminClient();
    if (auth.ok) {
      const rl = await requireWithinRateLimit(supabaseAdmin, auth.userId, "find-trends", 10, 60);
      if (!rl.ok) {
        return new Response(JSON.stringify({ error: rl.error }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter ?? 60) },
        });
      }
      const accesso = await controllaAccesso(supabaseAdmin, auth.userId);
      if (!accesso.ok) {
        return new Response(JSON.stringify({ error: accesso.error, motivo: accesso.motivo }), {
          status: accesso.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const { niche, platform, count, excludeTopics, contesto, brandId } = await req.json();
    // Il Brand Kit letto qui (se l'utente ne è il titolare); senza, il contesto mandato dal sito.
    let brand: (Grezzo & ProfessionBrandLike & KitPerIdee) | null = null;
    if (auth.ok && typeof brandId === "string" && brandId) {
      const own = await assertBrandOwnership(supabaseAdmin as unknown as Parameters<typeof assertBrandOwnership>[0], auth.userId, brandId);
      if (own.ok) {
        const { data } = await supabaseAdmin.from("brands").select("*").eq("id", brandId).maybeSingle();
        brand = (data || null) as typeof brand;
      }
    }
    const prof = resolveProfession(brand, typeof niche === "string" ? niche : "");
    const sanitario = prof.id !== "altro";
    // Revisione 15 (09/12/2026): chi pubblica, col suo luogo e il suo campo;
    // per un centro lo specialista che parla sul tema cercato.
    const tema = typeof niche === "string" ? niche : "";
    const serviziDelKit = (brand as Grezzo | null)?.servizi;
    // Chi pubblica, per il semaforo e gli avvisi, lo decide solo il Brand Kit.
    const chi = profiloDelTema(soloDalBrand(prof), { tema, servizi: serviziDelKit }).chi;
    const movimento = delMovimento(prof, { tema, servizi: serviziDelKit });
    const luogo = prof.profile.luogo;
    const unLuogo = luogo === "centro" ? "un centro medico" : luogo === "palestra" ? "una palestra" : "uno studio";
    const diQuesto = luogo === "centro" ? "di questo centro" : luogo === "palestra" ? "di questa palestra" : "di questo studio";
    const kit = brand ? testoDelKit(brand) : (typeof contesto === "string" ? contesto.trim() : "");
    // Servizi e pubblico del brand: senza, uno studio che tratta solo
    // cervicale e vertigini riceveva temi da fisioterapia generica.
    // Note revisione v5 (02/12/2026): per «pavimento pelvico», fuori dai
    // servizi del Kit, l'avviso diceva «le idee sono in tema» ma la regola qui
    // sotto ne spostava 7 su 10 sui servizi del Kit. Se il tema chiesto non è
    // fra i servizi, le idee restano sul tema chiesto e l'avviso lo dice.
    const temaFuori = !!brand && typeof niche === "string" && temaFuoriDaiServizi(niche, brand);
    // Nel prompt la prima riga del Kit porta il nome del luogo giusto.
    const kitPerPrompt = luogo === "studio" ? kit : kit.replace(/^Studio: /u, luogo === "centro" ? "Centro: " : "Palestra: ");
    const bloccoBrand = kit
      ? temaFuori
        ? `\n\nCHI PUBBLICA (dal suo Brand Kit)\n${kitPerPrompt.slice(0, 1400)}\nIl tema chiesto («${niche}») non è fra i servizi scritti nel Kit: tutti i temi devono riguardare «${niche}», detti per il pubblico ${diQuesto}. Non spostarti sui servizi del Kit.`
        : `\n\nCHI PUBBLICA (dal suo Brand Kit)\n${kitPerPrompt.slice(0, 1400)}\nAlmeno 7 temi su ${count || 10} devono riguardare proprio questi servizi e questo pubblico; gli altri possono essere della nicchia in generale.`
      : "";
    // Le cose che il brand non dice valgono anche per le idee (note v5:
    // «Il ruolo della postura della testa in avanti» con «postura» vietata).
    const paroleKit = (brand as Grezzo | null)?.parole_da_evitare;
    const coseDaNonDire = Array.isArray(paroleKit) ? paroleKit : [];
    // Rev8 (note v6): tema di un'altra professione anche nei Trend, coi
    // servizi del Kit (uno studio che offre la nutrizione la tratta).
    const regolaAltra = sanitario && typeof niche === "string" && kit ? regolaAltraProfessione(niche, `${prof.label}\n${kit}`, (brand as Grezzo | null)?.servizi, chi) : "";
    // Revisione v7 (08/12/2026): «curato dal nutrizionista dello studio» solo
    // se la nutrizione è fra i servizi del Kit (le idee che lo inventano si
    // tolgono col motivo, vedi filtraIdee).
    const serviziKit = (brand as Grezzo | null)?.servizi;
    // Chi scrive per sé non rimanda a sé stesso: lo sa il semaforo, da chi pubblica.
    const regolaStudio = sanitario && brand ? regolaCampoDelloStudio(String(niche || ""), `${prof.label}\n${kit}`, serviziKit, chi) : "";
    // Il fisioterapista resta com'era: il suo prompt non aveva il blocco della professione.
    const storico = prof.id === "fisioterapista" && prof.source !== "default";
    const regole = [storico ? "" : bloccoChiPubblica(prof, { tema, servizi: serviziKit }), sanitario ? REGOLA_CLAIM : "", sanitario ? regolaSemaforo(chi) : "", sanitario ? REGOLA_IDEE : "", regolaAltra, regolaStudio, regolaCoseDelBrand(coseDaNonDire), regolaData()].filter(Boolean).join("\n\n");
    if (!niche) {
      return new Response(JSON.stringify({ error: "Specifica una nicchia" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("Questa funzione non è ancora attiva: scrivici per attivarla.");

    const today = new Date().toISOString().split("T")[0];

    const numTrends = Math.min(Math.max(Number(count) || 10, 1), 15);
    // Qualche tema in più: quelli che non passano il filtro si tolgono.
    const daChiedere = numTrends + 3;
    const excludeBlock = excludeTopics?.length > 0 ? `\n\nIMPORTANTE: NON includere questi trend che sono già stati generati:\n${excludeTopics.map((t: string) => `- ${t}`).join('\n')}\nGenera trend DIVERSI da quelli sopra.\n` : '';

    const prompt = `Sei un trend analyst esperto. Oggi è ${today}.

Trova esattamente ${daChiedere} temi caldi per la nicchia "${niche}" sulla piattaforma ${platform || "Instagram"}.${excludeBlock}${bloccoBrand}

Chi li usa è un professionista o ${luogo === "studio" ? "uno studio LOCALE italiano" : `${unLuogo} LOCALE in Italia`} che pubblica per i propri pazienti/clienti.
I temi devono essere:
- Argomenti di cui si parla DAVVERO adesso sui social di questa nicchia (stagionalità, abitudini, convinzioni diffuse, format che girano)
- Rifattibili da ${unLuogo} locale col telefono: NIENTE temi da convegno di settore (${movimento ? "tele-riabilitazione VR/AR, wearable, intelligenza artificiale, eSports" : "tecnologie sperimentali, intelligenza artificiale, novità da congresso, studi appena usciti"}) che ${prof.profile.cliente === "donna" ? "una donna" : `un ${prof.profile.cliente}`} non cerca
- Specifici per la nicchia indicata, tutti DIVERSI tra loro
- NIENTE punteggi o percentuali inventate: in "why_trending" scrivi il motivo concreto e verificabile per cui il tema tira adesso (periodo dell'anno, comportamento diffuso, domanda ricorrente ${prof.profile.cliente === "donna" ? "delle donne" : prof.profile.cliente === "cliente" ? "dei clienti" : "dei pazienti"})
- Ogni idea deve poterla pubblicare un professionista sanitario così com'è: niente promesse di risultato, promozioni, regali o testimonianze

${regole}

Rispondi SOLO con JSON valido:
{
  "trends": [
    {
      "topic": "nome del tema",
      "why_trending": "perché tira adesso: motivo concreto, 1 frase",
      "content_idea": "idea concreta per un post su questo tema",
      "suggested_format": "carosello|reel|foto|video"
    }
  ]
}`;

    // Durata massima (revisione v4, riga 1): una sola chiamata, al massimo 120 s.
    const geminiResponse = await fetchEntro(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: "Sei un esperto di trend social media. Conosci i trend attuali di ogni piattaforma e nicchia. Rispondi SOLO con JSON valido." }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      // Revisione v6: niente nomi tecnici a vista («Gemini API error: 503»).
      console.error("find-trends: servizio di scrittura", geminiResponse.status);
      throw new Error(messaggioServizio(geminiResponse.status));
    }

    const geminiData = await geminiResponse.json();
    const raw = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || "";
    let parsed;
    try {
      parsed = JSON.parse(raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim());
    } catch {
      parsed = { trends: [] };
    }

    const grezzi = (Array.isArray(parsed.trends) ? parsed.trends : []) as Grezzo[];
    const { tenute, tolte } = filtraIdee(
      grezzi,
      (t) => [t.topic, t.why_trending, t.content_idea].map((x) => String(x ?? "")).join("\n"),
      { sanitario, coseDaNonDire, ...(brand ? { kit: `${prof.label}\n${kit}`, servizi: serviziKit, chi } : {}) },
    );
    if (tolte.length) console.log("find-trends: idee tolte", tolte.map((t) => `${t.voce.topic}: ${t.motivo}`));
    const video = await videoDellaLibreria(supabaseAdmin, prof.id);
    const trends = tenute.slice(0, numTrends).map((t) => {
      const topic = String(t.topic ?? "");
      return {
        topic,
        why_trending: String(t.why_trending ?? ""),
        content_idea: String(t.content_idea ?? ""),
        suggested_format: String(t.suggested_format ?? ""),
        // Niente numeri senza fonte (revisione 03/11): 0 tiene compatibile la colonna trend_score.
        trend_score: 0,
        esempi: esempiPerTema(topic, video, 2, typeof niche === "string" ? niche : ""),
      };
    });

    // Le idee tolte si mostrano col motivo (note v4 e v5: non spariscono in silenzio).
    const tolteDettaglio = tolte.map((t) => ({ topic: String(t.voce.topic ?? ""), motivo: t.motivo })).filter((t) => t.topic);
    return new Response(JSON.stringify({ trends, tolte: tolte.length, tolte_dettaglio: tolteDettaglio, libreria: video.length > 0 }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("find-trends error:", e);
    return new Response(JSON.stringify({ error: eTempoScaduto(e) ? MESSAGGIO_TEMPO_SCADUTO : messaggioPerLePersone(e) }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
