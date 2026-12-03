# Tenuta sotto sforzo

Revisione v4 del reparto social, riga 1; revisione v5, «Blocco generale» e priorità 2.
Indagine del 02/12/2026 sui log di Supabase (progetto `cktdoqvyyvjlkpahbjyi`, eu-west-1, Postgres 17.6), solo in lettura.

## In breve

- **27/11/2026**: la piattaforma non si è bloccata per «oltre 25 minuti», ma per **circa 2 ore e 10 minuti**, dalle 17:01 alle 19:10 circa, ora italiana.
- La causa è il **database su Nano** (0,5 GB di memoria): ha finito la memoria e si è quasi fermato. Le storie lunghe sono state le prime a fallire, ma non è dimostrato che lo abbiano causato loro.
- **01/12/2026, 17:22-18:06**: stesso guasto, con un riavvio del database alle 18:05 italiane.
- **Dal 02/12/2026 alle 9:16 il database è su Small** (2 GB). Da quel momento è sano: le letture rispondono in 0,1 secondi e non c'è più nessun errore 5xx.
- Nel codice ora ogni generazione lunga ha una durata massima sul server. Nel sito, ogni scheda fa una generazione lunga alla volta.

Gli orari sono italiani (UTC+1) dove non è scritto altro. I log danno gli orari in UTC.

## 1. Il blocco del 27/11/2026

### Cosa è successo, minuto per minuto

| Ora (UTC) | Ora italiana | Cosa dicono i log |
|---|---|---|
| 12:00-13:00 | 13-14 | Le letture del database sono già lente: p95 di 15,9 s e 21 errori 5xx in un'ora |
| 15:00-16:00 | 16-17 | **L'ora più carica del giorno**: 877 richieste fra caroselli, immagini e storie insieme. Letture con p95 di 8,5 s |
| 15:58-16:05 | 16:58-17:05 | Sei generazioni di storie: 20 s, 23 s, 32 s, 76 s, 74 s, 97 s |
| 16:01 | 17:01 | Il login (`/auth/v1/user`) risponde con un 504 dopo 51 s. Seguono i 522/524 |
| 16:02 | 17:02 | Una query di controllo del database dura 16,2 s. Un checkpoint di 19 pagine impiega 71 s a scrivere |
| 16:06-17:34 | 17:06-18:34 | **Nessuna riga nei log del database**, nemmeno il lavoro programmato che gira ogni minuto: il database è fermo |
| 16:08:52 | 17:08:52 | Una generazione di storie viene chiusa dal gateway con un **504 dopo 150,045 s** |
| 17:34-18:18 | 18:34-19:18 | Il database torna a scrivere, lentissimo: checkpoint di 2-4 pagine da 242-431 s, query da 51-127 s, «autovacuum worker took too long to start» alle 18:10, «archive command failed» alle 17:55 |
| 18:10 | 19:10 | Le richieste tornano normali |

In quelle due ore quasi tutte le richieste del sito tornano in errore 5xx: login, lettura dei brand, impostazioni. Alcune letture di `brands` e `user_settings` restano appese fino a **773 secondi**. Per chi usava il sito la pagina restava bianca: il sito non riusciva nemmeno a leggere la sessione.

### Il segno della macchina senza memoria

Tempo massimo dei checkpoint del database, ora per ora, il 27/11 (UTC). Di solito un checkpoint dura 0,6-1 s.

| Ora (UTC) | 14 | 15 | 16 | 17 | 18 | dalle 20 |
|---|---|---|---|---|---|---|
| Checkpoint più lento | 24 s | 23 s | 77 s | 313 s | 432 s | sotto 1 s |

Il database non si è riavviato: si è **congelato**. Scrivere su disco poche pagine richiedeva minuti. È quello che fa una macchina che usa lo swap perché ha finito la memoria.

### Era lento anche a riposo

Tempo di risposta delle letture del sito (`/rest/v1`), p95 per ora, il 27/11 su Nano:

