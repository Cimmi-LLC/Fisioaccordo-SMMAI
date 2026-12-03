import { esitoProfiloLetto } from "../_shared/brand/analisiCompetitor.ts";
import type { ScrapedRaw, ApifyPost, ApifyProfile } from "./types.ts";

const APIFY_BASE = "https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items";

function cleanUsername(username: string): string {
  return username
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?instagram\.com\//, "")
    .replace(/\/$/, "");
}

/**
 * Scrape Instagram posts (last 12) for a given username via Apify.
 * Returns null on any failure.
 */
export async function scrapeInstagramPosts(
  username: string,
  apifyToken: string
): Promise<ScrapedRaw | null> {
  try {
    const cu = cleanUsername(username);
    console.log("[apify] scraping posts for:", cu);

    const response = await fetch(
      `${APIFY_BASE}?token=${apifyToken}&timeout=60`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usernames: [cu],
          resultsType: "posts",
          resultsLimit: 12,
          searchType: "user",
        }),
        // Apify chiude il suo lavoro a 60 s; la richiesta non resta aperta
        // oltre 75 s (revisione v4, riga 1: durata massima).
        signal: AbortSignal.timeout(75_000),
      }
    );

    if (!response.ok) {
      console.error("[apify] posts error status:", response.status);
      return null;
    }

    const items = await response.json();
    if (!items || items.length === 0) return null;

    const posts: ApifyPost[] = items
      .filter((p: any) => !p.error)
      .map((p: any) => ({
        caption: (p.caption || "").substring(0, 500),
        likes: p.likesCount || 0,
        comments: p.commentsCount || 0,
        views: p.videoViewCount || p.videoPlayCount || null,
        type: p.type || "unknown",
        timestamp: p.timestamp || "",
        hashtags: p.hashtags || [],
        url: p.url || "",
      }));

    if (posts.length === 0) return null;

    const totalLikes = posts.reduce((sum, p) => sum + p.likes, 0);
    const totalComments = posts.reduce((sum, p) => sum + p.comments, 0);

    return {
      username: cu,
      postsCount: posts.length,
      posts,
      totalLikes,
      totalComments,
      avgLikes: Math.round(totalLikes / posts.length),
      avgComments: Math.round(totalComments / posts.length),
    };
  } catch (err) {
    console.error("[apify] scrape posts exception:", err);
    return null;
  }
}

/**
 * Scrape Instagram profile details (followers, biography, ecc).
 * Used to calculate engagement_rate. Returns null on failure (graceful).
 */
export async function scrapeInstagramProfile(
  username: string,
  apifyToken: string
): Promise<ApifyProfile | null> {
  try {
    const cu = cleanUsername(username);
    console.log("[apify] scraping profile for:", cu);
    const inizio = Date.now();

    const response = await fetch(
      `${APIFY_BASE}?token=${apifyToken}&timeout=30`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usernames: [cu],
          resultsType: "details",
          resultsLimit: 1,
          searchType: "user",
        }),
        signal: AbortSignal.timeout(40_000),
      }
    );

    if (!response.ok) {
      console.error("[apify] profile error status:", response.status);
      return null;
    }

    // Note revisione v5: un profilo inesistente si distingue da un errore di
    // lettura. Se Apify risponde con un elemento «error» (not_found, «Page
    // not found», «Empty or private data»…) il profilo non c'è o è privato;
    // una lista vuota resta «non so» (può essere un giro finito per tempo).
    // Revisione v6 (03/12/2026): un profilo inesistente spesso torna come
    // lista vuota, in pochi secondi. Una lista vuota arrivata presto vuol dire
    // «non c'è»; arrivata vicino al tempo massimo resta «non so».
    const items = await response.json();
    const esito = esitoProfiloLetto(items, Date.now() - inizio);
    if (esito === "vuoto") return { ...profiloInesistente(cu, false), vuoto: true };
    if (esito === "non_so") return null;

    const p = items[0];
    if (esito === "errore") return profiloInesistente(cu, /private|privat/i.test(`${p.error} ${p.errorDescription || ""}`));

    return {
      username: cu,
      followersCount: typeof p.followersCount === "number" ? p.followersCount : null,
      followsCount: typeof p.followsCount === "number" ? p.followsCount : null,
      biography: p.biography || "",
      fullName: p.fullName || "",
      verified: !!p.verified,
      privato: p.private === true,
    };
  } catch (err) {
    console.error("[apify] scrape profile exception:", err);
    return null;
  }
}

function profiloInesistente(username: string, privato: boolean): ApifyProfile {
  return { username, followersCount: null, followsCount: null, biography: "", fullName: "", verified: false, privato, inesistente: !privato };
}
