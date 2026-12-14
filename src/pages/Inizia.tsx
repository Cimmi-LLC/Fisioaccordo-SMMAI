// Landing pubblica del Social Manager AI (/inizia), da mandare ai clienti
// perché si iscrivano (11/12/2026). Prezzi e prova sono quelli decisi dal
// titolare l'11/12/2026: non aggiungere altri numeri, promesse o nomi veri.
// Le funzioni citate sono controllate sull'app di oggi (pagine e Sidebar).
import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookImage,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Globe,
  GraduationCap,
  ImageIcon,
  KeyRound,
  LayoutGrid,
  Palette,
  PenLine,
  Send,
  ShieldCheck,
  TrendingUp,
  Video,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProfessionId } from "@/lib/brand/profession";
import logo from "@/assets/logo-fisioaccordo.png";

export const TITOLO_PAGINA = "Prova gratis per 14 giorni | Fisioaccordo Social Manager AI";
export const LINK_PROVA = "/auth?registrati=1";
export const LINK_ACCEDI = "/auth";
export const TESTO_PROVA = "Prova gratis per 14 giorni, senza carta";

// Le professioni di src/lib/brand/profession.ts (il test controlla che ci
// siano tutte). Qui solo il nome, per non caricare il profilo intero.
const PROFESSIONI: ReadonlyArray<{ id: ProfessionId; nome: string }> = [
  { id: "poliambulatorio", nome: "Poliambulatori e centri medici" },
  { id: "fisioterapista", nome: "Fisioterapisti" },
  { id: "osteopata", nome: "Osteopati" },
  { id: "nutrizionista", nome: "Nutrizionisti e dietisti" },
  { id: "medico", nome: "Medici specialisti" },
  { id: "psicologo", nome: "Psicologi e psicoterapeuti" },
  { id: "dentista", nome: "Dentisti" },
  { id: "medico_estetico", nome: "Medicina estetica" },
  { id: "logopedista", nome: "Logopedisti" },
  { id: "podologo", nome: "Podologi" },
  { id: "ostetrica", nome: "Ostetriche" },
  { id: "chiropratico", nome: "Chiropratici" },
  { id: "personal_trainer", nome: "Personal trainer" },
  { id: "altro", nome: "Altre figure sanitarie" },
];

const PACCHETTI_CREDITI: ReadonlyArray<{ crediti: string; prezzo: string }> = [
  { crediti: "100 crediti", prezzo: "10 €" },
  { crediti: "500 crediti", prezzo: "45 €" },
  { crediti: "1.000 crediti", prezzo: "80 €" },
];

const PASSI: ReadonlyArray<{ icona: LucideIcon; titolo: string; testo: string }> = [
  {
    icona: Globe,
    titolo: "Incolla il sito o il profilo Instagram",
    testo:
      "L'app legge cosa fai e come parli, e prepara il profilo del tuo studio: servizi, pazienti, tono, colori. Tu lo controlli e, se serve, lo correggi.",
  },
  {
    icona: PenLine,
    titolo: "Scrivi di cosa vuoi parlare",
    testo:
      "Basta una frase, per esempio «postura alla scrivania». Escono testo, slide e didascalia. Se chiedi più post, ognuno prende una strada diversa: esercizi, segnali, miti, errori.",
  },
  {
    icona: Send,
    titolo: "Rileggi e pubblichi",
    testo:
      "Cambi la frase o l'immagine che non ti convince. Poi pubblichi su Instagram subito, oppure scegli giorno e ora.",
  },
];