| Ora (UTC) | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|
| p95 | 1,15 s | 1,0 s | 15,9 s | 6,7 s | 3,9 s | 8,5 s |
| Richieste | basse | basse | (21 errori 5xx) | | | 877 |

Anche con 108 richieste all'ora una lettura di un singolo brand poteva metterci più di un secondo. Fra le 15:50 e le 16:02 UTC c'erano solo 400 richieste circa, eppure `GET brands` arrivava a 10,4 s, `auth/user` a 51 s e `user_settings` a 6,6 s.

## 2. La fermata del 01/12/2026, 17:22-18:06

Stessa firma del 27/11:

- 16:05 UTC: viene applicata una migrazione.
- 16:17 UTC: un timeout; una query su `pg_settings` impiega 10,8 s.
- 16:22 UTC: parte un checkpoint che non finisce.
- Poi le connessioni vengono chiuse e alle **17:05 UTC il database si riavvia** («the database system is not accepting connections»).
- Fra le 17:00 e le 17:10 UTC ci sono 28 errori 5xx.

Il grafico della macchina a 7 giorni, visto il 01/12 nel pannello di Supabase, segnava lo swap a 650-720 MB, la memoria impegnata a 1,8-1,9 GB su 0,5 GB e lo stato «SEVERE». Quella finestra di 7 giorni comprende anche il 27/11.

## 3. Dopo il passaggio a Small (02/12/2026, 9:16)

| | Nano (27/11) | Small (02/12, dalle 9 UTC) |
|---|---|---|
| Letture `/rest/v1`, p95 | 1-16 s | **107-139 ms** |
| Errori 5xx | centinaia | **0** (3 alle 8 UTC, durante il cambio) |
| Checkpoint | fino a 432 s | quasi sempre sotto 1-4 s; massimo 25 s alle 13 UTC e 22 s alle 14 UTC, durante le prove della v5 |
| Traffico | 877 richieste/ora e il database si ferma | 697 richieste/ora senza un errore |

Impostazioni di oggi su Small: `shared_buffers` 512 MB, `effective_cache_size` 1,5 GB, `max_connections` 90, `statement_timeout` 120 s, `work_mem` 5 MB.

Il database pesa 71 MB in tutto: la tabella più grande è `brands` con 31 MB, poi `virali_video` con 7 MB. I dati sono pochi. Il limite era la memoria della macchina, non la quantità di dati.

Gli avvisi di Supabase sulle prestazioni sono tutti ordinari: indici non usati, chiavi esterne senza indice, regole di accesso doppie, connessioni di Auth a numero fisso invece che in percentuale. Nessuno di questi spiega un blocco di due ore.

## 4. Cosa è dimostrato e cosa no

**Dimostrato** (con i log):

- Il 27/11 e il 01/12 il database era senza risorse. La scrittura su disco era lentissima e Postgres si è fermato.
- Il blocco del 27/11 è durato circa 2 ore e 10 minuti, non 25 minuti.
- Da quando il database è su Small (02/12, 9:16) letture, checkpoint ed errori sono normali, anche con traffico simile.
- Il 27/11 il blocco è partito subito dopo l'ora più carica della giornata.
- La generazione di storie chiusa alle 17:08 è stata chiusa dal gateway a 150 s con un 504, senza spiegazioni per chi la aspettava.

**Non dimostrato**:

- **Quanto swap usava la macchina il 27/11, minuto per minuto.** Le metriche della macchina (memoria, swap) non sono nei log che si leggono con `query_logs`. L'unica prova è indiretta: il grafico a 7 giorni visto il 01/12, che comprende il 27/11, e la firma identica dei due giorni (checkpoint di minuti, database fermo, nessuna riga di log).
- **Che le storie lunghe abbiano causato il blocco.** Le storie girano sulle edge functions, non sul database: ne sono state vittime. Hanno contribuito al carico di quell'ora insieme a caroselli e immagini, ma dai log non si può separare il loro peso.

### Fonti

Strumento `query_logs` di Supabase, finestre di 24 ore al massimo, lette il 02/12/2026:

