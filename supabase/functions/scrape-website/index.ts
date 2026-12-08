import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { coloriDelSito, type BrandColor } from "../_shared/brand/coloriSito.ts";
import { linkDelSito, pagineDaLeggere, testoTestataPiede, vociDelMenu, whatsappDalHtml } from "../_shared/brand/datiDelSito.ts";
import { LOGO_MAX_BYTE, linkPubblico, logoComeDataUrl } from "../_shared/brand/logoDaSito.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function stripHtml(html: string): string {
  // Remove scripts, styles, nav, footer
  html = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<style[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<nav[\s\S]*?<\/nav>/gi, "");
  html = html.replace(/<footer[\s\S]*?<\/footer>/gi, "");
  html = html.replace(/<header[\s\S]*?<\/header>/gi, "");
  // Remove all tags, keep text
  html = html.replace(/<[^>]+>/g, " ");
  // Clean whitespace
  html = html.replace(/\s+/g, " ").trim();
  return html;
}

function extractMeta(html: string, name: string): string {
  const match = html.match(new RegExp(`<meta[^>]*(?:name|property)=["']${name}["'][^>]*content=["']([^"']*?)["']`, "i"))
    || html.match(new RegExp(`<meta[^>]*content=["']([^"']*?)["'][^>]*(?:name|property)=["']${name}["']`, "i"));
  return match?.[1] || "";
}

function extractTitle(html: string): string {
  const match = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return match?.[1]?.trim() || "";
}

/**
 * Try to find a logo URL in the HTML. Priority:
 *  1. <img> with class/id/alt containing "logo" (most reliable)
 *  2. JSON-LD Organization.logo
 *  3. Apple touch icon (usually high-res)
 *  4. Standard favicon
 * Returns absolute URL, or empty string.
 */