const FUNZIONI: ReadonlyArray<{ icona: LucideIcon; titolo: string; testo: string }> = [
  {
    icona: LayoutGrid,
    titolo: "Post e caroselli",
    testo: "Da un argomento escono uno o più post, ognuno con il suo taglio.",
  },
  {
    icona: BookImage,
    titolo: "Storie",
    testo: "Storie pronte da pubblicare o da scaricare. Puoi trasformare in storie anche le recensioni che hai già ricevuto.",
  },
  {
    icona: Video,
    titolo: "Copioni per i reel",
    testo: "Sai cosa dire davanti al telefono, frase per frase.",
  },
  {
    icona: Flame,
    titolo: "Video virali",
    testo: "Vedi i video che fanno più visualizzazioni nel tuo settore. Ne scegli uno e ricevi il copione adattato al tuo studio.",
  },
  {
    icona: ImageIcon,
    titolo: "Immagini sull'argomento",
    testo: "Le immagini sono create su quello che dice la slide. Se carichi le foto vere del tuo studio, puoi chiedere di usare prima quelle.",
  },
  {
    icona: Palette,
    titolo: "La grafica del tuo studio",
    testo: "Colori e logo sono i tuoi. Lo stile delle slide lo scegli tu.",
  },
  {
    icona: ShieldCheck,
    titolo: "Semaforo prima di pubblicare",
    testo: "Segna le frasi da rivedere, come promesse o parole che allarmano. Ti dice perché e ti propone come riscriverle.",
  },
  {
    icona: CalendarClock,
    titolo: "Calendario e archivio",
    testo: "Vedi cosa esce e quando. Quello che crei resta salvato, pubblicato e non.",
  },
  {
    icona: TrendingUp,
    titolo: "Idee quando non sai cosa dire",
    testo: "Temi del momento per il tuo studio, analisi del profilo di un concorrente e dei tuoi video.",
  },
  {
    icona: GraduationCap,
    titolo: "Corso per andare virali",
    testo: "Un corso dentro l'app su come si fanno i contenuti che girano, con consigli per il tuo studio.",
  },
];

const DOMANDE: ReadonlyArray<{ domanda: string; risposta: string }> = [
  {
    domanda: "Si capisce che è scritto dall'intelligenza artificiale?",
    risposta:
      "Il testo parte dal profilo del tuo studio: tono, servizi, pazienti e le cose che non vuoi dire. Ogni frase la puoi cambiare o far riscrivere.",
  },
  {
    domanda: "E se scrive qualcosa di sbagliato?",
    risposta:
      "Non esce niente senza di te: si pubblica solo quando premi il pulsante. Il semaforo segnala le frasi da rivedere, ma rileggere resta compito tuo.",
  },
  {
    domanda: "Su quali social pubblica?",
    risposta:
      "Su Instagram, con un profilo professionale. Slide e storie puoi anche scaricarle e usarle dove vuoi.",
  },
  {
    domanda: "Quanto costa un post?",
    risposta: "Il testo è gratis. Le immagini generate costano crediti, e il costo lo vedi prima di generare.",
  },
  {
    domanda: "Cosa succede dopo i 14 giorni?",
    risposta:
      "Per continuare attivi l'abbonamento base: 49 € al mese, con 200 crediti al mese compresi. Se sei cliente Fisioaccordo, ti basta il codice che ti diamo noi.",
  },
  {
    domanda: "Devo saper usare programmi di grafica?",
    risposta: "No. Al primo accesso una visita guidata ti mostra dove mettere le mani.",
  },
];

const testoSecondario = "text-[color:var(--ink2)]";

const PulsanteProva = ({ className = "" }: { className?: string }) => (
  <Button
    asChild
    size="lg"
    className={`h-auto min-h-12 whitespace-normal rounded-full px-7 py-3 text-center text-[15px] font-bold leading-snug ${className}`}
  >
    <Link to={LINK_PROVA}>
      {TESTO_PROVA}
      <ArrowRight aria-hidden="true" />
    </Link>
  </Button>
);

const PulsanteAccedi = ({ className = "" }: { className?: string }) => (
  <Button
    asChild
    variant="outline"
    size="lg"
    className={`h-auto min-h-12 rounded-full px-7 py-3 text-[15px] font-bold text-foreground ${className}`}
  >
    <Link to={LINK_ACCEDI}>Accedi</Link>
  </Button>
);