- `function_edge_logs`: durata e stato di ogni generazione (27/11, 15:50-16:10 UTC).
- `edge_logs`: richieste del sito, stato e tempi (27/11, 10:00-20:00 UTC; 01/12, 16:00-18:00 UTC; 02/12, 07:00-15:00 UTC).
- `postgres_logs`: checkpoint, timeout, riavvio (27/11 e 01/12 intere; 02/12 fino alle 15 UTC).
- `get_project` per lo stato del progetto, `get_advisors` per gli avvisi, `execute_sql` in sola lettura per dimensioni delle tabelle e impostazioni.

I log del 27/11 erano ancora disponibili il 02/12.

## 5. Cosa fa il codice nuovo

### Sul server: una durata massima

Il file `supabase/functions/_shared/durata.ts` fissa i tempi:

- una generazione dura al massimo **135 s**, sotto i 150 s del gateway;
- ogni chiamata al modello dura al massimo **120 s**;
- se restano meno di 5 s, non parte un tentativo nuovo.

Allo scadere la chiamata al modello viene chiusa davvero (AbortController). La funzione risponde con una frase in italiano: «La generazione ha superato i due minuti e l'ho fermata, per non tenere occupato il server. Riprova fra un minuto; se chiedi tanti contenuti insieme, chiedine meno alla volta.»

La risposta ha lo stato 200 con il campo `error`, come faceva già `generate-stories`. Così il sito mostra la frase com'è. Con un 5xx vedrebbe solo «non-2xx».

