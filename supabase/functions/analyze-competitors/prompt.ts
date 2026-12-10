import type { ScrapedRaw } from "./types.ts";
import type { ResolvedProfession } from "../_shared/brand/profession.ts";
import { pulisciHashtag } from "../_shared/brand/metodoCopy.ts";

/** Chi chiede l'analisi: il brand attivo e la sua professione. */
export type AnalysisOwner = {
  nome: string;
  prof: ResolvedProfession;
  /** Revisione 16: la città del Kit, per gli hashtag suggeriti. */
  citta?: string;
};

/**
 * Build the legacy v1 prompt context (compatible with existing schema).
 * This will be replaced in Commit 4 by buildSystemPromptV2 / buildUserPromptV2.
 */
/**
 * Pulls hashtags from a free-text caption with a `#tag` regex.
 * Apify sometimes returns `hashtags: []` even when the caption has them,
 * because the scraper reads only the structured metadata. This fallback
 * catches that case and avoids forcing the LLM to invent hashtags.
 */
function extractHashtagsFromCaption(caption: string): string[] {
  if (!caption) return [];
  const matches = caption.match(/#[\p{L}0-9_]+/gu) || [];
  return matches.map((t) => t.replace(/^#/, "").toLowerCase());
}

function mergeHashtags(structured: string[] | undefined, caption: string): string[] {
  const fromCaption = extractHashtagsFromCaption(caption);
  const all = [...(structured || []), ...fromCaption].map((t) => t.replace(/^#/, "").toLowerCase());
  return Array.from(new Set(all));
}

export function buildLegacyContext(
  scraped: ScrapedRaw | null,
  manualInfo: string | undefined,
  username: string,
  platform: string,
  settore = "salute e benessere",
): string {
  if (scraped && scraped.posts.length > 0) {
    // Aggregate all hashtags actually observed across posts (after caption fallback)
    const allObservedHashtags = new Set<string>();
    const enrichedPosts = scraped.posts.map((p) => {
      const tags = mergeHashtags(p.hashtags, p.caption || "");
      tags.forEach((t) => allObservedHashtags.add(t));
      return { ...p, mergedHashtags: tags };
    });

    const observedList = Array.from(allObservedHashtags);
    const hashtagSection = observedList.length > 0
      ? `\nHASHTAG OSSERVATI (lista completa estratta dai post):\n${observedList.map((t) => `#${t}`).join(", ")}`
      : `\nHASHTAG OSSERVATI: NESSUN hashtag rilevato nei post analizzati. NON inventare hashtag.`;

    return `DATI REALI DEL PROFILO @${scraped.username}:
- Post analizzati: ${scraped.postsCount}
- Like medi per post: ${scraped.avgLikes}
- Commenti medi per post: ${scraped.avgComments}
- Like totali: ${scraped.totalLikes}
- Commenti totali: ${scraped.totalComments}
${hashtagSection}

ULTIMI POST (caption + engagement):
${enrichedPosts.map((p, i) =>
  `${i + 1}. [${p.type}] ${p.likes} like, ${p.comments} commenti\n   Caption: ${p.caption}\n   Hashtags rilevati: ${p.mergedHashtags.length > 0 ? p.mergedHashtags.map((t) => "#" + t).join(", ") : "(nessuno)"}`
).join("\n\n")}`;
  }
  if (manualInfo) {
    return `INFORMAZIONI SUL COMPETITOR:\n${manualInfo}`;
  }
  return `Profilo competitor: @${username} su ${platform || "Instagram"}\nNOTA: Non è stato possibile scaricare i dati del profilo. Analizza basandoti sulla tua conoscenza generale del settore ${settore} su Instagram.`;
}

/**
 * After Gemini responds, drop any hashtag in `most_used` that isn't actually
 * in the observed set. Prevents hallucinated tags from reaching the UI.
 */
export function filterMostUsedAgainstObserved(
  parsed: any,
  scraped: ScrapedRaw | null
): void {
  if (!scraped || !scraped.posts.length) return;
  if (!parsed?.hashtag_analysis?.most_used || !Array.isArray(parsed.hashtag_analysis.most_used)) return;

  const observed = new Set<string>();
  for (const p of scraped.posts) {
    for (const t of mergeHashtags(p.hashtags, p.caption || "")) {
      observed.add(t);
    }
  }

  parsed.hashtag_analysis.most_used = parsed.hashtag_analysis.most_used
    .map((h: string) => String(h).replace(/^#/, "").toLowerCase())
    .filter((h: string) => observed.has(h));
}

export const LEGACY_SYSTEM_PROMPT = `Sei un esperto analista di social media marketing specializzato nel settore della salute e del benessere (fisioterapisti, nutrizionisti, personal trainer, psicologi, dentisti e altre figure sanitarie). Analizzi competitor e fornisci insight strategici actionable per il professionista che te lo chiede.

REGOLE CRITICHE:
- Basa OGNI analisi (engagement, topic, hashtag, frequenza) SOLO sui dati reali forniti nel prompt.
- "hashtag_analysis.most_used": USA SOLO hashtag che vedi esplicitamente nei post o nella sezione "HASHTAG OSSERVATI". Se nessun hashtag è presente, ritorna array vuoto. MAI inventare.
- "hashtag_analysis.suggested": qui PUOI proporre hashtag nuovi rilevanti per il settore, ma devono essere realistici, specifici e scritti in italiano corretto: rileggi l'ortografia di ogni parola («posturacorretta», non «posturacorreta»). Nel dubbio su come si scrive, non metterlo.
- I topic devono derivare dai post mostrati, non da assunzioni generiche. La frequenza di pubblicazione la calcoliamo noi dalle date: non scriverla.
- Se un dato non si ricava dai post, lascia il campo vuoto: mai frasi come «non deducibile» o «non determinabile».
- Idee di contenuto e opportunità: mai inventare offerte, programmi, guide o materiali di chi chiede l'analisi («scrivi CERVICALE per il mio programma di 7 giorni»): proponi il tema e l'angolo, non un'offerta che forse non esiste.
- Mai promesse sanitarie nelle idee: niente guarigione, risultati garantiti o duraturi, «senza farmaci», sintomi che spariscono, tempi o numero di sedute promessi.
- Hai letto SOLO le didascalie e i numeri (like, commenti, visualizzazioni) dei post elencati, e per i video della libreria il parlato. Non hai visto storie, highlight, bio, link, immagini, grafica, montaggio né le risposte ai commenti: punti di forza e punti deboli parlano solo di quello che hai letto (argomenti, didascalie, tipi di post, numeri).
- Niente punteggi né giudizi sull'engagement: i numeri li mostriamo noi.

Rispondi SOLO con JSON valido.`;

/** Hashtag suggeriti senza spazi, simboli o doppioni, col cancelletto davanti. */
export function pulisciSuggeriti(parsed: any): void {
  const lista = parsed?.hashtag_analysis?.suggested;
  if (!Array.isArray(lista)) return;
  parsed.hashtag_analysis.suggested = pulisciHashtag(lista, 12).map((h) => "#" + h);
}

export function buildLegacyUserPrompt(competitorContext: string, owner?: AnalysisOwner | null, regole = ""): string {
  const settore = owner?.prof.profile.settore || "salute e benessere";
  const chi = owner
    ? `${owner.nome} (${owner.prof.label})`
    : "un professionista della salute";
  return `Sei un esperto di social media marketing nel settore ${settore}.

Analizza questo competitor e fornisci un'analisi strategica completa:

${competitorContext}

CONTESTO: L'analisi è per ${chi}, che vuole migliorare la propria presenza social. Le opportunità e gli hashtag suggeriti devono avere senso per questo mestiere (${settore}), non per un altro.${owner?.citta ? ` Chi chiede l'analisi lavora a ${owner.citta}: negli hashtag suggeriti una città, se c'è, è solo ${owner.citta}, mai quella del profilo analizzato.` : " Negli hashtag suggeriti non mettere la città del profilo analizzato."}
${regole ? `\n${regole}\n` : ""}
Rispondi SOLO con un JSON valido:
{
  "competitor_name": "@username o nome",
  "content_strategy": {
    "main_topics": ["lista dei 3-5 topic principali trattati"],
    "best_content_type": "tipo di contenuto che funziona meglio (carosello, reel, foto, etc.)",
    "tone_of_voice": "tono comunicativo usato"
  },
  "strengths": ["3-5 punti di forza visti nei post letti, con dettagli"],
  "weaknesses": ["3-5 punti deboli o argomenti scoperti, visti nei post letti"],
  "opportunities": ["3-5 opportunità che chi chiede l'analisi può sfruttare guardando questo competitor"],
  "content_ideas": [
    {
      "idea": "Idea specifica per un contenuto",
      "format": "carosello/reel/storia",
      "why": "Perché funzionerebbe basandosi sull'analisi"
    }
  ],
  "hashtag_analysis": {
    "most_used": ["hashtag più usati dal competitor"],
    "suggested": ["hashtag che chi chiede l'analisi dovrebbe usare"]
  },
  "summary": "Analisi riassuntiva in 3-4 frasi con insight actionable"
}`;
}