// Come appare un post dentro l'app: disegnato con il CSS, niente immagini.
const Anteprima = () => (
  <div
    aria-hidden="true"
    className="mx-auto w-full max-w-sm rounded-2xl border border-border bg-card p-4 shadow-[0_18px_50px_-20px_rgba(85,70,151,0.35)] sm:p-5"
  >
    <p className={`text-[11px] font-bold ${testoSecondario}`}>Di cosa vuoi parlare?</p>
    <div className="mt-2 rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-medium text-foreground">
      postura alla scrivania
    </div>
    <div className="mt-4 grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-3">
      <div className="flex aspect-[4/5] flex-col justify-between rounded-xl bg-primary p-3 text-primary-foreground">
        <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">Il tuo studio</span>
        <span className="text-[15px] font-extrabold leading-tight">Postura alla scrivania: cosa cambiare da domani</span>
      </div>
      <div className="flex flex-col justify-between gap-3">
        <div>
          <p className={`text-[10px] font-extrabold uppercase tracking-wide ${testoSecondario}`}>Semaforo</p>
          <ul className="mt-1.5 space-y-1.5 text-[11px] font-semibold leading-tight text-foreground">
            {["Promesse e promozioni", "Linguaggio che allarma", "Già detto"].map((riga) => (
              <li key={riga} className="flex items-start gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                {riga}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="rounded-full bg-primary px-3 py-1.5 text-center text-[11px] font-bold text-primary-foreground">
            Pubblica ora
          </span>
          <span className="rounded-full border border-border px-3 py-1.5 text-center text-[11px] font-bold text-foreground">
            Programma
          </span>
        </div>
      </div>
    </div>
  </div>
);

const Inizia = () => {
  useEffect(() => {
    const prima = document.title;
    document.title = TITOLO_PAGINA;
    return () => {
      document.title = prima;
    };
  }, []);

  return (
    <div className="min-h-screen bg-card font-fisio text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 pb-2 pt-[calc(env(safe-area-inset-top,0px)+16px)]">
        <img
          src={logo}
          alt="Fisioaccordo Social Manager AI"
          width={1920}
          height={778}
          decoding="async"
          className="h-9 w-auto sm:h-11"
        />
        <Link
          to={LINK_ACCEDI}
          className="rounded-full px-4 py-2 text-sm font-bold text-foreground hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Accedi
        </Link>
      </header>

      <main>
        {/* Apertura */}
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-5 pb-14 pt-8 sm:pb-20 sm:pt-12 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">Fisioaccordo Social Manager AI</p>
            <h1 className="mt-3 text-[34px] font-black leading-[1.08] tracking-tight sm:text-5xl">
              Scrivi l'argomento.{" "}
              <span className="text-primary">Il post è pronto prima del prossimo paziente.</span>
            </h1>
            <p className={`mt-5 max-w-xl text-base leading-relaxed sm:text-lg ${testoSecondario}`}>
              Testo, slide e didascalia per Instagram, fatti con il tono, i servizi e i colori del tuo studio. Tu rileggi,
              cambi quello che vuoi e pubblichi.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <PulsanteProva className="w-full sm:w-auto" />
              <PulsanteAccedi className="w-full sm:w-auto" />
            </div>
            <p className={`mt-3 text-sm ${testoSecondario}`}>Ti registri con l'email. Nella prova hai 200 crediti compresi.</p>
            <p className="mt-6 flex max-w-xl items-start gap-2.5 rounded-xl bg-secondary/[0.07] px-4 py-3 text-sm leading-relaxed text-foreground">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
              <span>
                <strong>Sei cliente Fisioaccordo?</strong> Per te l'abbonamento base è compreso: lo attivi dall'app con il codice
                che ti diamo noi.
              </span>
            </p>
          </div>
          <Anteprima />
        </section>

        {/* Per chi è */}
        <section aria-labelledby="per-chi" className="bg-background">
          <div className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
            <h2 id="per-chi" className="text-2xl font-black tracking-tight sm:text-3xl">
              Per chi lavora con i pazienti
            </h2>
            <p className={`mt-3 max-w-2xl leading-relaxed ${testoSecondario}`}>
              Non è uno strumento generico adattato alla sanità. Esempi, parole e foto cambiano con la tua professione: il
              fisioterapista trova esempi da fisioterapista, il nutrizionista da nutrizionista.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {PROFESSIONI.map((p) => (
                <li key={p.id} className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-semibold">
                  {p.nome}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Come funziona */}
        <section aria-labelledby="come-funziona" className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
          <h2 id="come-funziona" className="text-2xl font-black tracking-tight sm:text-3xl">
            Come funziona
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-6">
            {PASSI.map(({ icona: Icona, titolo, testo }) => (
              <li key={titolo}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Icona className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-extrabold leading-snug">{titolo}</h3>
                <p className={`mt-2 leading-relaxed ${testoSecondario}`}>{testo}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Cosa c'è dentro */}
        <section aria-labelledby="dentro" className="bg-background">
          <div className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
            <h2 id="dentro" className="text-2xl font-black tracking-tight sm:text-3xl">
              Cosa trovi dentro
            </h2>
            <p className={`mt-3 max-w-2xl leading-relaxed ${testoSecondario}`}>
              Quello che serve per i social dello studio, in un posto solo.
            </p>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2">
              {FUNZIONI.map(({ icona: Icona, titolo, testo }) => (
                <li key={titolo} className="flex gap-3 border-t border-border py-5">
                  <Icona className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <h3 className="font-extrabold leading-snug">{titolo}</h3>
                    <p className={`mt-1 text-[15px] leading-relaxed ${testoSecondario}`}>{testo}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Prezzi */}
        <section aria-labelledby="prezzi" className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
          <h2 id="prezzi" className="text-2xl font-black tracking-tight sm:text-3xl">
            Quanto costa
          </h2>
          <p className={`mt-3 leading-relaxed ${testoSecondario}`}>Prima provi, poi decidi.</p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="flex flex-col rounded-2xl border-2 border-primary bg-card p-6">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary">Prova gratuita</p>
              <p className="mt-3 text-4xl font-black tracking-tight">14 giorni</p>
              <ul className="mt-5 space-y-2.5 text-[15px]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  Non serve la carta di credito
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  200 crediti compresi
                </li>
              </ul>
              <PulsanteProva className="mt-6 w-full" />
            </div>

            <div className="flex flex-col rounded-2xl border border-border bg-card p-6">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-secondary">Abbonamento base</p>
              <p className="mt-3 text-4xl font-black tracking-tight">
                49 € <span className={`text-base font-semibold tracking-normal ${testoSecondario}`}>al mese</span>
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
                  200 crediti al mese compresi
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
                  I testi sono gratis, i crediti servono per le immagini
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-background p-6">
              <h3 className="text-lg font-extrabold">Come funzionano i crediti</h3>
              <ul className={`mt-3 space-y-2 text-[15px] leading-relaxed ${testoSecondario}`}>
                <li>1 credito vale 0,10 €.</li>
                <li>I testi sono gratis. Consumano crediti solo le immagini che l'app genera.</li>
                <li>Prima di generare vedi quanti crediti spendi.</li>
              </ul>
            </div>
            <div className="rounded-2xl bg-background p-6">
              <h3 className="text-lg font-extrabold">Se i crediti finiscono</h3>
              <p className={`mt-3 text-[15px] ${testoSecondario}`}>Ne aggiungi quanti ne servono:</p>
              <dl className="mt-2">
                {PACCHETTI_CREDITI.map((p) => (
                  <div key={p.crediti} className="flex items-baseline justify-between border-b border-border py-2.5 last:border-b-0">
                    <dt className="font-semibold">{p.crediti}</dt>
                    <dd className="font-extrabold">{p.prezzo}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-secondary/[0.07] p-6">
            <KeyRound className="mt-1 h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
            <div>
              <h3 className="text-lg font-extrabold">Sei cliente Fisioaccordo?</h3>
              <p className={`mt-1 text-[15px] leading-relaxed ${testoSecondario}`}>
                Per te l'abbonamento base è compreso. Lo attivi dall'app con il codice che ti diamo noi.
              </p>
            </div>
          </div>
        </section>

        {/* Domande */}
        <section aria-labelledby="domande" className="bg-background">
          <div className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
            <h2 id="domande" className="text-2xl font-black tracking-tight sm:text-3xl">
              Qualche dubbio?
            </h2>
            <div className="mt-6 max-w-3xl divide-y divide-border rounded-2xl border border-border bg-card">
              {DOMANDE.map(({ domanda, risposta }) => (
                <details key={domanda} className="group px-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-bold [&::-webkit-details-marker]:hidden">
                    {domanda}
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-primary transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className={`pb-5 leading-relaxed ${testoSecondario}`}>{risposta}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Chiusura */}
        <section aria-labelledby="chiusura" className="bg-foreground text-white">
          <div className="mx-auto max-w-5xl px-5 py-14 text-center sm:py-20">
            <h2 id="chiusura" className="text-2xl font-black tracking-tight sm:text-4xl">
              Provalo sul tuo prossimo post.
            </h2>
            <p className="mx-auto mt-3 max-w-xl leading-relaxed text-white/80">
              14 giorni gratis, senza carta. Ti servono solo l'email e un argomento.
            </p>
            <div className="mt-7 flex justify-center">
              <PulsanteProva className="w-full sm:w-auto" />
            </div>
            <p className="mt-4 text-sm text-white/80">
              Hai già un account?{" "}
              <Link to={LINK_ACCEDI} className="font-bold text-white underline underline-offset-4">
                Accedi
              </Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-5xl flex-col gap-3 px-5 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] pt-6 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="font-bold">Fisioaccordo Social Manager AI</p>
        <nav aria-label="Documenti" className={`flex gap-5 ${testoSecondario}`}>
          <Link to="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            Termini
          </Link>
          <Link to="/cookie-policy" className="hover:text-foreground">
            Cookie
          </Link>
        </nav>
      </footer>
    </div>
  );
};

export default Inizia;
