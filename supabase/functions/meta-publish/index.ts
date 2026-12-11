import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { idAccountProfessionale, publishSingleImage, publishCarousel, publishStory } from '../_shared/instagramPublish.ts'
import { giroReel, leggiRigaReel, REEL_COLONNE, type RigaReelDb, type Client } from '../_shared/reelPublish.ts'
import { REEL_BUCKET, validaDidascalia } from '../_shared/brand/reel.ts'
import { controllaAccesso } from '../_shared/accesso.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    // --- JWT Authentication ---
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ success: false, error: 'Non autorizzato' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    const token = authHeader.replace('Bearer ', '')

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const supabaseAuth = createClient(
      supabaseUrl,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token)
    if (authError || !user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Non autorizzato' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    const verified_user_id = user.id

    // Prova finita o pagamento non andato a buon fine: niente pubblicazioni.
    {
      const accesso = await controllaAccesso(supabase, verified_user_id)
      if (!accesso.ok) {
        return new Response(
          JSON.stringify({ success: false, error: accesso.error, motivo: accesso.motivo }),
          { status: accesso.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    const body = await req.json()
    const {
      connection_id, platform, content,
      // Legacy: caller passes already-public URLs (still accepted)
      image_url, carousel_urls,
      // New: caller passes storage paths; signed URLs are minted server-side
      // right before publishing (TTL > the entire Meta Graph download window).
      image_path, image_paths, image_bucket,
      // 'story' pubblica come storia 24h invece che come post nel feed;
      // 'reel' pubblica un video caricato nel bucket social-video
      media_type,
      video_path, cover_path, thumb_offset_ms, share_to_feed, hashtags,
    } = body
    console.log('meta-publish request:', JSON.stringify({
      connection_id, platform,
      has_image_url: !!image_url, carousel_url_count: carousel_urls?.length,
      has_image_path: !!image_path, image_path_count: image_paths?.length, image_bucket,
    }))

    if (!connection_id || !platform || !content) {
      return new Response(
        JSON.stringify({ success: false, error: 'Parametri mancanti' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Ownership pre-check: when the caller asks us to sign storage paths we
    // MUST verify the paths belong to the caller. Otherwise an authenticated
    // user could request a signed URL for someone else's slide and publish it.
    const userPrefix = verified_user_id + '/'
    const allInputPaths: string[] = []
    if (typeof image_path === 'string') allInputPaths.push(image_path)
    if (Array.isArray(image_paths)) {
      for (const p of image_paths) if (typeof p === 'string') allInputPaths.push(p)
    }
    if (media_type === 'reel') {
      if (typeof video_path !== 'string' || !video_path) return errorResponse('Manca il video del Reel', 400)
      allInputPaths.push(video_path)
      if (cover_path != null) {
        if (typeof cover_path !== 'string') return errorResponse('Copertina non valida', 400)
        allInputPaths.push(cover_path)
      }
    }
    for (const p of allInputPaths) {
      if (!p.startsWith(userPrefix)) {
        console.warn('meta-publish ownership reject', { user: verified_user_id, path: p })
        return errorResponse('Path non autorizzato', 403)
      }
    }

    // Read decrypted token via security-definer RPC (token is encrypted at rest).
    const { data: connRows, error: connError } = await supabase
      .rpc('get_meta_connection_token', { p_connection_id: connection_id })

    const connection = Array.isArray(connRows) ? connRows[0] : null

    if (connError || !connection) {
      return new Response(
        JSON.stringify({ success: false, error: 'Connessione non trovata' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!connection.is_active) {
      return new Response(
        JSON.stringify({ success: false, error: 'Connessione non attiva' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Verify the connection belongs to the authenticated user (IDOR protection)
    if (connection.user_id !== verified_user_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'Non autorizzato' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (connection.token_expires_at && new Date(connection.token_expires_at) < new Date()) {
      return errorResponse('Token scaduto. Riconnetti Instagram dalle impostazioni.', 401)
    }

    const accessToken = connection.page_access_token
    const igIdSalvato = connection.instagram_business_id

    if (!accessToken) {
      return errorResponse('Token non disponibile (configurazione Vault mancante)', 500)
    }

    if (platform === 'facebook') {
      return errorResponse('La pubblicazione su Facebook non è supportata con Instagram Business Login.', 400)
    }

    if (platform !== 'instagram') {
      return errorResponse('Piattaforma non supportata', 400)
    }

    if (!igIdSalvato) {
      return errorResponse('Nessun account Instagram collegato', 400)
    }

    if (media_type === 'reel') {
      return await pubblicaReelOra(supabase, {
        userId: verified_user_id, connectionId: connection_id, content, hashtags,
        videoPath: video_path, coverPath: cover_path, thumbOffsetMs: thumb_offset_ms, shareToFeed: share_to_feed,
      })
    }

    // L'ID dell'account professionale, non quello salvato al collegamento (10/12/2026).
    const igId = await idAccountProfessionale(igIdSalvato, accessToken)

    // Resolve paths → signed URLs at publish time (TTL 10 min; Meta downloads
    // each image during the container creation, well within the window).
    const bucket = (typeof image_bucket === 'string' && image_bucket) || 'carousel-images'
    let resolvedImageUrl: string | null = image_url || null
    let resolvedCarouselUrls: string[] | null = Array.isArray(carousel_urls) ? carousel_urls : null

    if (Array.isArray(image_paths) && image_paths.length > 0) {
      const { data: signed, error: signErr } = await supabase.storage
        .from(bucket)
        .createSignedUrls(image_paths, 60 * 10)
      if (signErr || !signed) {
        return errorResponse('Errore generazione URL firmate: ' + (signErr?.message || 'unknown'), 500)
      }
      resolvedCarouselUrls = signed.map((s: any) => s.signedUrl)
    } else if (typeof image_path === 'string' && image_path) {
      const { data: signed, error: signErr } = await supabase.storage
        .from(bucket)
        .createSignedUrl(image_path, 60 * 10)
      if (signErr || !signed) {
        return errorResponse('Errore generazione URL firmata: ' + (signErr?.message || 'unknown'), 500)
      }
      resolvedImageUrl = signed.signedUrl
    }

    // Storia 24h: va valutata prima del feed, dopo la risoluzione degli URL
    // firmati (il container Instagram scarica l'immagine da quell'URL).
    if (media_type === 'story') {
      if (!resolvedImageUrl) {
        return errorResponse('Una storia richiede un\'immagine', 400)
      }
      const result = await publishStory(igId, accessToken, resolvedImageUrl)
      if (!result.success) return errorResponse(result.error || 'Pubblicazione storia fallita')
      return new Response(
        JSON.stringify({ success: true, post_id: result.postId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Carousel post
    if (resolvedCarouselUrls && resolvedCarouselUrls.length > 1) {
      const result = await publishCarousel(igId, accessToken, content, resolvedCarouselUrls)
      if (!result.success) return errorResponse(result.error || 'Pubblicazione fallita')
      return new Response(
        JSON.stringify({ success: true, post_id: result.postId }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Single image post
    if (!resolvedImageUrl) {
      return errorResponse('Instagram richiede almeno un\'immagine', 400)
    }

    const result = await publishSingleImage(igId, accessToken, content, resolvedImageUrl)
    if (!result.success) return errorResponse(result.error || 'Pubblicazione fallita')
    return new Response(
      JSON.stringify({ success: true, post_id: result.postId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Meta publish error:', error)
    return new Response(
      JSON.stringify({ success: false, error: error.message || 'Errore sconosciuto' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

function errorResponse(message: string, status = 400) {
  return new Response(
    JSON.stringify({ success: false, error: message }),
    { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
}

/**
 * «Pubblica ora» per un Reel. Non si aspetta Instagram fino alla fine: si
 * crea la riga e il container, si controlla per ~20 secondi (i video corti
 * spesso sono già pronti) e poi, se serve, finisce il cron ogni 2 minuti.
 */
async function pubblicaReelOra(
  supabase: Client,
  r: {
    userId: string; connectionId: string; content: string; hashtags?: string | null;
    videoPath: string; coverPath?: string | null; thumbOffsetMs?: number | null; shareToFeed?: boolean;
  },
) {
  const didascalia = validaDidascalia(r.hashtags ? `${r.content}\n\n${r.hashtags}` : r.content)
  if (didascalia.errori.length > 0) return errorResponse(didascalia.errori[0], 400)

  const { data: inserita, error: insErr } = await supabase
    .from('published_posts')
    .insert({
      user_id: r.userId,
      content: r.content,
      hashtags: r.hashtags || null,
      platforms: ['instagram'],
      connection_id: r.connectionId,
      status: 'scheduled',
      scheduled_for: new Date().toISOString(),
      attempts: 0,
      media_type: 'reel',
      video_path: r.videoPath,
      video_bucket: REEL_BUCKET,
      cover_path: r.coverPath || null,
      thumb_offset_ms: Number.isFinite(r.thumbOffsetMs) && (r.thumbOffsetMs as number) > 0 ? Math.round(r.thumbOffsetMs as number) : null,
      share_to_feed: r.shareToFeed !== false,
    })
    .select(REEL_COLONNE)
    .single()
  if (insErr || !inserita) return errorResponse('Non riesco a salvare il Reel: ' + (insErr?.message || 'errore'), 500)

  const riga = inserita as unknown as RigaReelDb
  let esito = await giroReel(supabase, riga)
  for (let i = 0; i < 4 && (esito.esito === 'in_elaborazione' || esito.esito === 'saltato'); i++) {
    await new Promise((res) => setTimeout(res, 5000))
    const attuale = await leggiRigaReel(supabase, riga.id)
    if (!attuale) break
    if (attuale.status === 'published') { esito = { esito: 'pubblicato', mediaId: null }; break }
    if (attuale.status !== 'processing' || !attuale.ig_container_id) break
    esito = await giroReel(supabase, attuale)
  }

  const json = (corpo: Record<string, unknown>, status = 200) => new Response(
    JSON.stringify(corpo),
    { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
  )
  switch (esito.esito) {
    case 'pubblicato':
      return json({ success: true, status: 'published', reel_id: riga.id, post_id: esito.mediaId })
    case 'fallito':
      return json({ success: false, status: 'failed', reel_id: riga.id, error: esito.errore }, 400)
    case 'riprova':
      return json({
        success: true, status: 'scheduled', reel_id: riga.id,
        message: `${esito.errore} Riprovo da solo tra pochi minuti.`,
      })
    default:
      return json({
        success: true, status: 'processing', reel_id: riga.id,
        message: 'Instagram sta preparando il video: esce da solo appena è pronto, di solito in pochi minuti.',
      })
  }
}