| Funzione | Cosa cambia |
|---|---|
| `_shared/gemini.ts` | Ogni tentativo ha un tetto (120 s di serie) e rispetta la scadenza. Un tentativo che arriva al tetto non viene ripetuto. Le pause fra i tentativi non superano la scadenza. Vale per tutte le funzioni che usano questo client. |
| `generate-content` | Scadenza unica per stesura, giudice e riscrittura. Se scade durante la riscrittura, resta la prima versione. |
| `generate-reel-script` | Scadenza unica. Gli angoli hanno al massimo 40 s. |
| `duplica-video` | Scadenza unica per l'analisi del video, il link nuovo, Apify e il copione. |
| `find-trends` | La chiamata a Gemini si chiude a 120 s. |
| `analyze-competitors` | Gemini entro la scadenza; Apify a 75 s per i post e a 40 s per il profilo. |
| `generate-carousel-slides` | La rigenerazione di una slide, che il sito aspetta, ha la scadenza. Le produzioni in background hanno il tetto per chiamata. La lettura del testo dell'immagine ha al massimo 30 s. |
| `generate-carousel-images` | Le immagini AI hanno 100 s dall'arrivo della richiesta. Dopo, le slide prendono la foto di stock. Pixabay ha al massimo 10 s, l'etichettatura delle foto 30 s. |
| `generate-stories` | Nessun cambio: aveva già una scadenza vera (140 s di serie, PR #42). |

Per le altre funzioni che usano `_shared/gemini.ts` (`course-advice`, `expand-topic`, `generate-template`, `scrape-instagram`, `virali-raccolta`) cambia solo il tetto di 120 s per tentativo. Prima non c'era nessun tetto.

### Nel sito: una generazione lunga alla volta per scheda

- `src/lib/codaGenerazioni.ts` contiene la coda (con i test in `src/lib/__tests__/codaGenerazioni.test.ts`).
- `src/lib/invocaFunzione.ts` è il punto unico di chiamata per hook e servizi: fa la stessa cosa di `supabase.functions.invoke` e restituisce `{ data, error }`.

Come funziona la coda:

- Passano dalla coda le nove funzioni lunghe: `generate-stories`, `generate-content`, `generate-carousel-slides`, `generate-carousel-images`, `generate-reel-script`, `duplica-video`, `find-trends`, `analyze-competitors` e, dal 03/12/2026, `expand-topic` (le idee dei post chiesti insieme). L'etichettatura delle foto (`action: 'etichetta'`) resta fuori, perché dura pochi secondi.
- Parte una generazione alla volta. Le altre aspettano in ordine di arrivo, con l'avviso «In coda: parte appena finisce quella in corso», che dice anche cosa c'è adesso e cosa dopo. L'avviso si chiude da solo quando la generazione parte.
- Le chiamate della stessa generazione partono insieme: le varianti dei post, gli angoli e i copioni dei reel, i blocchi e le foto delle storie. Il tetto è di 6 chiamate lunghe insieme.
- Dopo l'ultima chiamata, il posto resta alla stessa generazione per 1,5 s. Così il passo successivo non perde il turno. In quella pausa l'avviso non compare.
- Una chiamata ferma da più di 200 s non tiene più il posto, quindi la coda non si blocca mai. Il server chiude comunque a 150 s.
- Il tempo massimo di una chiamata parte quando la chiamata parte davvero, non quando entra in coda. Per questo i post ora passano il loro tempo massimo (`TESTO_MAX_MS`) alla coda invece di usare `conTempoMassimo`.

Agganci fatti:

- **Storie**: `invocaConTempo` in `src/lib/storieChiamate.ts`. Tutte le chiamate lunghe delle storie sono una generazione sola.
- **Hook**: `useContentGeneration`, `useCarouselPreview`, `useCarouselSlides`, `useNb2Carousel`, `useReelScript`, `useTrends`, `useCompetitorAnalysis`. In `useContentGeneration` anche le idee dei post (`expand-topic`) passano dalla coda, nello stesso gruppo delle varianti e col loro tempo massimo di 60 s (`IDEE_MAX_MS`), che parte quando la chiamata parte davvero: prima partivano fuori dalla coda (revisione dei revisori, 03/12/2026).
- **Componenti**: `ImageEditor.tsx` (`generate-carousel-images`), `carousel/CreaSlideButton.tsx` e `carousel/ProducedCarouselsList.tsx` (`generate-carousel-slides`) chiamano con `invocaFunzione` (commit 26668c6).
- **Servizi**: `services/virali.ts` (duplica-video), `services/intelligentCopyService.ts`, `services/copy/generator.ts`.

Limiti noti:

- **Una scheda sola.** La coda vale per una scheda. Due schede aperte sono due code.
- **Lavori in background.** La produzione dei caroselli a template risponde subito e poi lavora sul server. La coda del sito conta la chiamata, non il lavoro che continua dopo.
- **Ricerca delle foto delle storie.** Ha un suo tempo massimo, che conta da quando viene chiesta. Se resta in coda dietro una generazione di un'altra pagina, può scadere e la storia resta senza foto, come quando la ricerca va oltre il tempo.

## 6. La prova di carico

Lo script `scripts/prova-di-carico.mjs` lancia N generazioni insieme contro una funzione. Mentre girano, ogni 2 secondi fa una lettura semplice del database (`GET /rest/v1/brands?select=id&id=eq.<brand>&limit=1`). Misura:

- quanto dura ogni generazione;
- quante falliscono e con quale errore;
- quanto ci mette il database a rispondere prima, durante e dopo il carico.

**Contro la produzione si esegue solo con l'ok di Attilio.** Senza `--esegui` lo script non chiama nulla. Con `--a-secco` stampa il piano: progetto, funzione, numero di generazioni, corpo delle richieste, durata stimata e cosa scrive nel database.

```bash
node scripts/prova-di-carico.mjs --a-secco --funzione generate-content --quante 6 --brand <id-brand-di-prova>
```

30 storie insieme: il corpo di serie di `generate-stories` chiede 6 storie a chiamata, quindi `--quante 5` fa 30 storie.

```bash
node scripts/prova-di-carico.mjs --a-secco --funzione generate-stories --quante 5
```

Cosa scrive nel database ogni funzione col corpo di serie (il piano a secco lo stampa):

| Funzione | Cosa scrive |
|---|---|
| `generate-content` | storico delle generazioni, contatore dei limiti, una riga in `produced_carousels` per post con le slide su storage. **Non** salva nei contenuti né in Archivio: il corpo di serie non passa `archivia`, che manda solo la pagina Post. |
| `generate-stories` | solo il contatore dei limiti. |
| `generate-reel-script` | storico delle generazioni e contatore dei limiti. |
| `generate-carousel-images` | immagini su storage, `carousel_image_logs` e contatore dei limiti. |
| `find-trends` | solo il contatore dei limiti. |

Opzioni:

| Opzione | Cosa fa |
|---|---|
| `--funzione` | `generate-content`, `generate-stories`, `generate-reel-script`, `generate-carousel-images`, `find-trends`, oppure un'altra con `--corpo file.json` |
| `--quante` | generazioni lanciate insieme, da 1 a 20 (di serie 3) |
| `--brand` | brand dell'account di prova |
| `--scaglione-ms` | pausa fra un lancio e l'altro (di serie 0: tutte insieme) |
| `--lettura-ogni-ms` | ogni quanto leggere il database (di serie 2000) |
| `--tempo-massimo-s` | tempo massimo di ogni generazione lato script (di serie 180) |
| `--a-secco` | stampa il piano e non chiama nulla |
| `--esegui` | esegue davvero |

Variabili d'ambiente, che lo script non stampa mai:

- `SUPABASE_URL` e `SUPABASE_ANON_KEY` (oppure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`);
- `PROVA_EMAIL` e `PROVA_PASSWORD` di un account di prova che possiede il brand, oppure `PROVA_TOKEN`.

Lo script chiama le funzioni direttamente, senza passare dalla coda del sito: misura quanto regge il server se più persone generano insieme.

Prova proposta, da fare con l'ok di Attilio e con il cursore delle storie a 18:

1. `--funzione generate-stories --quante 3`: come il 27/11.
2. `--funzione generate-content --quante 6`: sei post insieme.
3. `--funzione generate-carousel-images --quante 6`: sei caroselli di immagini insieme.

Esito atteso su Small:

- letture del database sotto 1 s anche durante il carico;
- nessun 5xx;
- ogni generazione finisce o risponde con la frase del tempo scaduto entro 135 s;
- nessun 504 a 150 s.

Dopo la prova vanno cancellate le righe create sul brand di prova.

### Pronta da lanciare (03/12/2026)

Prova a secco del 03/12, dopo la pubblicazione della PR #45:

| Prova | Generazioni insieme | Durata massima stimata | Cosa scrive |
|---|---|---|---|
| `generate-content` sul brand di prova | 3 post-carosello | circa 4 minuti | storico, contatore dei limiti, 3 righe in `produced_carousels` con le slide |
| `generate-stories` | 5 chiamate da 6 = 30 storie | circa 4 minuti | solo il contatore dei limiti |

Il database senza carico, misurato il 03/12 alle 9:56 (ora italiana) con `--solo-letture 30`, cioè 30 letture con la sola chiave pubblica e nessuna scrittura: mediana 146 ms, p95 541 ms, massimo 592 ms, 0 fallite. Sono tempi visti dal Mac, rete compresa.

La prova vera si lancia con un comando solo, dopo l'ok di Attilio:

```bash
PROVA_BRAND=<id del brand di prova> bash scripts/prova-di-carico-lancia.sh
```

Lo script fa questo:

1. chiede di scrivere SI prima di partire;
2. chiede email e password dell'account di prova, senza mostrarle;
3. fa la base di 10 letture;
4. lancia i 3 post-carosello, poi un minuto di pausa, poi le 30 storie;
5. salva tutto in `esiti-prova-di-carico/` (fuori da git).

Mentre gira si tiene aperto Supabase → Observability → Database: memoria, connessioni e swap del server Small.

Esito atteso: lo stesso della prova proposta qui sopra. Solo se le 30 storie finiscono tutte senza 5xx e con letture sotto 1 s si può alzare il cursore delle storie oltre 18.