function extractLogo(html: string, baseUrl: string): string {
  const candidates: string[] = [];

  // 1. <img> tags with "logo" in class, id, or alt
  const imgMatches = html.matchAll(/<img\s+[^>]*?(?:class|id|alt)\s*=\s*["'][^"']*logo[^"']*["'][^>]*?>/gi);
  for (const m of imgMatches) {
    const srcMatch = m[0].match(/src\s*=\s*["']([^"']+)["']/i);
    if (srcMatch?.[1]) candidates.push(srcMatch[1]);
  }

  // 2. JSON-LD organization logo
  const jsonLdMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of jsonLdMatches) {
    try {
      const obj = JSON.parse(m[1].trim());
      const logo = obj?.logo?.url || (typeof obj?.logo === 'string' ? obj.logo : null);
      if (logo) candidates.push(logo);
    } catch { /* skip */ }
  }

  // 3. Apple touch icon (often higher-res than favicon)
  const appleMatch = html.match(/<link[^>]+rel=["'](?:apple-touch-icon|apple-touch-icon-precomposed)["'][^>]*href=["']([^"']+)["']/i);
  if (appleMatch?.[1]) candidates.push(appleMatch[1]);

  // 4. Standard favicon
  const iconMatch = html.match(/<link[^>]+rel=["'](?:icon|shortcut icon)["'][^>]*href=["']([^"']+)["']/i);
  if (iconMatch?.[1]) candidates.push(iconMatch[1]);

  if (candidates.length === 0) return "";

  // Resolve to absolute URL
  try {
    return new URL(candidates[0], baseUrl).toString();
  } catch {
    return candidates[0];
  }
}

function extractHeadings(html: string): string[] {
  const headings: string[] = [];
  const matches = html.matchAll(/<h[1-6][^>]*>([^<]*(?:<[^>]+>[^<]*)*)<\/h[1-6]>/gi);
  for (const m of matches) {
    const text = m[1].replace(/<[^>]+>/g, "").trim();
    if (text.length > 3 && text.length < 200) headings.push(text);
  }
  return headings.slice(0, 20);
}

/**
 * Jina Reader fallback (r.jina.ai) — free service that renders the page in a
 * real browser and returns Markdown. Bypasses datacenter-IP blocks like
 * SiteGround's sgcaptcha (which serve an empty captcha page to Deno fetch).
 * Rate limit without API key: ~20 rpm per IP — fine for onboarding traffic.
 *
 * Returns a SYNTHETIC HTML document (title + body text wrapped in tags) so the
 * downstream extractors (title/headings/bodyText) keep working unchanged.
 */
async function tryJinaFallback(url: string): Promise<string | null> {
  try {
    console.log("Trying Jina Reader fallback for:", url);
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 30000);
    const res = await fetch(`https://r.jina.ai/${url}`, { signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) {
      console.warn("Jina fallback HTTP", res.status);
      return null;
    }
    const md = await res.text();
    if (!md || md.length < 300) return null;

    // Parse the Jina envelope: "Title: …\nURL Source: …\nMarkdown Content:\n…"
    const titleMatch = md.match(/^Title:\s*(.+)$/m);
    const title = titleMatch?.[1]?.trim() ?? "";
    const contentIdx = md.indexOf("Markdown Content:");
    const body = contentIdx >= 0 ? md.slice(contentIdx + "Markdown Content:".length) : md;

    // Strip markdown syntax noise (links, images) but keep the text.
    const text = body
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")       // images
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")     // links → keep label
      .replace(/[#>*_`~-]{1,}/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length < 200) return null;

    // Headings from markdown (## Foo) BEFORE we stripped them — re-extract from raw body
    const headings = Array.from(body.matchAll(/^#{1,4}\s+(.{4,120})$/gm)).map((m) => m[1].trim());

    // Synthetic HTML so the existing extractors work as-is
    const headingTags = headings.slice(0, 20).map((h) => `<h2>${h}</h2>`).join("\n");
    return `<html><head><title>${title}</title></head><body>${headingTags}<p>${text}</p></body></html>`;
  } catch (err) {
    console.error("Jina fallback exception:", err);
    return null;
  }
}

async function tryApifyFallback(url: string): Promise<string | null> {
  const APIFY_API_TOKEN = Deno.env.get("APIFY_API_TOKEN");
  if (!APIFY_API_TOKEN) return null;
  try {
    console.log("Trying Apify fallback for:", url);
    // cheerio crawler (raw HTTP, ~5-15s vs playwright's 45s+) routed through
    // Apify RESIDENTIAL proxy — sites like SiteGround/Aruba block datacenter
    // IPs (ours AND Apify's default pool), residential exits bypass that.
    const response = await fetch(
      `https://api.apify.com/v2/acts/apify~website-content-crawler/run-sync-get-dataset-items?token=${APIFY_API_TOKEN}&timeout=90`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startUrls: [{ url }],
          maxCrawlPages: 1,
          maxResults: 1,
          crawlerType: "cheerio",
          proxyConfiguration: {
            useApifyProxy: true,
            apifyProxyGroups: ["RESIDENTIAL"],
          },
        }),
      }
    );
    if (!response.ok) {
      console.error("Apify fallback failed:", response.status, (await response.text().catch(() => "")).slice(0, 150));
      return null;
    }
    const items = await response.json();
    if (!items || items.length === 0) return null;
    const item = items[0];
    if (item.html) return item.html;
    // text/markdown → wrap in synthetic HTML so downstream extractors work
    const text = (item.text || item.markdown || "").replace(/\s+/g, " ").trim();
    if (text.length < 200) return null;
    const title = item.metadata?.title || item.title || "";
    return `<html><head><title>${title}</title></head><body><p>${text}</p></body></html>`;
  } catch (err) {
    console.error("Apify fallback exception:", err);
    return null;
  }
}

// ── Colori del brand ────────────────────────────────────────────────
// La lettura dei colori sta in _shared/brand/coloriSito.ts (pura, coi test).

/** Fogli di stile del tema (stesso dominio, niente core WordPress o plugin), max 3. */
async function fetchThemeCss(html: string, baseUrl: string): Promise<string> {
  const hrefs: string[] = [];
  for (const m of html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi)) {
    const href = m[0].match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    let abs: URL;
    try { abs = new URL(href, baseUrl); } catch { continue; }
    if (abs.hostname !== new URL(baseUrl).hostname) continue;
    const path = abs.pathname;
    const isTheme = /\/wp-content\/themes\//.test(path) || /\/uploads\/elementor\/css\//.test(path) || !/\/wp-(?:includes|admin|content\/plugins)\//.test(path);
    if (isTheme && !hrefs.includes(abs.href)) hrefs.push(abs.href);
    if (hrefs.length >= 3) break;
  }
  const parts = await Promise.all(hrefs.map(async (u) => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(u, { signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0" } });
      clearTimeout(t);
      if (!r.ok) return "";
      return (await r.text()).slice(0, 400_000);
    } catch { return ""; }
  }));
  return parts.join("\n");
}

async function extractBrandColors(html: string, baseUrl: string): Promise<BrandColor[]> {
  return coloriDelSito(html, await fetchThemeCss(html, baseUrl));
}

const INTESTAZIONI_BROWSER = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7",
};

/**
 * Una pagina interna del sito (revisione v6, 03/12/2026: si leggeva solo la
 * home e dei servizi del poliambulatorio ne restava uno). Tempo massimo 6
 * secondi; se non risponde si va avanti senza.
 */
async function leggiPagina(url: string): Promise<{ url: string; titolo: string; testo: string; html: string } | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(url, { headers: INTESTAZIONI_BROWSER, redirect: "follow", signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok || !/text\/html/i.test(r.headers.get("content-type") || "text/html")) return null;
    const html = (await r.text()).slice(0, 600_000);
    if (html.length < 300 || /sgcaptcha|__cf_chl|checking your browser/i.test(html)) return null;
    return { url, titolo: extractTitle(html), testo: stripHtml(html).slice(0, 3000), html };
  } catch {
    return null;
  }
}

function extractJsonLd(html: string): any[] {
  const results: any[] = [];
  const matches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of matches) {
    try {
      results.push(JSON.parse(m[1]));
    } catch { /* skip */ }
  }
  return results;
}

/**
 * Il logo copiato come data URL (revisione v7, 08/12/2026): le storie si
 * disegnano nel browser, che non può disegnare un'immagine presa da un altro
 * sito senza il suo permesso (CORS). Copiato qui, il logo nel Kit non è più un
 * collegamento al sito dello studio. null se non si scarica o non è un'immagine.
 */
async function scaricaLogo(link: string): Promise<string | null> {
  if (!link || !linkPubblico(link)) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    // I rinvii si seguono a mano (al massimo 4): ogni indirizzo, prima di
    // chiederlo, deve essere un sito pubblico, non la rete interna.
    let indirizzo = link;
    let r: Response | null = null;
    for (let salto = 0; salto <= 4; salto++) {
      r = await fetch(indirizzo, {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", "Accept": "image/*,*/*;q=0.5" },
        redirect: "manual",
        signal: controller.signal,
      });
      if (r.status < 300 || r.status >= 400) break;
      const dove = r.headers.get("location");
      await r.body?.cancel();
      if (!dove) return null;
      const prossimo = new URL(dove, indirizzo).href;
      if (!linkPubblico(prossimo)) return null;
      indirizzo = prossimo;
      r = null;
    }
    if (!r || !r.ok || !r.body) return null;
    const lunghezza = Number(r.headers.get("content-length") || 0);
    if (lunghezza > LOGO_MAX_BYTE) {
      await r.body.cancel();
      return null;
    }
    // Si legge al massimo LOGO_MAX_BYTE + 1 byte: oltre, il logo resta un link.
    const pezzi: Uint8Array[] = [];
    let letti = 0;
    const lettore = r.body.getReader();
    for (;;) {
      const { done, value } = await lettore.read();
      if (done) break;
      letti += value.length;
      if (letti > LOGO_MAX_BYTE) {
        await lettore.cancel();
        return null;
      }
      pezzi.push(value);
    }
    const byte = new Uint8Array(letti);
    let pos = 0;
    for (const p of pezzi) {
      byte.set(p, pos);
      pos += p.length;
    }
    return logoComeDataUrl(byte);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { url, logo } = await req.json();

    // Solo il logo (revisione v7): per i Kit che hanno ancora il logo come
    // collegamento a un altro sito, le storie lo chiedono qui.
    if (typeof logo === "string" && !url) {
      const logoDataUrl = await scaricaLogo(logo);
      return new Response(JSON.stringify(logoDataUrl ? { success: true, logoDataUrl } : { success: false, error: "logo" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!url || typeof url !== "string") {
      return new Response(JSON.stringify({ success: false, error: "url_required" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate URL format
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.startsWith("http") ? url : "https://" + url);
    } catch {
      return new Response(JSON.stringify({ success: false, error: "invalid_url" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Scraping website:", parsedUrl.href);

    // Fetch homepage
    let html = "";
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(parsedUrl.href, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "Accept-Language": "it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7",
          "Accept-Encoding": "gzip, deflate, br",
          "Cache-Control": "no-cache",
          "Pragma": "no-cache",
          "Sec-Ch-Ua": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
          "Sec-Ch-Ua-Mobile": "?0",
          "Sec-Ch-Ua-Platform": '"macOS"',
          "Sec-Fetch-Dest": "document",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-User": "?1",
          "Upgrade-Insecure-Requests": "1",
        },
        redirect: "follow",
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        // Blocked/unreachable via direct fetch. Fallback chain: Jina (fast,
        // real browser, bypasses datacenter-IP blocks) → Apify (slow, last resort).
        const fallback = await tryJinaFallback(parsedUrl.href) || await tryApifyFallback(parsedUrl.href);
        if (fallback) {
          html = fallback;
        } else {
          return new Response(JSON.stringify({ success: false, error: "unreachable" }), {
            status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } else {
        html = await response.text();
      }
    } catch (err: any) {
      const fallback = await tryJinaFallback(parsedUrl.href) || await tryApifyFallback(parsedUrl.href);
      if (fallback) {
        html = fallback;
      } else {
        const errorType = err.name === "AbortError" ? "timeout" : "unreachable";
        return new Response(JSON.stringify({ success: false, error: errorType }), {
          status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Anti-bot pages often return 200 with a near-empty captcha shell
    // (e.g. SiteGround sgcaptcha meta-refresh, ~170 bytes). Detect and fall back.
    const looksLikeCaptcha = html.length < 600 || /sgcaptcha|__cf_chl|checking your browser/i.test(html);
    if (looksLikeCaptcha) {
      console.warn("Direct fetch returned captcha/empty shell, trying fallbacks");
      const fallback = await tryJinaFallback(parsedUrl.href) || await tryApifyFallback(parsedUrl.href);
      if (fallback) html = fallback;
    }

    if (!html || html.length < 100) {
      return new Response(JSON.stringify({ success: false, error: "empty" }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Extract data
    const title = extractTitle(html);
    const description = extractMeta(html, "description");
    const ogTitle = extractMeta(html, "og:title");
    const ogDescription = extractMeta(html, "og:description");
    const ogImage = extractMeta(html, "og:image");
    const logoUrl = extractLogo(html, url);
    const headings = extractHeadings(html);
    const jsonLd = extractJsonLd(html);
    const bodyText = stripHtml(html).substring(0, 8000);

    // Revisione v6: menu, pagine dei servizi (e una dei contatti o del team),
    // WhatsApp e testo di testata e piè di pagina, che stripHtml toglie.
    const linkSito = linkDelSito(html, parsedUrl.href);
    const menu = vociDelMenu(linkSito);
    const contattiTesto = testoTestataPiede(html);
    // Revisione v7: insieme alle pagine si copia anche il logo.
    const [pagineLette, logoDataUrl] = await Promise.all([
      Promise.all(pagineDaLeggere(linkSito, parsedUrl.href, 4).map(leggiPagina)),
      scaricaLogo(logoUrl),
    ]);
    const lette = pagineLette.filter((p): p is NonNullable<typeof p> => !!p);
    const pagine = lette.map(({ url: u, titolo, testo }) => ({ url: u, titolo, testo }));
    // Dalle pagine interne anche dati strutturati e contatti, se la home non li ha.
    for (const p of lette) jsonLd.push(...extractJsonLd(p.html).slice(0, 3));
    const tuttoHtml = [html, ...lette.map((p) => p.html)].join("\n");
    const wa = whatsappDalHtml(tuttoHtml);
    const contattiPagine = lette.map((p) => testoTestataPiede(p.html, 600)).filter(Boolean);

    // Try to extract contact info
    // «tel:%2B39…» compreso: il numero si ripulisce dopo (telefonoPulito).
    const phoneMatch = tuttoHtml.match(/href\s*=\s*["']tel:([^"'>]+)["']/i) || tuttoHtml.match(/tel:([+\d\s\-().]+)/i);
    const emailMatch = tuttoHtml.match(/(?:mailto:|href="mailto:)([^"'\s?]+@[^"'\s?]+)/i);
    const addressMatch = html.match(/(?:Via|Viale|Corso|Piazza|Largo|Strada)[^<,]{5,80}/i);

    // Colori del brand: ripuliti dai colori interni di WordPress/Elementor/
    // Bootstrap e ordinati per frequenza (prima venivano presi i primi 10 in
    // ordine di apparizione, cioe quelli dell'editor di WordPress).
    let brandColors: BrandColor[] = [];
    try {
      brandColors = await extractBrandColors(html, parsedUrl.href);
    } catch (err) {
      console.warn("estrazione colori fallita, continuo senza:", err);
    }
    const cssColors = brandColors.map((c) => c.hex);

    const result = {
      success: true,
      cssColors: cssColors.slice(0, 10),
      cssColorCounts: brandColors.slice(0, 10),
      title: ogTitle || title,
      description: ogDescription || description,
      headings,
      bodyText,
      ogImage,
      logoUrl,
      // Il logo copiato (data URL), o null: è quello da salvare nel Kit.
      logoDataUrl,
      jsonLd,
      phone: phoneMatch?.[1]?.trim() || null,
      email: emailMatch?.[1]?.trim() || null,
      address: addressMatch?.[0]?.trim() || null,
      whatsapp: wa.numero || null,
      haWhatsapp: wa.presente,
      contattiTesto: [contattiTesto, ...contattiPagine.filter((c) => c !== contattiTesto)].join(" | ").slice(0, 2500),
      menu,
      pagine,
    };

    console.log("Scraping complete. Text length:", bodyText.length, "Headings:", headings.length, "Pagine lette:", pagine.length);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("scrape-website error:", e);
    return new Response(JSON.stringify({ success: false, error: "unreachable" }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
