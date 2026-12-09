import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { Crosshair, Pencil, RefreshCw } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { SFONDI_PRONTI, dipingi, disegnaSfondo, impaginaRecensioni, impaginaStoria, titoloRecensioni } from "@/lib/storieDisegno";
import { nomeAutore, testoRecensione } from "@/lib/brand/recensioni";
import { regolaAltraProfessione, richiestaRiscritta, soloIniziali, temaDaConfermare, tuttoVerde } from "@/lib/brand/semaforo";
import { assegnaFotoStorie } from "@/lib/brand/fotoStorie";
import { fuocoSalvato, preparaRiconoscitore, trovaFuoco } from "@/lib/volto";
import { messaggioErrore } from "@/lib/errors";
import { BLOCCO_TEMPO_MASSIMO_MS, FOTO_TEMPO_MASSIMO_MS, RIGA_CURSORE, STORIE_CURSORE_MASSIMO, TIPI_CON_FOTO, TIPI_STORIA, coloreLeggibile, conNumero, contaContenuti, creaCercaFoto, dividiInBlocchi, etichettaTipo, fraseSenzaFoto, fraseStorieArrivate, generaABlocchi, leggiArrayStorie, messaggioErroreStorie, nRecensioni, nStorie, nomeInGrafica, pianoFotoStorie, stimaTempo, tipiValidi, unaRecensionePerStoria } from "@/lib/storie";
import { chiDelleStorie, compitiDelLotto, eSanitario, normalizzaBlocco, promptBlocco, rifinisciLotto, rifinisciStorie, storieConTitoloUsato, testoDelKit, titoliDeiLotti } from "@/lib/storiePrompt";
import { segnapostoCampi } from "@/lib/segnapostoCampi";
import { invocaConTempo } from "@/lib/storieChiamate";
import { caricaArchivioBrand, caricaFotoDelBrand, contaFotoDelBrand, salvaFuocoFoto } from "@/lib/storieCarica";
import { avvisoGalleriaVuota, conFotoDiPartenza, fonteConVolto, vociPersoneInFoto } from "@/lib/storieGalleria";
import { SFONDO_COME_I_POST, anteprimaComeIPost, disegnaSfondoComeIPost } from "@/lib/storieComeIPost";
import { nomeLayout } from "@/lib/layoutDelBrand";
import { unisciUltimi } from "@/lib/storieUltimi";
import { caricaLogoStorie, misureLogo } from "@/lib/storieLogo";
import { esitoLettoValido, righeDelLotto, righeRecensione, storiaDaTesto, taglioRecensione, testoStoria, unisciRighe, vociFotoStoria } from "@/lib/storieSemaforo";
import { SemaforoPannello, TestataSemaforo, useControlloSemaforo } from "@/components/semaforo/Semaforo";
import CostoStimato from "@/components/settings/CostoStimato";
import PuntoFocale from "@/components/stories/PuntoFocale";
import { useStoryTemplates } from "@/hooks/useStoryTemplates";
import { useStoryBatches } from "@/hooks/useStoryBatches";
import ScheduleStoriesDialog from "@/components/schedule/ScheduleStoriesDialog";

// Tipologie (src/lib/storie.ts). Revisione v4: «Prima e Dopo» è diventata
// «Cosa succede in visita»; i quiz non hanno foto (c'è l'adesivo).
const STORY_TYPES=TIPI_STORIA;
const TYPES_WITH_PHOTO=TIPI_CON_FOTO;
const storiaConFoto=s=>s?.cardType!=="quiz_domanda"&&s?.cardType!=="quiz_risposta"&&TYPES_WITH_PHOTO.includes(s?.type);
// Testo di una storia per scegliere la foto: titolo, testo e ricerca.
const testoFotoStoria=s=>[s?.headline,s?.photoQuery,s?.text].filter(Boolean).join(" · ");
// Piano delle foto di una generazione (src/lib/storie.ts): fatto quando
// arrivano le storie, non quando se ne rigenera una.
const nuovoPianoFoto=l=>pianoFotoStorie(l||[],s=>storiaConFoto(s),"g"+Date.now().toString(36),testoFotoStoria);
const TONES=[["amichevole","Amichevole"],["professionale","Professionale"],["motivazionale","Motivazionale"],["educativo","Educativo"]];
const GFONTS=["Montserrat","Raleway","Playfair Display","Nunito","Poppins","Lato","Oswald","Merriweather","Ubuntu","DM Sans","Inter","Bebas Neue","Quicksand","Josefin Sans"];
// Unsplash not used - using Picsum Photos (no API key needed)
const BG="#F8F7FC",S="#ffffff",T="#1a1a2e",M="rgba(26,26,46,0.45)",ACC="#554697",SK="fisio_v8";
const GLASS_BD="1px solid rgba(85,70,151,0.10)",BLUR="blur(20px)";

const store={
  async set(k,v){try{localStorage.setItem(k,v);}catch{}},
  async get(k){try{return localStorage.getItem(k);}catch{return null;}}
};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const toUrl=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);});
const toB64=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(f);});

async function loadClients(){try{const raw=await store.get(SK);return raw?JSON.parse(raw):[];}catch{return[];}}
async function saveClients(list){try{await store.set(SK,JSON.stringify(list.map(c=>({...c,viBase64:null}))));}catch(e){console.warn(e);}}

function extractColors(dataUrl){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>{
      const cv=document.createElement("canvas");cv.width=120;cv.height=120;
      const ctx=cv.getContext("2d");ctx.drawImage(img,0,0,120,120);
      const data=ctx.getImageData(0,0,120,120).data;const map={};
      for(let i=0;i<data.length;i+=12){
        const r=Math.round(data[i]/30)*30,g=Math.round(data[i+1]/30)*30,b=Math.round(data[i+2]/30)*30,a=data[i+3];
        if(a<180)continue;const br=(r+g+b)/3;if(br>238||br<12)continue;
        const k=r+","+g+","+b;map[k]=(map[k]||0)+1;
      }
      const cols=Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k])=>{
        const[r,g,b]=k.split(",").map(Number);
        return"#"+[r,g,b].map(x=>x.toString(16).padStart(2,"0")).join("");
      });
      resolve(cols.length?cols:["#2d6a2d","#7bc67b"]);
    };
    img.onerror=()=>resolve(["#2d6a2d","#7bc67b"]);
    img.src=dataUrl;
  });
}

// Ogni chiamata ha una durata massima vera (src/lib/storieChiamate.ts):
// allo scadere la richiesta si chiude, non resta appesa (revisione v4).
async function chiamaStorie(msgs,opts={}){
  const body={ messages: msgs, max_tokens: opts.max||5000 };
  if(typeof opts.temperature==='number') body.temperature=opts.temperature;
  if(opts.json) body.json=true;
  if(typeof opts.pensiero==='number') body.pensiero=opts.pensiero;
  if(typeof opts.tempoServerS==='number') body.tempo_massimo_s=opts.tempoServerS;
  const data=await invocaConTempo('generate-stories',body,opts.tempoMs||150_000);
  if(data?.error){console.error("[API error]",data);throw new Error(data.error);}
  return { testo: data?.content?.map(b=>b.text||"").join("")||"", troncata: data?.troncata===true };
}
async function callAI(msgs,max=5000,opts={}){
  return (await chiamaStorie(msgs,{...opts,max})).testo;
}

async function extractColorsFromVI(viBase64, viMime, brandColors){
  // If no VI, return brand colors with role suggestions
  if(!viBase64 || viMime!=="application/pdf"){
    return {
      titleColor: brandColors?.[0]||"#1a1a1a",
      textColor: "#2a2a2a",
      authorColor: brandColors?.[0]||"#1a1a1a",
      accentColor: brandColors?.[1]||brandColors?.[0]||"#4a4a4a",
    };
  }
  try{
    const raw = await callAI([{role:"user",content:[
      {type:"document",source:{type:"base64",media_type:"application/pdf",data:viBase64}},
      {type:"text",text:"Analizza questa Visual Identity e restituisci i colori principali con i loro ruoli.\nRispondi SOLO con JSON (no backtick):\n{\"titleColor\":\"#hex per titoli\",\"textColor\":\"#hex per testo corpo\",\"authorColor\":\"#hex per nomi/autori\",\"accentColor\":\"#hex colore accent\",\"colors\":[\"#hex1\",\"#hex2\",\"#hex3\"]}\nSe non riesci a determinare i ruoli usa i colori principali del brand."}
    ]}],800);
    const m=raw.match(/\{[\s\S]*\}/);
    return JSON.parse(m?m[0]:raw.split("```json").join("").split("```").join("").trim());
  }catch(e){
    return {
      titleColor: brandColors?.[0]||"#1a1a1a",
      textColor: "#2a2a2a",
      authorColor: brandColors?.[0]||"#1a1a1a",
    };
  }
}


async function analyzeClientText(text){
  try{
    const raw=await callAI([{role:"user",content:"Analizza queste informazioni sullo studio di un professionista della salute (fisioterapista, osteopata, nutrizionista, personal trainer, psicologo, dentista o altra figura sanitaria).\n\nINFO:\n"+text+"\n\nRispondi SOLO con JSON puro (no backtick, no markdown):\n{\"name\":\"nome studio\",\"city\":\"città\",\"focus\":\"professione e specializzazione principale es. nutrizionista sportivo, fisioterapista posturale, personal trainer over 40\",\"description\":\"2-3 frasi cosa fanno\",\"services\":[\"s1\",\"s2\",\"s3\"],\"tone\":\"amichevole\",\"keywords\":[\"k1\",\"k2\"],\"brandVoice\":\"tono comunicativo\"}"}],1200);
    console.log("[analyzeClientText] raw response:", raw);
    const m=raw.match(/\{[\s\S]*\}/);
    return JSON.parse(m?m[0]:raw.trim());
  }catch(e){console.error("[analyzeClientText] error:",e);return{error:"failed"};}
}

function stripHtml(html){
  html=html.replace(/<script[\s\S]*?<\/script>/gi,"");
  html=html.replace(/<style[\s\S]*?<\/style>/gi,"");
  html=html.replace(/<nav[\s\S]*?<\/nav>/gi,"");
  html=html.replace(/<footer[\s\S]*?<\/footer>/gi,"");
  html=html.replace(/<[^>]+>/g," ");
  html=html.replace(/\s+/g," ").trim();
  return html.slice(0,6000);
}

async function fetchSiteContent(url){
  const enc=encodeURIComponent(url);
  try{
    const res=await fetch("https://corsproxy.io/?"+enc,{signal:AbortSignal.timeout(8000)});
    if(res.ok){const html=await res.text();const t=stripHtml(html);if(t.length>100)return t;}
  }catch(e){}
  try{
    const res=await fetch("https://api.allorigins.win/get?url="+enc,{signal:AbortSignal.timeout(8000)});
    if(res.ok){const data=await res.json();const t=stripHtml(data.contents||"");if(t.length>100)return t;}
  }catch(e){}
  return "";
}

// Load SheetJS for Excel parsing
function loadSheetJS(){
  return new Promise((resolve,reject)=>{
    if(window.XLSX){resolve(window.XLSX);return;}
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    s.onload=()=>resolve(window.XLSX);s.onerror=reject;
    document.head.appendChild(s);
  });
}

function loadJSZip(){
  return new Promise((resolve,reject)=>{
    if(window.JSZip){resolve(window.JSZip);return;}
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload=()=>resolve(window.JSZip);s.onerror=reject;
    document.head.appendChild(s);
  });
}

function countStars(str){
  // handle emoji stars \ue838 or unicode \u2605 or numbers like "5" or "4,5"
  if(!str)return 5;
  if(typeof str==="number")return Math.round(str);
  const s=String(str);
  // count star emoji occurrences
  const emojiCount=(s.match(/[★⭐️⭐★]/g)||[]).length;
  if(emojiCount>0)return Math.min(5,emojiCount);
  // try parsing as number
  const n=parseFloat(s.replace(",","."));
  if(!isNaN(n))return Math.min(5,Math.round(n));
  return 5;
}

function xlsxToReviews(XLSX, arrayBuffer){
  const wb=XLSX.read(arrayBuffer,{type:"array"});
  const ws=wb.Sheets[wb.SheetNames[0]];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:""});
  if(rows.length<2)return[];
  const header=rows[0].map(h=>String(h||"").trim().toLowerCase());

  console.log("[XLSX] header row:", rows[0]);
  console.log("[XLSX] sample data row 1:", rows[1]);
  console.log("[XLSX] sample data row 2:", rows[2]);

  // Detect column layout
  const nameCol=header.findIndex(h=>h.includes("nome")||h.includes("name")||h.includes("reviewer")||h.includes("autore")||h.includes("author")||h.includes("utente")||h.includes("user")||h.includes("cliente")||h.includes("paziente")||h.includes("recensore")||h.includes("commenter")||h.includes("contributor"));
  const textCol=header.findIndex(h=>h.includes("testo")||h.includes("recensione")||h.includes("review")||h.includes("contenuto")||h.includes("content")||h.includes("comment")||h.includes("commento")||h.includes("feedback")||h.includes("opinione")||h.includes("snippet")||h.includes("text")||h.includes("description"));
  const starsCol=header.findIndex(h=>h.includes("valutazione")||h.includes("rating")||h.includes("stelle")||h.includes("star")||h.includes("voto")||h.includes("punteggio"));

  console.log("[XLSX] nameCol:",nameCol,"textCol:",textCol,"starsCol:",starsCol);

  const reviews=[];
  let i=1;
  while(i<rows.length){
    const row=rows[i];
    const cells_s=row.map(c=>String(c||"").trim());

    if(nameCol>=0&&textCol>=0){
      // Layout A: colonne rilevate
      const name=cells_s[nameCol]||"";
      const text=cells_s[textCol]||"";
      const stars=starsCol>=0?countStars(row[starsCol]):5;
      if(i<=3)console.log("[XLSX] LayoutA row",i,"name:",name,"text:",text.slice(0,40));
      if(text.length>10)reviews.push({name:name||"Anonimo",text:cleanReviewText(text),stars,platform:"Google Maps"});
      i++;
    } else if(nameCol>=0){
      // Layout A2: nome trovato, testo = cella più lunga
      const name=cells_s[nameCol]||"";
      const textCell=cells_s.filter((_,ci)=>ci!==nameCol&&(starsCol<0||ci!==starsCol)).reduce((a,b)=>a.length>=b.length?a:b,"");
      const stars=starsCol>=0?countStars(row[starsCol]):5;
      if(i<=3)console.log("[XLSX] LayoutA2 row",i,"name:",name,"text:",textCell.slice(0,40));
      if(textCell.length>10)reviews.push({name:name||"Anonimo",text:cleanReviewText(textCell),stars,platform:"Google Maps"});
      i++;
    } else {
      // Layout B: nessun header riconosciuto - analizza tutte le celle
      const nonempty=cells_s.filter(c=>c.length>0);
      if(!nonempty.length){i++;continue;}
      // Testo = cella con più parole/caratteri
      const longest=nonempty.reduce((a,b)=>a.length>=b.length?a:b);
      if(longest.length<=10){i++;continue;}
      const others=nonempty.filter(c=>c!==longest);
      const starsC=others.find(c=>{const n=parseFloat(c.replace(",","."));return !isNaN(n)&&n>=1&&n<=5;});
      const stars=starsC?countStars(starsC):5;
      // Nome = cella più corta non numerica
      const nameCands=others.filter(c=>c!==starsC&&c.length>=2&&c.length<80&&!/^\d/.test(c));
      const nameC=nameCands.length?nameCands.reduce((a,b)=>a.length<=b.length?a:b):"";
      if(i<=3)console.log("[XLSX] LayoutB row",i,"cells:",cells_s,"→ name:",nameC,"text:",longest.slice(0,40));
      if(!nameC&&i+1<rows.length){
        // Prova layout righe alternate: nome riga successiva
        const nxt=rows[i+1].map(c=>String(c||"").trim()).filter(c=>c.length>=2&&c.length<80&&!/^\d/.test(c));
        const nxtLong=nxt.length?nxt.reduce((a,b)=>a.length>=b.length?a:b):"";
        if(nxtLong.length>0&&nxtLong.length<longest.length/2){
          reviews.push({name:nxtLong,text:cleanReviewText(longest),stars,platform:"Google Maps"});
          i+=2;continue;
        }
      }
      reviews.push({name:nameC||"Anonimo",text:cleanReviewText(longest),stars,platform:"Google Maps"});
      i++;
    }
  }
  return reviews.filter(r=>r.text&&r.text.length>10);
}

async function parseFileReviews(file){
  const ext=file.name.split(".").pop().toLowerCase();
  
  // PDF -> base64 -> AI
  if(ext==="pdf"){
    const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=e=>res(e.target.result.split(",")[1]);r.onerror=rej;r.readAsDataURL(file);});
    // 24000 token output ≈ 150-200 recensioni. Temperature 0.1 forza estrazione deterministica
    // senza creatività (essenziale per non saltare/inventare recensioni).
    const raw=await callAI([{role:"user",content:[
      {type:"document",source:{type:"base64",media_type:"application/pdf",data:b64}},
      {type:"text",text:"Estrai TUTTE le recensioni presenti in questo PDF, nessuna esclusa. Non fermarti dopo le prime — devi leggerlo fino all'ultima pagina ed estrarre TUTTI i blocchi di recensione che trovi. Conta mentalmente quante ne hai estratte e verifica di averle prese tutte.\n\nRispondi SOLO con un array JSON grezzo, senza backtick, senza markdown, senza testo prima o dopo. Formato:\n[{\"name\":\"Nome Cognome\",\"text\":\"testo completo della recensione\",\"stars\":5,\"platform\":\"MioDottore\",\"esito\":false}]\n\nSe manca il nome usa \"Anonimo\". Se manca il numero di stelle usa 5. Includi OGNI singola recensione del file."+ISTRUZIONE_ESITO}
    ]}],24000,{temperature:0.1});
    // Rimuovi backtick markdown
    const cleaned=raw.replace(/```json\s*/gi,"").replace(/```\s*/g,"").trim();
    const s=cleaned.indexOf("[");
    if(s===-1)throw new Error("Nessun JSON nel PDF");
    const e=cleaned.lastIndexOf("]");
    let jsonStr;
    if(e>s){
      // JSON completo: usa slice preciso
      jsonStr=cleaned.slice(s,e+1);
    } else {
      // JSON troncato: rimuovi ultimo elemento incompleto e chiudi l'array
      jsonStr=cleaned.slice(s).replace(/,\s*\{[^}]*$/,"").replace(/,\s*$/,"")+"]";
    }
    return JSON.parse(jsonStr);
  }
  
  // XLSX/XLS -> SheetJS -> direct parse (no AI needed!)
  if(ext==="xlsx"||ext==="xls"){
    const XLSX=await loadSheetJS();
    const buf=await file.arrayBuffer();
    const reviews=xlsxToReviews(XLSX,buf);
    if(reviews.length>0)return reviews;
    // fallback: convert to CSV text and send to AI
    const wb=XLSX.read(buf,{type:"array"});
    const ws=wb.Sheets[wb.SheetNames[0]];
    const csv=XLSX.utils.sheet_to_csv(ws).slice(0,32000);
    const raw=await callAI([{role:"user",content:"Estrai TUTTE le recensioni da questo CSV di Google Maps. Non fermarti dopo le prime — leggi tutte le righe. SOLO array JSON senza backtick:\n[{\"name\":\"..\",\"text\":\"testo completo\",\"stars\":5,\"platform\":\"Google Maps\",\"esito\":false}]"+ISTRUZIONE_ESITO+"\n\nCSV:\n"+csv}],24000,{temperature:0.1});
    const s=raw.indexOf("["),e=raw.lastIndexOf("]");
    if(s===-1||e===-1)throw new Error("No JSON");
    return JSON.parse(raw.slice(s,e+1));
  }
  
  // TXT/CSV -> text -> AI
  const text=await new Promise((res,rej)=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=rej;r.readAsText(file,"UTF-8");});
  const raw=await callAI([{role:"user",content:"Estrai TUTTE le recensioni da questo testo, nessuna esclusa. Leggi fino all'ultima riga. SOLO array JSON senza backtick:\n[{\"name\":\"..\",\"text\":\"testo completo\",\"stars\":5,\"platform\":\"..\",\"esito\":false}]"+ISTRUZIONE_ESITO+"\n\nTESTO:\n"+text.slice(0,40000)}],24000,{temperature:0.1});
  const s=raw.indexOf("["),e=raw.lastIndexOf("]");
  if(s===-1||e===-1)throw new Error("No JSON");
  return JSON.parse(raw.slice(s,e+1));
}

// Recensioni da Google Maps / MioDottore (anche quelle già salvate prima del
// 18/11): nome vero o vuoto (mai «2 recensioni»), testo senza <br> né entità.
// Rev8: «esito_letto» è il testo che il modello ha letto quando ha detto che
// la recensione racconta un risultato (campo «esito»); resta quello anche
// dopo una correzione, così il giudizio vecchio non vale sul testo nuovo.
const pulisciRecensioni=list=>(list||[]).map(r=>{const text=testoRecensione(r?.text);return {...r,name:nomeAutore(r?.name)||"",text,esito_letto:r?.esito_letto??(r?.esito===true?text:null)};});
// Rev8 (note revisione v6): il risultato del paziente detto con altre parole
// («ho raggiunto l'obiettivo seguendo tutti i suoi consigli») passava. Conta il
// senso: chi estrae le recensioni dice anche se raccontano un risultato.
const ISTRUZIONE_ESITO="\n\nPer ogni recensione aggiungi \"esito\": true se racconta un risultato di salute del paziente, in qualunque modo sia scritto (obiettivo raggiunto, dolore passato o diminuito, tornato a correre, finalmente dorme, chili persi, problema risolto), false se parla solo di come si è trovato (accoglienza, spiegazioni, puntualità, professionalità). Un complimento come «garanzia di professionalità» è false.";
const nomeMostrato=r=>nomeAutore(r?.name)||"Paziente";

function cleanReviewText(t){
  if(!t)return t;
  return t
    .replace(/\s*(Show more|Show less|Mostra di più|Mostra meno|Leggi di più|Leggi meno|Read more|Read less|\.\.\.Show more|\.\.\.Show less)\s*/gi," ")
    .replace(/\s+/g," ").trim();
}

async function parseManualText(text){
  const prompt="Estrai TUTTE le recensioni da questo testo e strutturale in array JSON.\nOgni recensione deve avere: name (stringa), text (testo completo recensione), stars (numero 1-5), platform (stringa), esito (vero o falso).\nSe le stelle non sono indicate usa 5."+ISTRUZIONE_ESITO+"\nRispondi SOLO con l\'array JSON, senza backtick, senza testo prima o dopo.\n\nTESTO:\n"+text;
  const raw=await callAI([{role:"user",content:prompt}],4000);
  // robust parsing: find first [ and last ]
  const start=raw.indexOf("[");
  const end=raw.lastIndexOf("]");
  if(start===-1||end===-1)throw new Error("No JSON array found");
  const arr=JSON.parse(raw.slice(start,end+1));
  return arr.map(r=>({...r,text:cleanReviewText(r.text)}));
}

// Mappa keyword fisio -> seed Picsum coerente con il tema
const PHOTO_SEEDS={
  "posture":10,"back pain":20,"spine":30,"physiotherapy":40,"osteopathy":50,
  "exercise":60,"rehabilitation":70,"massage":80,"sport":90,"running":100,
  "yoga":110,"stretching":120,"neck":130,"shoulder":140,"knee":150,
  "pain":160,"wellness":170,"health":180,"body":190,"muscle":200,
  "breathing":210,"relaxation":220,"meditation":230,"movement":240,"balance":250,
};

function photoSeedFromQuery(q){
  if(!q)return Math.floor(Math.random()*500)+1;
  const lower=q.toLowerCase();
  for(const [k,v] of Object.entries(PHOTO_SEEDS)){
    if(lower.includes(k))return v;
  }
  // Hash the query string to a consistent number
  let h=0;for(let i=0;i<lower.length;i++)h=(h*31+lower.charCodeAt(i))&0xffff;
  return (h%900)+100;
}

// NO topic anchor anymore. The LLM's photoQuery is already topical
// (back pain, posture, etc.). Adding "medical" / "european" / "professional"
// was over-constraining the search and returning zero results from Freepik.
// We rely on server-side hard-reject for the few wildlife/landscape outliers.

// Una chiamata per foto: chi la chiede mentre è in corso riceve la stessa
// risposta, al massimo 3 insieme, tempo massimo e pausa dopo un errore
// (src/lib/storie.ts). Fino al 09/11/2026 ogni aggiornamento della pagina
// rilanciava la ricerca di tutte le storie: 100 chiamate per 10 foto.
const cercaFotoStoria=creaCercaFoto({
  // `segnale` si chiude allo scadere del tempo massimo: la richiesta si chiude davvero.
  chiama: async (q, brandId, piano, segnale)=>{
    try{
      const data=await invocaConTempo('generate-carousel-images',{
        slides:[{tipo:'content',keywords_stock:[q],numero:1}],
        singleIndex:0,
        // Le foto generate per le storie finiscono nello storico e nei crediti.
        origine:'storie',
        brandId:brandId||undefined,
        // Le query di tutte le storie con foto e il posto di questa: il
        // server spartisce le foto del brand sull'intera generazione.
        pianoFoto:piano?.query?.length?piano.query:undefined,
        pianoIndice:piano?.query?.length?piano.indice:undefined,
      },FOTO_TEMPO_MASSIMO_MS,segnale);
      const img=data?.images?.[0];
      if(!img?.url)console.warn('[fetchPhoto] no URL for "'+q+'" — error:',img?.error||null,'queryUsed:',img?.queryUsed||null);
      return {url:img?.url||null,errore:img?.error||null};
    }catch(error){
      console.error('[fetchPhoto] edge function error for "'+q+'":',error);
      return {url:null,errore:error?.message||'errore'};
    }
  },
});

// Foto di una storia. Le foto del brand le sceglie la pagina guardando il
// testo di ogni storia (src/lib/brand/fotoStorie.ts, revisione v4: «Proteggi
// la tua spalla!» con la foto della gamba): `info.brand` è la foto scelta.
// Senza foto del brand adatta si chiede al server una foto stock o generata.
async function cercaFotoPer(story, info, forza=false){
  if(info?.brand)return {url:info.brand,motivo:null};
  return cercaFotoStoria.cerca(story?.photoQuery,info?.brandId||null,{forza,piano:info?.piano||null});
}

// Punto focale della foto (src/lib/volto.ts): punto scelto a mano, poi
// quello salvato sulla foto del brand, poi il volto trovato dal riconoscitore
// (MediaPipe, caricato solo quando serve), poi FaceDetector del browser se
// c'è; null = fuoco di serie (src/lib/storieDisegno.ts). Al massimo 1,5 s,
// mai errori.
async function fuocoDellaFoto(img,tags){
  return (await fuocoEVoltoDellaFoto(img,tags)).fuoco;
}
// Punto focale e, insieme, se il riconoscitore ha trovato un volto: una
// persona in una foto che non è dello studio va segnata (revisione v6).
async function fuocoEVoltoDellaFoto(img,tags){
  if(!img)return {fuoco:null,conVolto:false};
  const {fuoco,fonte}=await trovaFuoco(img,{tags});
  return {fuoco,conVolto:fonteConVolto(fonte)};
}

async function loadImg(src){
  return new Promise(res=>{
    const img=new Image();
    img.crossOrigin="anonymous";
    img.onload=()=>res(img);
    img.onerror=()=>res(null);
    img.src=src;
  });
}
// Carica Google Font e aspetta che sia disponibile nel canvas
const _fontCache={};
async function ensureFont(family){
  if(_fontCache[family])return;
  try{
    // Inject link se non già presente
    const id="gf-"+family.replace(/\s/g,"-");
    if(!document.getElementById(id)){
      const link=document.createElement("link");
      link.id=id; link.rel="stylesheet";
      link.href="https://fonts.googleapis.com/css2?family="+encodeURIComponent(family)+":wght@400;700;900&display=swap";
      document.head.appendChild(link);
    }
    // Aspetta che document.fonts lo conosca (max 3s)
    await Promise.race([
      document.fonts.load("900 40px '"+family+"'").then(()=>document.fonts.load("400 40px '"+family+"'")),
      new Promise(r=>setTimeout(r,3000))
    ]);
    _fontCache[family]=true;
  }catch(e){
    // fallback: attendi 500ms
    await new Promise(r=>setTimeout(r,500));
    _fontCache[family]=true;
  }
}

// Sfondi pronti, impaginazione e disegno di storie e recensioni stanno in
// src/lib/storieDisegno.ts (provati nei test): il blocco si misura prima e
// si mette al centro della zona libera, ogni riga centrata.
export const DEFAULT_BGS=SFONDI_PRONTI;
// Sfondo «Come i post» (revisione v6): la storia nella stessa famiglia del
// layout dei caroselli, coi colori del Kit (src/lib/storieComeIPost.ts). Vale
// solo senza template caricato; senza stile del brand si torna a «Morbido».
function stileComeIPost(client){
  return !client.templateDataUrl&&client.defaultBg===SFONDO_COME_I_POST&&client.stilePost?client.stilePost:null;
}

// opz.adesivoQuiz: "guida" nell'anteprima, "vuoto" nei file da scaricare o programmare.
async function renderJpeg(story, client, photoImg, opz={}){
  const W=1080, H=1920;
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H;
  const ctx=cv.getContext("2d");
  const fn="'"+(client.brandFont||"Montserrat")+"', sans-serif";
  const colors=client.brandColors?.length>=2?client.brandColors:["#2d6a2d","#7bc67b"];
  const stile=stileComeIPost(client);
  // Le storie hanno il fondo chiaro: un colore del brand che lì non si legge
  // diventa inchiostro. Con «Come i post» i colori vengono dal layout.
  const primary=stile?stile.testo:coloreLeggibile(colors[0]), secondary=stile?stile.titolo:coloreLeggibile(colors[1]||colors[0]);

  // Background: «Come i post», template caricato, altrimenti sfondo di
  // default coi colori del brand (mai il logo a tutta pagina).
  if(stile){
    if(stile.fontTitolo)await ensureFont(stile.fontTitolo.famiglia);
    disegnaSfondoComeIPost(ctx,W,H,stile);
  } else if(client.templateDataUrl){
    const bg=await loadImg(client.templateDataUrl);
    if(bg) ctx.drawImage(bg,0,0,W,H);
    else disegnaSfondo(ctx,W,H,colors,client.defaultBg);
  } else {
    disegnaSfondo(ctx,W,H,colors,client.defaultBg);
  }

  // Revisione v7: il logo del Kit in alto (senza template: il template ha il suo).
  const logo=client.templateDataUrl?null:await caricaLogoStorie(client.logoUrl);
  const misura=(t,f)=>{ctx.font=f;return ctx.measureText(t).width;};
  const { elementi }=impaginaStoria({...story,typeLabel:etichettaTipo(story)},{W,H,conTemplate:!!client.templateDataUrl,font:fn,primary,secondary,conFoto:!!photoImg,misura,adesivoQuiz:opz.adesivoQuiz||"guida",accento:stile?.accento,fontTitolo:stile?.fontTitolo||null,logo:misureLogo(logo)});
  dipingi(ctx,elementi,photoImg,{fuoco:opz.fuoco||null,logo});
  return cv.toDataURL("image/jpeg",0.93);
}

// soloIn (di serie): in grafica solo le iniziali del paziente (revisione v4).
async function renderReviewJpeg(reviews_input, client, colorOverrides={}, soloIn=true){
  const reviewList = Array.isArray(reviews_input) ? reviews_input : [reviews_input];
  const W=1080, H=1920;
  const cv=document.createElement("canvas"); cv.width=W; cv.height=H;
  const ctx=cv.getContext("2d");
  const fn = "'"+(client.brandFont||"Montserrat")+"', sans-serif";
  const colors = client.brandColors?.length>=2 ? client.brandColors : ["#2d6a2d","#7bc67b"];
  const p1=colors[0], p2=colors[1]||colors[0];
  const bgLight = client.bgIsLight!==false;

  // Colori - usa override se fornito, altrimenti scegli il colore più scuro per testi su sfondo chiaro
  const lum=hex=>{const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;return 0.2126*r+0.7152*g+0.0722*b;};
  const darkCol = colors.reduce((a,b)=>lum(a)<=lum(b)?a:b, p1);
  const lightCol = colors.reduce((a,b)=>lum(a)>=lum(b)?a:b, p2);

  // 1. Draw background: «Come i post», template caricato o sfondo di
  // default del brand. Titolo e card restano su fondo bianco: si leggono su tutti.
  const stile=stileComeIPost(client);
  if(stile){
    disegnaSfondoComeIPost(ctx,W,H,stile);
  } else if(client.templateDataUrl){
    const bg = await loadImg(client.templateDataUrl);
    if(bg) ctx.drawImage(bg,0,0,W,H);
    else disegnaSfondo(ctx,W,H,colors,client.defaultBg);
  } else {
    disegnaSfondo(ctx,W,H,colors,client.defaultBg);
  }

  const logo=client.templateDataUrl?null:await caricaLogoStorie(client.logoUrl);
  const misura=(t,f)=>{ctx.font=f;return ctx.measureText(t).width;};
  const { elementi }=impaginaRecensioni(pulisciRecensioni(reviewList).map(r=>({...r,name:nomeInGrafica(r.name,soloIn,soloIniziali)})),{
    W,H,conTemplate:!!client.templateDataUrl,font:fn,misura,logo:misureLogo(logo),
    titolo:titoloRecensioni(client.kit?.persona_scrittura),
    colori:{
      titolo: colorOverrides.titleColor || (bgLight ? darkCol : lightCol),
      autore: colorOverrides.authorColor || (bgLight ? darkCol : lightCol),
      testo: colorOverrides.textColor || (bgLight ? "#2a2a2a" : "#e8e8e8"),
      p1, p2,
      card: bgLight ? "rgba(255,255,255,0.97)" : "rgba(14,24,14,0.95)",
      stellaVuota: bgLight?"#ddd":"#444",
      pillolaTitolo: bgLight ? "rgba(255,255,255,0.88)" : "rgba(0,0,0,0.65)",
    },
  });
  dipingi(ctx,elementi,null,{logo});
  return cv.toDataURL("image/jpeg",0.93);
}


// Storie a blocchi da 6, tutti insieme (revisione v4: oltre 12 non usciva
// niente). I blocchi riusciti restano, quello fallito si ritenta da solo.
// Ogni blocco vede le tipologie e i temi degli altri blocchi (revisione v5),
// gli ultimi contenuti del brand (v4, riga 4: carosello «meno stretching» e
// storie sullo stretching) e, se serve, la richiesta riscritta e la regola per
// il tema di un'altra professione. Dopo arrivano le correzioni che si fanno da
// sole (rifinisciStorie, src/lib/storiePrompt.ts), ognuna detta sotto la
// storia. Il semaforo lo calcola la pagina, sul testo di adesso.
// Torna le storie e quanti contenuti mancano.
async function generateStories(client,qty,activeTypes,tema,avanzamento,extra={}){
  const tipi=tipiValidi(activeTypes);
  const ammessi=tipi.length?tipi:["curiosita"];
  const compiti=compitiDelLotto(qty,ammessi,client,tema);
  const misure=dividiInBlocchi(qty);
  const inizi=misure.map((_,k)=>misure.slice(0,k).reduce((a,b)=>a+b,0));
  const vi=client.viBase64&&client.viMime==="application/pdf"?{type:"document",source:{type:"base64",media_type:"application/pdf",data:client.viBase64}}:null;
  const esito=await generaABlocchi(qty,async(n,k,tot)=>{
    const miei=compiti.slice(inizi[k],inizi[k]+n);
    const prompt=promptBlocco({cliente:client,compiti:miei,tema,blocco:k,totaleBlocchi:tot,oggi:new Date(),lotto:{compiti,inizio:inizi[k]},ultimi:extra.ultimi||[],richiestaRiscritta:extra.richiesta||null,regolaTema:extra.regolaTema||"",titoliUsati:extra.titoliUsati||[]});
    const content=vi?[vi,{type:"text",text:prompt}]:[{type:"text",text:prompt}];
    // Risposta in JSON puro, un tetto al «ragionamento» del modello, e il
    // server si ferma prima che scada il tempo di chi aspetta qui.
    const r=await chiamaStorie([{role:"user",content}],{max:8192,json:true,pensiero:1024,tempoMs:BLOCCO_TEMPO_MASSIMO_MS,tempoServerS:100});
    return normalizzaBlocco(leggiArrayStorie(r.testo),ammessi);
  },{avanzamento});
  // Revisione 16 (note v9): le storie col titolo di un lotto precedente si
  // riscrivono una volta, con i titoli già usati e quelli di questo lotto da
  // evitare. Se la riscrittura non riesce restano com'erano: lo dice il
  // semaforo (riga «Già detto»).
  const usati=extra.titoliUsati||[];
  const daRifare=storieConTitoloUsato(esito.storie,usati).slice(0,6);
  if(daRifare.length){
    try{
      const mieiCompiti=daRifare.map(i=>({tipo:esito.storie[i].type||"curiosita"}));
      const tutti=[...esito.storie.map(s=>s.headline).filter(Boolean),...usati];
      const prompt=promptBlocco({cliente:client,compiti:mieiCompiti,tema,oggi:new Date(),lotto:{compiti,inizio:0},ultimi:extra.ultimi||[],richiestaRiscritta:extra.richiesta||null,regolaTema:extra.regolaTema||"",titoliUsati:tutti,extra:"I titoli dell'elenco sono già usciti: scrivi storie su un altro lato del tema, con titoli diversi da tutti quelli."});
      const r=await chiamaStorie([{role:"user",content:prompt}],{max:4096,json:true,pensiero:512,tempoMs:60_000,tempoServerS:50});
      const nuove=normalizzaBlocco(leggiArrayStorie(r.testo),ammessi).filter(s=>s.cardType==="normal");
      const ancoraUsate=storieConTitoloUsato(nuove,tutti);
      daRifare.forEach((i,k)=>{
        const n=nuove.find((s,j)=>s&&!ancoraUsate.includes(j)&&s.type===esito.storie[i].type);
        if(n){esito.storie[i]=n;nuove[nuove.indexOf(n)]=null;}
      });
    }catch(e){console.warn("[storie] riscrittura dei titoli già usati non riuscita:",e);}
  }
  // Stesso titolo in due blocchi (prova dal vivo del 01/12/2026): lo segna il
  // semaforo della pagina (riga «Già detto»).
  const storie=rifinisciStorie(rifinisciLotto(esito.storie),client,{tipi:ammessi,tema});
  return { storie, mancanti:Math.max(0,qty-contaContenuti(storie)), errori:esito.errori };
}

// Etichetta: con htmlFor è un <label> collegato al campo (accessibilità, revisione v4).
const LBL_STYLE={display:"block",fontSize:10,color:'var(--ink2)',fontFamily:'Montserrat,sans-serif',textTransform:"uppercase",letterSpacing:"0.8px",marginBottom:6,fontWeight:800};
const Lbl=({c,htmlFor})=>htmlFor?<label htmlFor={htmlFor} style={LBL_STYLE}>{c}</label>:<div style={LBL_STYLE}>{c}</div>;
const Inp=({sx,...p})=><input style={{width:"100%",background:"var(--bg)",border:"1px solid var(--line)",borderRadius:9,padding:"8px 12px",color:"var(--ink)",fontSize:12,fontWeight:500,outline:"none",boxSizing:"border-box",fontFamily:"Montserrat,sans-serif",transition:"border-color .15s",...sx}} onFocus={e=>{e.currentTarget.style.borderColor='var(--rosa)';}} onBlur={e=>{e.currentTarget.style.borderColor='var(--line)';}} {...p}/>;
const Sel=({children,sx,...p})=><select style={{width:"100%",background:"var(--bg)",border:"1px solid var(--line)",borderRadius:9,padding:"8px 12px",color:"var(--ink)",fontSize:12,fontWeight:500,outline:"none",boxSizing:"border-box",fontFamily:"Montserrat,sans-serif",transition:"border-color .15s",...sx}} {...p}>{children}</select>;
const PBtn=({children,sx,...p})=><button style={{background:p.disabled?"rgba(85,70,151,0.08)":"var(--rosa)",border:"none",borderRadius:10,padding:"11px 22px",color:p.disabled?"rgba(85,70,151,0.30)":"#ffffff",fontSize:12,fontWeight:800,cursor:p.disabled?"not-allowed":"pointer",fontFamily:"Montserrat,sans-serif",textTransform:"uppercase",letterSpacing:"0.5px",transition:"background .2s",...sx}} {...p}>{children}</button>;
const SBtn=({children,sx,...p})=><button style={{background:"transparent",border:"1px solid var(--line)",borderRadius:10,padding:"10px 16px",color:"var(--ink3)",fontSize:12,fontWeight:600,cursor:"pointer",fontFamily:"Montserrat,sans-serif",transition:"background .2s,border-color .2s",...sx}} {...p}>{children}</button>;
// Stato visivo esplicito (revisione 03/11: «clicchi per togliere o per
// mettere?»): la chip attiva ha la spunta, quella spenta è vuota.
const Chip=({sel,children,onClick})=><button onClick={onClick} title={sel?"Attiva: clicca per togliere":"Spenta: clicca per attivare"} style={{padding:"6px 14px",borderRadius:20,fontSize:11,fontWeight:sel?700:500,cursor:"pointer",border:sel?"1.5px solid var(--viola)":"1px dashed var(--line)",background:sel?"var(--viola-dim)":"var(--bg)",color:sel?"var(--viola)":"var(--ink3)",opacity:sel?1:0.75,fontFamily:"Montserrat,sans-serif",transition:"all .15s"}}>{sel?"✓ ":""}{children}</button>;

function UpZone({label,accept,value,preview,onChange,hint}){
  const ref=useRef();
  return <div>
    <Lbl c={label}/>
    <div role="button" tabIndex={0} aria-label={label+": "+(value?"caricato, clicca per cambiarlo":"clicca per caricare")} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();ref.current.click();}}} onClick={()=>ref.current.click()} style={{border:`2px dashed ${value?"var(--viola)":"var(--line)"}`,borderRadius:12,padding:16,background:value?"var(--viola-dim)":"var(--bg)",cursor:"pointer",textAlign:"center",minHeight:80,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:6,transition:"border-color .2s,background .2s"}}>
      {preview&&value?<img src={value} alt="" style={{maxHeight:80,borderRadius:8,objectFit:"contain"}}/>:<><span style={{fontSize:22,opacity:0.4}}>{value?"✓":"↑"}</span><span style={{fontSize:11,color:value?"var(--viola)":"var(--ink3)",fontWeight:value?600:400,fontFamily:"Montserrat,sans-serif"}}>{value?"Caricato":(hint||"Clicca")}</span></>}
    </div>
    <input ref={ref} type="file" accept={accept} aria-label={label} style={{display:"none"}} onChange={onChange}/>
  </div>;
}

function ZoomModal({jpg,onClose}){
  if(!jpg)return null;
  return <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
    <div onClick={e=>e.stopPropagation()} style={{position:"relative",maxHeight:"90vh",maxWidth:430}}>
      <img src={jpg} alt="" style={{width:"100%",borderRadius:16,display:"block",maxHeight:"88vh",objectFit:"contain"}}/>
      <button onClick={onClose} aria-label="Chiudi l'anteprima" style={{position:"absolute",top:-14,right:-14,width:32,height:32,borderRadius:"50%",background:"var(--surface)",border:"1px solid var(--line)",color:"var(--ink)",fontSize:18,cursor:"pointer",lineHeight:1,fontFamily:"Montserrat,sans-serif",boxShadow:"0 2px 8px rgba(0,0,0,0.15)"}}>×</button>
    </div>
  </div>;
}

function ReviewEditModal({review,onSave,onClose}){
  const [r,setR]=useState({...review});
  const set=(k,v)=>setR(p=>({...p,[k]:v}));
  return <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
    <div onClick={e=>e.stopPropagation()} style={{background:"var(--surface)",borderRadius:20,padding:28,width:"100%",maxWidth:500,border:"1px solid var(--line)",boxShadow:"0 8px 30px rgba(0,0,0,0.12)",display:"flex",flexDirection:"column",gap:16,animation:"fadeSlideUp .3s ease"}}>
      <div style={{fontWeight:800,fontSize:16,color:"var(--ink)",letterSpacing:"-0.3px",fontFamily:"Montserrat,sans-serif"}}>Modifica Recensione</div>
      <div><Lbl c="Nome" htmlFor="rec-mod-nome"/><Inp id="rec-mod-nome" value={r.name||""} onChange={e=>set("name",e.target.value)}/></div>
      <div><Lbl c="Testo" htmlFor="rec-mod-testo"/><textarea id="rec-mod-testo" value={r.text||""} onChange={e=>set("text",e.target.value)} style={{width:"100%",background:"var(--bg)",border:"1px solid var(--line)",borderRadius:9,padding:"8px 12px",color:"var(--ink)",fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"Montserrat,sans-serif",resize:"vertical",minHeight:120}}/></div>
      <div className="storie-due" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
        <div><Lbl c="Stelle (1-5)" htmlFor="rec-mod-stelle"/><Inp id="rec-mod-stelle" type="number" min={1} max={5} value={r.stars||5} onChange={e=>set("stars",+e.target.value)}/></div>
        <div><Lbl c="Piattaforma" htmlFor="rec-mod-piattaforma"/><Inp id="rec-mod-piattaforma" value={r.platform||""} onChange={e=>set("platform",e.target.value)} placeholder="Google Maps"/></div>
      </div>
      <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
        <SBtn onClick={onClose}>Annulla</SBtn>
        <PBtn onClick={()=>onSave(r)}>Salva</PBtn>
      </div>
    </div>
  </div>;
}

// Modifica a mano di una storia: il semaforo si ricalcola sul testo nuovo.
function StoryEditModal({story,onSave,onClose}){
  const [h,setH]=useState(story?.headline||"");
  const [t,setT]=useState(story?.text||"");
  return <div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.5)",zIndex:998,display:"flex",alignItems:"center",justifyContent:"center",padding:20}}>
    <div role="dialog" aria-modal="true" aria-labelledby="storia-mod-titolo" onClick={e=>e.stopPropagation()} style={{background:"var(--surface)",borderRadius:20,padding:28,width:"100%",maxWidth:500,border:"1px solid var(--line)",boxShadow:"0 8px 30px rgba(0,0,0,0.12)",display:"flex",flexDirection:"column",gap:16,animation:"fadeSlideUp .3s ease"}}>
      <div id="storia-mod-titolo" style={{fontWeight:800,fontSize:16,color:"var(--ink)",letterSpacing:"-0.3px",fontFamily:"Montserrat,sans-serif"}}>Modifica la storia</div>
      <div><Lbl c="Titolo" htmlFor="storia-mod-h"/><Inp id="storia-mod-h" value={h} maxLength={120} onChange={e=>setH(e.target.value)}/></div>
      <div><Lbl c="Testo" htmlFor="storia-mod-t"/><textarea id="storia-mod-t" value={t} onChange={e=>setT(e.target.value)} style={{width:"100%",background:"var(--bg)",border:"1px solid var(--line)",borderRadius:9,padding:"8px 12px",color:"var(--ink)",fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"Montserrat,sans-serif",resize:"vertical",minHeight:120}}/></div>
      <div style={{fontSize:11,color:"var(--ink3)"}}>Nel quiz le opzioni vanno una per riga («A. …», «B. …»). Dopo il salvataggio il semaforo ricontrolla la storia.</div>
      <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
        <SBtn onClick={onClose}>Annulla</SBtn>
        <PBtn onClick={()=>onSave({...story,headline:h.trim(),text:t.trim()})}>Salva</PBtn>
      </div>
    </div>
  </div>;
}

const DEF=()=>({id:uid(),name:"",city:"",tone:"amichevole",focus:"",templateDataUrl:null,viDataUrl:null,viFileName:null,viBase64:null,viMime:null,selectedTypes:["quiz","curiosita","mito_verita","consiglio"],brandFont:"Montserrat",brandColors:["#2d6a2d","#7bc67b"],bgIsLight:true,clientInfo:null,clientNotes:""});

function ClientForm({init,onSave,onCancel}){
  const [f,setF]=useState(()=>init?{...init,clientNotes:init.clientNotes||""}:DEF());
  const [analyzing,setAnalyzing]=useState(false);
  const [msg,setMsg]=useState("");
  const [siteUrl,setSiteUrl]=useState("");
  const [fetchingUrl,setFetchingUrl]=useState(false);
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const handleTpl=async e=>{const file=e.target.files[0];if(!file)return;const url=await toUrl(file);set("templateDataUrl",url);const cols=await extractColors(url);set("brandColors",cols);};
  const handleVI=async e=>{const file=e.target.files[0];if(!file)return;set("viDataUrl",await toUrl(file));set("viFileName",file.name);set("viBase64",await toB64(file));set("viMime",file.type);};
  const handleFetchUrl=async()=>{
    const url=siteUrl.trim();if(!url)return;
    setFetchingUrl(true);setMsg("Scarico il sito...");
    try{
      const text=await fetchSiteContent(url);
      if(!text){setMsg("Sito non raggiungibile.");setFetchingUrl(false);return;}
      set("clientNotes",text);
      setFetchingUrl(false);setAnalyzing(true);setMsg("Elaboro info...");
      const info=await analyzeClientText(text);
      if(info&&!info.error){
        set("clientInfo",info);
        if(info.name)set("name",info.name);
        if(info.city)set("city",info.city);
        if(info.focus)set("focus",info.focus);
        if(info.tone)set("tone",info.tone);
        setMsg("Info estratte dal sito!");
      }else setMsg("Sito scaricato, compila i campi manualmente.");
      setAnalyzing(false);setTimeout(()=>setMsg(""),5000);
    }catch(e){setMsg("Errore nel caricamento del sito.");setFetchingUrl(false);setAnalyzing(false);}
  };
  const toggleType=t=>set("selectedTypes",f.selectedTypes.includes(t)?f.selectedTypes.filter(x=>x!==t):[...f.selectedTypes,t]);
  const ff="'"+(f.brandFont||"Montserrat")+"',sans-serif";
  return <div style={{display:"flex",flexDirection:"column",gap:18}}>
    <div style={{background:"var(--surface)",borderRadius:16,padding:16,border:"1px solid var(--line)"}}>
      <Lbl c="Info Cliente (opzionale)"/>
      <div style={{fontSize:11,color:M,marginBottom:10}}>Incolla il link del sito — l'AI compila automaticamente nome, città, servizi e tono</div>
      <div style={{display:"flex",gap:8}}>
        <input aria-label="Link del sito dello studio" value={siteUrl} onChange={e=>setSiteUrl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleFetchUrl()} placeholder="https://www.studiofisio.it" style={{flex:1,background:"rgba(85,70,151,0.04)",border:GLASS_BD,borderRadius:12,padding:"9px 14px",color:T,fontSize:12,outline:"none",fontFamily:"inherit"}}/>
        <PBtn onClick={handleFetchUrl} disabled={fetchingUrl||analyzing||!siteUrl.trim()} sx={{fontSize:12,padding:"9px 14px",whiteSpace:"nowrap"}}>{fetchingUrl?"Scarico...":(analyzing?"Elaboro...":"Importa sito")}</PBtn>
      </div>
      {msg&&<div style={{fontSize:11,color:msg.startsWith("Info")?ACC:"#ffaa44",marginTop:8,fontFamily:"monospace"}}>{msg}</div>}
      {f.clientInfo&&!f.clientInfo.error&&<div style={{marginTop:10,padding:"10px 12px",background:"rgba(85,70,151,0.05)",borderRadius:8,border:GLASS_BD}}>
        <div style={{fontSize:11,color:ACC,fontWeight:700,marginBottom:4}}>Strutturato</div>
        <div style={{fontSize:11,color:T,lineHeight:1.7}}>{f.clientInfo.description}</div>
        {f.clientInfo.services&&f.clientInfo.services.length>0&&<div style={{fontSize:10,color:M,marginTop:4}}>{f.clientInfo.services.join("   ")}</div>}
      </div>}
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
      <div><Lbl c="Nome Studio" htmlFor="cf-nome"/><Inp id="cf-nome" value={f.name} onChange={e=>set("name",e.target.value)} placeholder="es. Studio Rossi"/></div>
      <div><Lbl c="Citta" htmlFor="cf-citta"/><Inp id="cf-citta" value={f.city} onChange={e=>set("city",e.target.value)} placeholder="es. Milano"/></div>
    </div>
    <div><Lbl c="Focus (opzionale)" htmlFor="cf-focus"/><Inp id="cf-focus" value={f.focus} onChange={e=>set("focus",e.target.value)} placeholder="es. postura, atleti, mal di schiena"/></div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
      <UpZone label="Template 9:16" accept="image/png,image/jpeg" value={f.templateDataUrl} preview onChange={handleTpl} hint="Estrae colori brand"/>
      <UpZone label="Visual Identity PDF" accept="application/pdf,.pdf" value={f.viDataUrl} preview={false} onChange={handleVI} hint="Brand guide"/>
    </div>
    <div>
      <Lbl c="Colori Brand"/>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
        {(f.brandColors||[]).map((c,i)=><div key={i} style={{display:"flex",gap:6,alignItems:"center"}}>
          <input type="color" aria-label={"Colore del brand "+(i+1)} value={c} onChange={e=>{const n=[...f.brandColors];n[i]=e.target.value;set("brandColors",n);}} style={{width:34,height:34,borderRadius:8,border:GLASS_BD,background:"none",cursor:"pointer",padding:2}}/>
          <input aria-label={"Codice del colore "+(i+1)} value={c} onChange={e=>{const n=[...f.brandColors];n[i]=e.target.value;set("brandColors",n);}} style={{width:80,background:"rgba(85,70,151,0.04)",border:GLASS_BD,borderRadius:8,padding:"4px 8px",color:T,fontSize:11,outline:"none",fontFamily:"monospace"}}/>
        </div>)}
      </div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
      <div><Lbl c="Font Brand" htmlFor="cf-font"/><Sel id="cf-font" value={f.brandFont} onChange={e=>set("brandFont",e.target.value)}>{GFONTS.map(ft=><option key={ft} value={ft}>{ft}</option>)}</Sel></div>
      <div><Lbl c="Sfondo"/><div style={{display:"flex",gap:7,marginTop:4}}><Chip sel={f.bgIsLight!==false} onClick={()=>set("bgIsLight",true)}>Chiaro</Chip><Chip sel={f.bgIsLight===false} onClick={()=>set("bgIsLight",false)}>Scuro</Chip></div></div>
    </div>
    <div style={{background:"rgba(85,70,151,0.03)",borderRadius:10,padding:"14px 18px",border:GLASS_BD}}>
      <link rel="stylesheet" href={"https://fonts.googleapis.com/css2?family="+encodeURIComponent(f.brandFont||"Montserrat")+":wght@400;700;900&display=swap"}/>
      <div style={{fontSize:9,color:M,fontFamily:"monospace",marginBottom:8}}>ANTEPRIMA</div>
      <div style={{fontFamily:ff,fontSize:20,color:(f.brandColors&&f.brandColors[0])||"#2d6a2d",fontWeight:900}}>Headline - Titolo Storia</div>
      <div style={{fontFamily:ff,fontSize:13,color:(f.brandColors&&f.brandColors[1])||"#7bc67b",marginTop:6}}>Testo corpo - colore secondario brand</div>
    </div>
    <div><Lbl c="Tono"/><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{TONES.map(([id,lb])=><Chip key={id} sel={f.tone===id} onClick={()=>set("tone",id)}>{lb}</Chip>)}</div></div>
    <div><Lbl c="Tipologie (quiz = 2 card)"/><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{STORY_TYPES.map(t=><Chip key={t.id} sel={(f.selectedTypes||[]).includes(t.id)} onClick={()=>toggleType(t.id)}>{t.emoji} {t.label}</Chip>)}</div></div>
    <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
      {onCancel&&<SBtn onClick={onCancel}>Annulla</SBtn>}
      <PBtn disabled={!f.name.trim()} onClick={()=>onSave({...f})}>Salva</PBtn>
    </div>
  </div>;
}

// Opzioni del quiz scritte nella storia: vanno nell'adesivo quiz di Instagram.
const opzioniQuiz=s=>String(s?.text||"").split("\n").map(x=>x.trim()).filter(x=>/^[A-D][.) ]/.test(x));

// Una storia: grafica, correzioni fatte da sole, semaforo calcolato sul testo
// di adesso (anche dopo una modifica a mano o un clic sul semaforo) e il
// controllo prima di scaricare. `onFotoMeta` dice alla pagina quale foto è
// finita nella storia (misura, punto focale, foto del brand): serve alla riga
// Foto del semaforo e ai file da scaricare o programmare.
function StoryItem({story,client,onRegen,idx,onZoom,withPhotos,onFoto,infoFoto,onFotoMeta,righe,onCambia,onModifica,onPuntoFocale,controlla,brandId}){
  const [jpg,setJpg]=useState(null);
  // File da scaricare: per la domanda del quiz senza la guida «aggiungi qui l'adesivo».
  const [finale,setFinale]=useState(null);
  const [rend,setRend]=useState(false);
  // Motivo per cui la storia è uscita senza foto (null = ha la foto o non la prevede).
  const [senzaFoto,setSenzaFoto]=useState(null);
  // «Riprova la foto» su una foto del brand: si passa a una foto di repertorio o generata.
  const [senzaBrand,setSenzaBrand]=useState(false);
  const [meta,setMeta]=useState(null);
  // Solo l'ultimo disegno vale (il testo può cambiare mentre si disegna).
  const giro=useRef(0);
  const domandaQuiz=story.cardType==="quiz_domanda";
  const render=useCallback(async(forza=false)=>{
    const mio=++giro.current;
    setRend(true);setSenzaFoto(null);
    let foto=null,jpgNuovo=null,finaleNuovo=null,motivo=null;
    try{
      await ensureFont(client.brandFont||"Montserrat");
      let pi=null,url=null;
      const np=withPhotos&&storiaConFoto(story);
      const info=senzaBrand&&infoFoto?.brand?{...infoFoto,brand:null,record:null}:infoFoto;
      // Il riconoscitore dei volti si prepara mentre si cerca la foto (non
      // serve se la foto del brand ha già il suo punto focale).
      if(np&&!fuocoSalvato(info?.record?.tags))preparaRiconoscitore();
      if(np&&story.photoQuery){
        onFoto&&onFoto(idx,"cerco");
        const esito=await cercaFotoPer(story,info,forza);
        if(esito.url){pi=await loadImg(esito.url);url=esito.url;}
        if(pi){onFoto&&onFoto(idx,"ok");}
        else{motivo=fraseSenzaFoto(esito.url?"errore":esito.motivo);onFoto&&onFoto(idx,"senza");}
      }
      // Punto focale: quello salvato sulla foto del brand (scelto a mano o
      // calcolato al caricamento), altrimenti il volto trovato nella foto.
      const rec=pi&&info?.record&&info.brand===url?info.record:null;
      const {fuoco,conVolto}=await fuocoEVoltoDellaFoto(pi,rec?.tags);
      if(pi)foto={id:rec?.id||url,url,tags:rec?.tags||null,caption:rec?.caption||null,larghezza:pi.naturalWidth||pi.width||0,altezza:pi.naturalHeight||pi.height||0,fuoco,delBrand:!!rec,conVolto:!rec&&conVolto};
      jpgNuovo=await renderJpeg(story,client,pi,{fuoco,adesivoQuiz:"guida"});
      finaleNuovo=domandaQuiz?await renderJpeg(story,client,pi,{fuoco,adesivoQuiz:"vuoto"}):null;
    }catch(e){console.error(e);}
    if(mio!==giro.current)return;
    setJpg(jpgNuovo);setFinale(finaleNuovo);setSenzaFoto(motivo);
    setMeta(foto);onFotoMeta&&onFotoMeta(idx,foto);
    setRend(false);
  },[story,client,withPhotos,idx,onFoto,onFotoMeta,infoFoto,domandaQuiz,senzaBrand]);
  useEffect(()=>{render();},[render]);
  const dl=()=>{const file=finale||jpg;if(!file)return;const a=document.createElement("a");a.href=file;a.download="storia_"+(client.name||"f").replace(/\s/g,"_")+"_"+(idx+1)+".jpg";a.click();};
  const riprovaFoto=()=>{if(infoFoto?.brand&&!senzaBrand)setSenzaBrand(true);else render(true);};
  const etichetta=etichettaTipo(story);
  const opzioni=domandaQuiz?opzioniQuiz(story):[];
  const gialla=!tuttoVerde(righe||[]);
  const fotoGialla=(righe||[]).some(r=>r.id==="foto"&&!r.verde);
  const link={background:"none",border:"none",padding:0,color:"#554697",fontWeight:800,fontSize:10,cursor:"pointer",textDecoration:"underline"};
  return <div style={{background:S,borderRadius:14,overflow:"hidden",border:gialla?"2px solid #f59e0b":GLASS_BD,transition:"border-color .2s"}}>
    <div role={jpg?"button":undefined} tabIndex={jpg?0:undefined} aria-label={jpg?"Ingrandisci la storia "+(idx+1):undefined} onKeyDown={e=>{if(jpg&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onZoom(jpg);}}} style={{aspectRatio:"9/16",background:"#ddd",position:"relative",overflow:"hidden",cursor:jpg?"zoom-in":"default"}} onClick={()=>jpg&&onZoom(jpg)}>
      {rend&&<div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:8,background:"#0a0a0a"}}><div style={{width:26,height:26,border:"3px solid "+ACC+"33",borderTop:"3px solid "+ACC,borderRadius:"50%",animation:"spin 1s linear infinite"}}/><span style={{fontSize:9,color:M,fontFamily:"monospace"}}>render</span></div>}
      {jpg&&!rend&&<img src={jpg} alt={"Storia "+(idx+1)+": "+(story.headline||etichetta)} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>}
      {jpg&&!rend&&<div aria-hidden="true" style={{position:"absolute",top:6,right:6,background:"rgba(0,0,0,0.4)",borderRadius:6,padding:"2px 6px",fontSize:9,color:"#fff"}}>zoom</div>}
      {gialla&&!rend&&<div aria-hidden="true" style={{position:"absolute",top:6,left:6,background:"#f59e0b",borderRadius:6,padding:"2px 8px",fontSize:9,color:"#1a1a1a",fontWeight:700}}>da rivedere</div>}
    </div>
    <div style={{padding:"9px 11px",display:"flex",flexDirection:"column",gap:5}}>
      <div style={{fontSize:10,color:ACC,fontWeight:700,fontFamily:"monospace"}}>{story.emoji} {etichetta}</div>
      <div style={{fontSize:11,color:T,lineHeight:1.4,fontWeight:600}}>{(story.headline||"").slice(0,60)}{(story.headline||"").length>60?"...":""}</div>
      {opzioni.length>0&&<div style={{fontSize:10,color:"var(--ink2)",lineHeight:1.4,background:"rgba(85,70,151,0.06)",borderRadius:6,padding:"5px 7px"}}>
        <b>Da scrivere nell'adesivo {story.sondaggio?"sondaggio":"quiz"}:</b> {opzioni.join(" · ")}
      </div>}
      {Array.isArray(story.corretto)&&story.corretto.length>0&&<div style={{fontSize:10,color:"var(--ink2)",lineHeight:1.4,background:"rgba(85,70,151,0.06)",borderRadius:6,padding:"5px 7px"}}>
        <b>Sistemato da solo:</b> {story.corretto.join(" ")}
      </div>}
      {senzaFoto&&!rend&&<div style={{fontSize:10,color:"#b45309",lineHeight:1.35,fontWeight:600}}>
        {senzaFoto}: la storia è uscita solo con il testo.{" "}
        <button onClick={()=>render(true)} style={link}>Riprova la foto</button>
      </div>}
      {meta&&!rend&&<div style={{display:"flex",gap:10,flexWrap:"wrap",fontSize:10,color:fotoGialla?"#b45309":"var(--ink3)",fontWeight:600}}>
        <button onClick={riprovaFoto} style={link} aria-label={"Riprova la foto della storia "+(idx+1)}>Riprova la foto</button>
        {meta.delBrand&&<button onClick={()=>onPuntoFocale&&onPuntoFocale({id:meta.id,url:meta.url,tags:meta.tags,fuoco:meta.fuoco||null})} style={{...link,display:"inline-flex",alignItems:"center",gap:3}} aria-label={"Scegli il punto focale della foto della storia "+(idx+1)}><Crosshair size={11} aria-hidden="true"/>Punto focale</button>}
      </div>}
      <SemaforoPannello righe={righe||[]} testo={testoStoria(story)} onCambiaTesto={t=>onCambia&&onCambia(idx,storiaDaTesto(story,t))} brandId={brandId} titolo="Semaforo" compatto/>
      <div style={{display:"flex",gap:5,marginTop:4}}>
        <button onClick={()=>onRegen(idx)} title="Rigenera questa storia" aria-label={"Rigenera la storia "+(idx+1)} style={{flex:"0 0 34px",height:30,background:"rgba(85,70,151,0.10)",border:"1px solid rgba(85,70,151,0.25)",borderRadius:7,color:"#554697",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.15s"}} onMouseEnter={e=>{e.currentTarget.style.background="rgba(85,70,151,0.20)";}} onMouseLeave={e=>{e.currentTarget.style.background="rgba(85,70,151,0.10)";}}><RefreshCw size={13} strokeWidth={2.5} aria-hidden="true"/></button>
        <button onClick={()=>onModifica&&onModifica(idx)} title="Modifica il testo" aria-label={"Modifica la storia "+(idx+1)} style={{flex:"0 0 34px",height:30,background:"rgba(85,70,151,0.04)",border:GLASS_BD,borderRadius:7,color:"#554697",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}><Pencil size={13} strokeWidth={2.5} aria-hidden="true"/></button>
        <button onClick={()=>controlla("scaricare",()=>righe||[],dl)} disabled={!jpg} aria-label={"Scarica la storia "+(idx+1)+" in JPG"} style={{flex:2,background:jpg?"rgba(85,70,151,0.10)":"rgba(85,70,151,0.04)",border:`1px solid ${jpg?"rgba(255,255,255,0.35)":"rgba(85,70,151,0.10)"}`,borderRadius:7,color:jpg?ACC:M,fontSize:10,padding:"5px",cursor:jpg?"pointer":"not-allowed",fontWeight:700}}>JPG</button>
      </div>
    </div>
  </div>;
}

// Recensione in grafica: UNA per storia (revisione v5). Revisione v4
// (bloccante): «Mi ha guarito in due sedute» diventava una storia parola per
// parola. Ora la card resta gialla finché il semaforo trova qualcosa (esiti,
// tempi, sedute, farmaci smessi, confronti con altri professionisti); «Taglia»
// toglie tutte le frasi intere sull'esito. Il nome è solo con le iniziali, di serie.
function ReviewCard({review,client,idx,onZoom,onEdit,onTaglia,onTogli,righe,taglio,controlla,brandId,titleColor,textColor,authorColor,soloIn}){
  const [jpg,setJpg]=useState(null);const [rend,setRend]=useState(false);
  const render=useCallback(async()=>{
    setRend(true);
    try{
      await ensureFont(client.brandFont||"Montserrat");
      setJpg(await renderReviewJpeg(review,client,{titleColor,textColor,authorColor},soloIn));
    }catch(e){console.error(e);}
    setRend(false);
  },[review,client,titleColor,textColor,authorColor,soloIn]);
  useEffect(()=>{render();},[render]);
  const dl=()=>{if(!jpg)return;const a=document.createElement("a");a.href=jpg;a.download="rec_"+(client.name||"f").replace(/\s/g,"_")+"_"+(idx+1)+".jpg";a.click();};
  const testo=testoRecensione(review?.text);
  // Revisione v9, tassativo 1: la proposta di «Taglia l'esito» ripassa dallo
  // stesso controllo della scheda. Se resta un esito, o non resta niente da
  // tenere, il tasto diventa «Togli questa recensione».
  const {frasi,proposta,togli}=taglio||{frasi:[],proposta:"",togli:false};
  const gialla=!tuttoVerde(righe||[]);
  const nome=nomeInGrafica(nomeAutore(review?.name),soloIn,soloIniziali)||"Paziente";
  return <div style={{background:S,borderRadius:14,overflow:"hidden",border:gialla?"2px solid #f59e0b":GLASS_BD,transition:"border-color .2s"}}>
    <div role={jpg?"button":undefined} tabIndex={jpg?0:undefined} aria-label={jpg?"Ingrandisci la storia recensione "+(idx+1):undefined} onKeyDown={e=>{if(jpg&&(e.key==="Enter"||e.key===" ")){e.preventDefault();onZoom(jpg);}}} style={{aspectRatio:"9/16",background:"#dde8dd",position:"relative",overflow:"hidden",cursor:jpg?"zoom-in":"default"}} onClick={()=>jpg&&onZoom(jpg)}>
      {rend&&<div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:8,background:"#0a0a0a"}}><div style={{width:26,height:26,border:"3px solid "+ACC+"33",borderTop:"3px solid "+ACC,borderRadius:"50%",animation:"spin 1s linear infinite"}}/><span style={{fontSize:9,color:M,fontFamily:"monospace"}}>render</span></div>}
      {jpg&&!rend&&<img src={jpg} alt={"Storia recensione "+(idx+1)} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}}/>}
      <div aria-hidden="true" style={{position:"absolute",top:6,left:6,background:gialla?"#f59e0b":ACC+"cc",borderRadius:6,padding:"2px 8px",fontSize:9,color:gialla?"#1a1a1a":"#062020",fontWeight:700}}>{gialla?"da rivedere":"rec"}</div>
    </div>
    <div style={{padding:"9px 11px",display:"flex",flexDirection:"column",gap:5}}>
      <div style={{fontSize:11,color:ACC,fontWeight:700}}>{"★".repeat(review?.stars||5)} {nome}</div>
      <div style={{fontSize:10,color:M,lineHeight:1.4}}>{testo.replace(/\n+/g," ").slice(0,60)}{testo.length>60?"...":""}</div>
      {(frasi.length>0||togli)&&<div style={{fontSize:10,color:"#b45309",lineHeight:1.35,fontWeight:600,background:"rgba(245,158,11,0.10)",borderRadius:6,padding:"6px 7px"}}>
        {frasi.length>0
          ?<>Da togliere: {frasi.map(f=>"«"+f+"»").join(" ")}. Pubblicato dallo studio diventa una promessa o un confronto con altri professionisti.</>
          :<>Racconta un risultato del paziente: pubblicato dallo studio diventa una promessa.</>}
        {proposta
          ?<><div style={{color:"var(--ink2)",fontWeight:500,marginTop:3}}>Diventa: «{proposta.length>140?proposta.slice(0,140)+"…":proposta}»</div>
            <button onClick={()=>onTaglia(review,proposta)} style={{marginTop:3,background:"#f59e0b",border:"none",borderRadius:6,padding:"4px 8px",fontSize:10,fontWeight:800,cursor:"pointer",color:"#1a1a1a"}}>Taglia l'esito</button></>
          :<><div style={{color:"var(--ink2)",fontWeight:500,marginTop:3}}>{frasi.length>0?"Senza l'esito non resta niente da tenere.":"Qui l'esito non si può tagliare lasciando il resto."}</div>
            <button onClick={()=>onTogli(review)} style={{marginTop:3,background:"transparent",border:"1px solid #b45309",borderRadius:6,padding:"4px 8px",fontSize:10,fontWeight:800,cursor:"pointer",color:"#b45309"}}>Togli questa recensione</button></>}
      </div>}
      <SemaforoPannello righe={righe||[]} testo={testo} onCambiaTesto={t=>onTaglia(review,t)} brandId={brandId} titolo="Semaforo" compatto/>
      <div style={{display:"flex",gap:5,marginTop:4}}>
        <button onClick={()=>onEdit(review)} aria-label={"Modifica la recensione "+(idx+1)} style={{flex:1,background:"rgba(85,70,151,0.04)",border:GLASS_BD,borderRadius:7,color:M,fontSize:10,padding:"5px",cursor:"pointer"}}>modifica</button>
        <button onClick={()=>controlla("scaricare",()=>righe||[],dl)} disabled={!jpg} aria-label={"Scarica la storia recensione "+(idx+1)+" in JPG"} style={{flex:2,background:jpg?"rgba(85,70,151,0.10)":"rgba(85,70,151,0.04)",border:`1px solid ${jpg?"rgba(255,255,255,0.35)":"rgba(85,70,151,0.10)"}`,borderRadius:7,color:jpg?ACC:M,fontSize:10,padding:"5px",cursor:jpg?"pointer":"not-allowed",fontWeight:700}}>JPG</button>
      </div>
    </div>
  </div>;
}

export default function StoriesApp({ client: clientProp }){
  const genClient = clientProp;
  const [mode,setMode]=useState("content");
  const [stories,setStories]=useState([]);
  // Posto di ogni storia nel piano delle foto (null = senza foto).
  const [pianoFoto,setPianoFoto]=useState([]);
  const { templates: savedTemplates, addTemplateFromFile, removeTemplate, busy: templatesBusy } = useStoryTemplates();
  const { batches: storyBatches, saveBatch, deleteBatch, reload: reloadBatches } = useStoryBatches();
  const [scheduleOpen,setScheduleOpen]=useState(false);
  const [scheduleItems,setScheduleItems]=useState([]);
  const [preparingSchedule,setPreparingSchedule]=useState(false);
  // Revisione v4: si parte da 6 ma si può chiedere anche una storia sola (1-30).
  const [qty,setQty]=useState(6);
  // «Di cosa vuoi parlare», facoltativo, come in Post e Reel.
  const [tema,setTema]=useState("");
  const [temaConfermato,setTemaConfermato]=useState("");
  const [types,setTypes]=useState(()=>{const t=tipiValidi(clientProp?.selectedTypes||["quiz","curiosita","consiglio","sapevi_che"]);return t.length?t:["quiz","curiosita","consiglio","sapevi_che"];});
  const [withPhotos,setWithPhotos]=useState(true);
  // Foto nella Galleria del brand (null = non si sa). Con la Galleria vuota
  // si parte da «Solo testo», finché la persona non sceglie da sola
  // (revisione v6: le foto generate sembravano lo studio e non lo erano).
  const [fotoGalleria,setFotoGalleria]=useState(null);
  const sceltaFotoToccata=useRef(false);
  const scegliFoto=(v)=>{sceltaFotoToccata.current=true;setWithPhotos(v);};
  const [loading,setLoading]=useState(false);
  const [genMsg,setGenMsg]=useState("");
  const [err,setErr]=useState("");
  // Blocchi pronti durante la generazione e contenuti che non sono arrivati.
  const [avanzamento,setAvanzamento]=useState(null);
  const [mancanti,setMancanti]=useState(0);
  // Foto del brand scelte qui, storia per storia (undefined = sceglie il server).
  // `pool`: le foto del brand lette per questo lotto (id, tag, punto focale).
  const [fotoBrand,setFotoBrand]=useState({assegnate:[],caricate:false,pool:[]});
  const [reviews,setReviews]=useState([]);
  // Nome del paziente in grafica: solo le iniziali, di serie (revisione v4).
  const [soloIn,setSoloIn]=useState(true);
  // Lotto di recensioni mostrato all'apertura della scheda (l'ultimo importato).
  const [ultimoLotto,setUltimoLotto]=useState(null);
  const [manualText,setManualText]=useState("");
  const [rLoading,setRLoading]=useState(false);
  const [rMsg,setRMsg]=useState("");
  const [rErr,setRErr]=useState("");
  const [gmapsUrl,setGmapsUrl]=useState("");
  const [gmapsLoading,setGmapsLoading]=useState(false);
  const [editRIdx,setEditRIdx]=useState(null);
  const [zoomJpg,setZoomJpg]=useState(null);
  const fileRevRef=useRef();
  const bc=genClient?.brandColors||[];
  const [revTitleColor,setRevTitleColor]=useState(bc[0]||"#2d6a2d");
  const [revTextColor,setRevTextColor]=useState("#2a2a2a");
  const [revAuthorColor,setRevAuthorColor]=useState(bc[0]||"#2d6a2d");
  const [extractingVI,setExtractingVI]=useState(false);
  // Template state
  // Single uploaded template applies to BOTH storie and recensioni
  const [storyTemplate,setStoryTemplate]=useState(genClient?.templateDataUrl||null);
  const [reviewTemplate,setReviewTemplate]=useState(null);
  // Sfondo di default scelto (quando non c'è un template caricato).
  // Di serie «Come i post» (revisione v6); chi aveva già scelto uno sfondo lo ritrova.
  const [defaultBg,setDefaultBgState]=useState(()=>{try{return localStorage.getItem("smm_default_bg_"+(genClient?.id||""))||SFONDO_COME_I_POST;}catch{return SFONDO_COME_I_POST;}});
  const setDefaultBg=(v)=>{setDefaultBgState(v);try{localStorage.setItem("smm_default_bg_"+(genClient?.id||""),v);}catch{}};

  const sharedTemplate = storyTemplate || reviewTemplate || genClient?.templateDataUrl || null;
  // Oggetti stabili: cambiano solo quando cambia davvero qualcosa che si
  // disegna. Creati a ogni render, facevano ridisegnare ogni storia (e
  // ricercare ogni foto) a ogni aggiornamento della pagina.
  const storyClient = useMemo(()=>({...(genClient||{}), templateDataUrl: storyTemplate || sharedTemplate, bgIsLight: true, defaultBg}),[genClient,storyTemplate,sharedTemplate,defaultBg]);
  const reviewClient = useMemo(()=>({...(genClient||{}), templateDataUrl: reviewTemplate || sharedTemplate, bgIsLight: true, defaultBg}),[genClient,reviewTemplate,sharedTemplate,defaultBg]);
  // Stato delle foto, storia per storia: "cerco" | "ok" | "senza".
  const [fotoStato,setFotoStato]=useState({});
  const segnaFoto=useCallback((i,stato)=>setFotoStato(p=>p[i]===stato?p:{...p,[i]:stato}),[]);
  // La foto finita in ogni storia (misura, punto focale, foto del brand): la
  // riga Foto del semaforo e i file da scaricare usano quella.
  const [fotoMeta,setFotoMeta]=useState([]);
  const segnaMeta=useCallback((i,m)=>setFotoMeta(p=>{
    const nuovo=m??null;
    if(JSON.stringify(p[i]??null)===JSON.stringify(nuovo))return p;
    const n=[...p];n[i]=nuovo;return n;
  }),[]);
  // Cambia a ogni lotto mostrato: le card ripartono da zero.
  const [giro,setGiro]=useState(0);
  // Il lotto mostrato: argomento, tipologie, avviso se la richiesta è stata
  // riscritta, regola per il tema di un'altra professione e gli ultimi
  // contenuti del brand com'erano quando è stato scritto (prompt e semaforo).
  const [lotto,setLotto]=useState({tema:"",tipi:[],avviso:null,regolaTema:"",ultimi:[]});
  // Tema da confermare prima di generare (fuori mestiere o di un'altra professione).
  const [conferma,setConferma]=useState(null);
  const [modificaIdx,setModificaIdx]=useState(null);
  // Foto del brand di cui si sceglie il punto focale ({id,url,tags}).
  const [fuocoDi,setFuocoDi]=useState(null);
  // Il controllo del semaforo prima di scaricare e programmare (revisione v4/v5).
  const { controlla, dialogo }=useControlloSemaforo();
  const templateFileRef=useRef();

  const handleTemplateUpload=(_type,e)=>{
    const file=e.target.files?.[0];
    if(!file)return;
    const reader=new FileReader();
    reader.onloadend=()=>{
      // Unified template: applies to both storie and recensioni
      setStoryTemplate(reader.result);
      setReviewTemplate(reader.result);
    };
    reader.readAsDataURL(file);
  };
  const brandReale=!!genClient?.id&&genClient.id!=="active-brand"&&genClient.id!=="fisioaccordo-default";
  useEffect(()=>{
    let vivo=true;
    setFotoGalleria(null);
    if(!brandReale)return;
    contaFotoDelBrand(genClient.id).then(n=>{if(vivo)setFotoGalleria(n);});
    return ()=>{vivo=false;};
  },[brandReale,genClient?.id]);
  useEffect(()=>{
    setWithPhotos(v=>conFotoDiPartenza(fotoGalleria,sceltaFotoToccata.current,v));
  },[fotoGalleria]);
  const avvisoGalleria=avvisoGalleriaVuota(fotoGalleria,withPhotos);
  // Foto del brand per un lotto: lette qui e spartite guardando il testo di
  // ogni storia (prima le pertinenti, poi la generica, mai due di fila).
  // Se non si riescono a leggere, sceglie il server come prima (piano).
  const calcolaFoto=async(lista)=>{
    const piano=nuovoPianoFoto(lista);
    const vuoto={assegnate:[],caricate:false,pool:[]};
    if(!withPhotos||!brandReale)return {piano,foto:vuoto};
    const pool=await caricaFotoDelBrand(genClient.id);
    if(!pool)return {piano,foto:vuoto};
    const indici=[];lista.forEach((st,i)=>{if(storiaConFoto(st)&&st.photoQuery)indici.push(i);});
    const scelte=assegnaFotoStorie(pool,indici.map(i=>testoFotoStoria(lista[i])),genClient.fotoMieSempre===true);
    const assegnate=lista.map(()=>null);indici.forEach((i,k)=>{assegnate[i]=scelte[k];});
    return {piano,foto:{assegnate,caricate:true,pool}};
  };
  // Storie, piano e foto insieme (un solo aggiornamento): le storie non
  // cercano la foto con il piano di un altro lotto.
  const mostraLotto=async(lista,info)=>{
    const {piano,foto}=await calcolaFoto(lista);
    setFotoStato({});setFotoMeta([]);setPianoFoto(piano);setFotoBrand(foto);setStories(lista);setGiro(g=>g+1);
    if(info)setLotto(info);
  };
  // Gli ultimi contenuti del brand prima di un lotto (revisione v4, riga 4):
  // caroselli e post dallo storico, reel dall'archivio, gli altri lotti di
  // storie. `prima`: solo quelli usciti prima (per un lotto riaperto dallo Storico).
  const lottiStorie=useMemo(()=>storyBatches.filter(b=>b.source_type==="topic"),[storyBatches]);
  const ultimiPer=async({escludi=null,prima=null}={})=>{
    const arch=brandReale?await caricaArchivioBrand(genClient.id):{storico:[],reel:[],copioni:[]};
    const primaDi=righe=>prima?righe.filter(r=>{const t=Date.parse(r?.created_at||r?.creato_il||"");return !t||t<prima;}):righe;
    return unisciUltimi(primaDi(arch.storico),primaDi(lottiStorie),primaDi(arch.reel),{escludiLotto:escludi,copioni:primaDi(arch.copioni||[])});
  };
  // Le foto del brand appena caricate ricevono le etichette prima di essere
  // scelte (cosa mostrano, se hanno testo sopra). Al massimo 15 secondi.
  const etichettaFoto=async()=>{
    if(!withPhotos||!brandReale)return;
    try{await invocaConTempo('generate-carousel-images',{action:'etichetta',brandId:genClient.id},15_000);}
    catch(e){console.warn("[storie] etichette delle foto saltate:",e);}
  };
  const kitTesto=useMemo(()=>testoDelKit(genClient),[genClient]);
  // Rev8: «Tema di un'altra professione» guarda ai servizi del Kit.
  const serviziKit=useMemo(()=>{const k=genClient?.kit?.servizi;return Array.isArray(k)&&k.length?k:(genClient?.clientInfo?.services||[]);},[genClient]);
  // Quante immagini può generare «Genera le Storie» (le storie con foto, mai i
  // quiz): per il costo stimato vicino al pulsante. È un massimo, perché le
  // foto della Galleria che c'entrano con la storia non si generano.
  const immaginiMassime=useMemo(()=>{
    if(!withPhotos||!genClient)return 0;
    const ammessi=tipiValidi(types||genClient.selectedTypes);
    return compitiDelLotto(qty,ammessi.length?ammessi:["curiosita"],genClient,tema.trim()).filter(c=>c.tipo!=="quiz"&&TIPI_CON_FOTO.includes(c.tipo)).length;
  },[withPhotos,genClient,types,qty,tema]);
  const generate=async(soloMancanti=false,confermato=false)=>{
    if(!genClient||loading)return;
    const quante=soloMancanti?mancanti:qty;
    if(!quante)return;
    // Le storie mancanti restano sull'argomento del lotto che si completa.
    const argomento=soloMancanti?lotto.tema:tema.trim();
    // Pertinenza (revisione v5): tema fuori dal mestiere o di un'altra
    // professione sanitaria → si chiede conferma prima di generare.
    if(!soloMancanti&&argomento&&!confermato&&argomento!==temaConfermato){
      // Revisione 16: con chi pubblica, come in Post e Reel (il centro col cardiologo non riceve più «tema di un'altra professione» sui farmaci, e il tema da medico ha la sua finestra).
      const t=temaDaConfermare(argomento,kitTesto,serviziKit,chiDelleStorie(genClient,argomento).chi);
      if(t){setConferma({...t,argomento});return;}
    }
    const tipiLotto=soloMancanti&&lotto.tipi.length?lotto.tipi:tipiValidi(types||genClient.selectedTypes);
    // Richiesta con una promessa o una promozione («guarire dall'ernia in 3
    // sedute»): si riscrive e si dice sopra il risultato (revisione v5).
    const avviso=soloMancanti?lotto.avviso:richiestaRiscritta(argomento,eSanitario(genClient));
    const regolaTema=soloMancanti?lotto.regolaTema:(argomento?regolaAltraProfessione(argomento,kitTesto,serviziKit,chiDelleStorie(genClient,argomento).chi):"");
    setLoading(true);setErr("");setGenMsg("Generazione...");
    setAvanzamento({pronti:0,totale:dividiInBlocchi(quante).length,quante});
    // Mentre si scrivono i testi si prepara il riconoscitore dei volti: alla
    // prima foto è pronto (la prima volta scarica qualche MB, poi è in cache).
    if(withPhotos)preparaRiconoscitore();
    try{
      const ultimi=soloMancanti?lotto.ultimi:await ultimiPer();
      // Revisione v7: i titoli dei lotti precedenti, da non riusare (i lotti
      // si ripetevano da una settimana all'altra).
      const titoliUsati=titoliDeiLotti(lottiStorie);
      const r=await generateStories(genClient,quante,tipiLotto,argomento,(pronti,totale)=>setAvanzamento({pronti,totale,quante}),{ultimi,richiesta:avviso,regolaTema,titoliUsati});
      if(!r.storie.length)throw (r.errori[0]||new Error("Nessuna storia"));
      await etichettaFoto();
      const lista=soloMancanti?rifinisciLotto([...stories,...r.storie]):r.storie;
      await mostraLotto(lista,{tema:argomento,tipi:tipiLotto,avviso,regolaTema,ultimi});
      setMancanti(r.mancanti);
      if(r.mancanti>0){
        const arrivate=quante-r.mancanti;
        setErr(fraseStorieArrivate(arrivate,quante,r.mancanti,messaggioErroreStorie(r.errori[0])));
      }
      // Salvataggio nello Storico (non blocca)
      saveBatch('topic', { qty: contaContenuti(lista), types: tipiLotto, tema: argomento||undefined, label: (genClient.name||'') + ' — ' + nStorie(contaContenuti(lista)) + (argomento?' su «'+argomento+'»':'') }, lista);
    }
    catch(e){setErr(messaggioErroreStorie(e));console.error(e);}
    setLoading(false);setGenMsg("");setAvanzamento(null);
  };
  const regenOne=async idx=>{
    const s=stories[idx];
    if(!s)return;
    // Un quiz si rifà intero (domanda e risposta insieme).
    const quiz=s.cardType==="quiz_domanda"||s.cardType==="quiz_risposta";
    const da=quiz&&s.cardType==="quiz_risposta"&&stories[idx-1]?.cardType==="quiz_domanda"?idx-1:idx;
    const quanti=quiz&&stories[da+1]?.cardType==="quiz_risposta"?2:1;
    const tipo=quiz?"quiz":(s.type||"curiosita");
    // Le altre storie del lotto, per non ripeterne temi e titoli (revisione v5).
    const contenuti=stories.map((x,i)=>({x,i})).filter(({x})=>x.cardType!=="quiz_risposta");
    const compitiLotto=contenuti.map(({x})=>({tipo:x.cardType==="quiz_domanda"?"quiz":(x.type||"curiosita"),spunto:x.headline?"già scritta: «"+x.headline+"»":undefined}));
    const inizio=Math.max(0,contenuti.findIndex(({i})=>i===da));
    try{
      const prompt=promptBlocco({cliente:genClient,compiti:[{tipo}],tema:lotto.tema,oggi:new Date(),lotto:{compiti:compitiLotto,inizio},ultimi:lotto.ultimi,richiestaRiscritta:lotto.avviso,regolaTema:lotto.regolaTema,titoliUsati:titoliDeiLotti(lottiStorie),extra:"Scrivi una storia diversa da questa: «"+(stories[da]?.headline||"")+"»."});
      const r=await chiamaStorie([{role:"user",content:prompt}],{max:2048,json:true,pensiero:512,tempoMs:60_000,tempoServerS:50});
      const nuove=rifinisciStorie(normalizzaBlocco(leggiArrayStorie(r.testo),[tipo]).slice(0,quanti),genClient,{tipi:lotto.tipi.length?lotto.tipi:[tipo],tema:lotto.tema});
      if(nuove.length<quanti)throw new Error("La risposta è arrivata incompleta");
      setStories(p=>rifinisciLotto([...p.slice(0,da),...nuove,...p.slice(da+quanti)]));
    }catch(e){console.error(e);setErr("La storia "+(idx+1)+" non è stata rigenerata. "+messaggioErroreStorie(e));}
  };
  const cambiaStoria=useCallback((i,nuova)=>setStories(p=>p.map((x,k)=>k===i?nuova:x)),[]);
  // Info foto per ogni storia, stabili finché non cambia il piano (non a
  // ogni modifica del testo: le card non si ridisegnano tutte).
  const quanteStorie=stories.length;
  const infoFoto=useMemo(()=>Array.from({length:quanteStorie},(_,i)=>{
    const brand=fotoBrand.caricate?fotoBrand.assegnate[i]:undefined;
    // Foto del brand scelta qui: il server serve solo per stock o immagine
    // generata, senza brand (non rimetterebbe una foto del brand fuori tema).
    // `record`: la foto del brand con id e tag (punto focale).
    if(fotoBrand.caricate)return {brand:brand||null,record:brand?(fotoBrand.pool||[]).find(p=>p.url===brand)||null:null,brandId:null,piano:{id:"senza-brand",query:[],indice:i}};
    return {brand:undefined,record:null,brandId:genClient?.id||null,piano:pianoFoto[i]||null};
  }),[quanteStorie,fotoBrand,pianoFoto,genClient]);
  // La foto per i file da scaricare o programmare: quella che si vede nella
  // card, con lo stesso punto focale; se la card non ha ancora finito, si cerca.
  const fotoPerFile=async(i)=>{
    const m=fotoMeta[i];
    if(m?.url){const pi=await loadImg(m.url);if(pi)return {pi,fuoco:m.fuoco||null};}
    const st=stories[i];
    if(!(withPhotos&&storiaConFoto(st)&&st.photoQuery))return {pi:null,fuoco:null};
    const u=(await cercaFotoPer(st,infoFoto[i])).url;
    const pi=u?await loadImg(u):null;
    if(!pi)return {pi:null,fuoco:null};
    const rec=infoFoto[i]?.record&&infoFoto[i].brand===u?infoFoto[i].record:null;
    return {pi,fuoco:await fuocoDellaFoto(pi,rec?.tags)};
  };
  // Il semaforo di ogni storia, sul testo di adesso: le cinque righe comuni
  // più le regole delle storie (src/lib/storieSemaforo.ts) e la riga Foto
  // con la foto davvero usata (tema, misura, volto, ripetizione).
  const ctxSemaforo=useMemo(()=>({cliente:genClient,tema:lotto.tema,oggi:new Date(),ultimi:lotto.ultimi}),[genClient,lotto]);
  const righeLotto=useMemo(()=>{
    const chiave=m=>m?(m.id||m.url):null;
    const foto=stories.map((st,i)=>[...vociFotoStoria(fotoMeta[i]||null,st,{vicine:[chiave(fotoMeta[i-1]),chiave(fotoMeta[i+1])]}),...vociPersoneInFoto(fotoMeta[i])]);
    return righeDelLotto(stories,ctxSemaforo,foto,lotto.tipi.length?lotto.tipi:undefined);
  },[stories,fotoMeta,ctxSemaforo,lotto.tipi]);
  const storieGialle=righeLotto.filter(r=>!tuttoVerde(r)).length;
  const righeTutte=()=>unisciRighe(righeLotto);
  // Il punto focale scelto qui si salva sulla foto (vale anche in Galleria e nei prossimi lotti).
  const salvaFuoco=async punto=>{
    if(!fuocoDi)return false;
    const nuovi=await salvaFuocoFoto(fuocoDi.id,fuocoDi.tags,punto);
    if(!nuovi)return false;
    setFotoBrand(f=>({...f,pool:(f.pool||[]).map(p=>p.id===fuocoDi.id?{...p,tags:nuovi}:p)}));
    return true;
  };
  const handleSchedule=async()=>{
    if(!stories.length)return;
    setPreparingSchedule(true);
    setGenMsg("Preparo anteprime...");
    try{
      await ensureFont(genClient.brandFont||"Montserrat");
      const items=[];
      for(let i=0;i<stories.length;i++){
        setGenMsg("Anteprima "+(i+1)+"/"+stories.length+"...");
        const {pi,fuoco}=await fotoPerFile(i);
        const dataUrl=await renderJpeg(stories[i],storyClient,pi,{fuoco,adesivoQuiz:"vuoto"});
        items.push({
          id:String(i),
          render:()=>Promise.resolve(dataUrl),
          thumbnailDataUrl:dataUrl,
          title:stories[i].headline||etichettaTipo(stories[i])||("Storia "+(i+1)),
        });
      }
      setScheduleItems(items);
      setScheduleOpen(true);
    }catch(e){
      console.error("schedule prepare error",e);
      setErr("Le anteprime da programmare non sono pronte. "+messaggioErrore(e));
    }
    setGenMsg("");
    setPreparingSchedule(false);
  };
  const dlAll=async()=>{
    if(!stories.length)return;
    setGenMsg("Genero immagini...");
    try{
      const JSZip=await loadJSZip();
      const zip=new JSZip();
      const folder=zip.folder("storie_"+(genClient.name||"studio").replace(/\s/g,"_"));
      for(let i=0;i<stories.length;i++){
        setGenMsg("Rendering "+(i+1)+"/"+stories.length+"...");
        await ensureFont(genClient.brandFont||"Montserrat");
        const {pi,fuoco}=await fotoPerFile(i);
        const dataUrl=await renderJpeg(stories[i],storyClient,pi,{fuoco,adesivoQuiz:"vuoto"});
        const b64=dataUrl.split(",")[1];
        folder.file("storia_"+(i+1)+".jpg",b64,{base64:true});
      }
      setGenMsg("Creo ZIP...");
      const blob=await zip.generateAsync({type:"blob"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;
      a.download="storie_"+(genClient.name||"studio").replace(/\s/g,"_")+".zip";
      document.body.appendChild(a);a.click();document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setGenMsg(conNumero(stories.length,"storia scaricata!","storie scaricate!"));
    }catch(e){
      console.error(e);setGenMsg("Download non riuscito. "+messaggioErrore(e));
    }
    setTimeout(()=>setGenMsg(""),4000);
  };;
  const parseManual=async()=>{
    if(!manualText.trim())return;setRLoading(true);setRMsg("Elaboro...");setRErr("");
    try{
      const r=pulisciRecensioni(await parseManualText(manualText));
      if(Array.isArray(r)&&r.length>0){
        setReviews(r);setRMsg(conNumero(r.length,"recensione letta!","recensioni lette!"));setUltimoLotto({auto:false});
        saveBatch('manual', { label: conNumero(r.length,'recensione manuale','recensioni manuali') }, r);
      }
      else setRErr("Nessuna recensione trovata nel testo.");
    }catch(e){setRErr("Non riesco a leggere le recensioni in questo testo. "+messaggioErrore(e));console.error(e);}
    setRLoading(false);setTimeout(()=>setRMsg(""),5000);
  };
  const handleGmapsScrape=async()=>{
    const url=gmapsUrl.trim();if(!url)return;
    setGmapsLoading(true);setRLoading(true);setRMsg("Scarico recensioni da Google Maps (può richiedere 1-3 min)...");setRErr("");
    try{
      // Fino a 3 minuti e mezzo, poi la richiesta si chiude (revisione v4).
      const data=await invocaConTempo('scrape-reviews',{ url },210_000);
      if(data?.error)throw new Error(data.error);
      if(data?.reviews&&data.reviews.length>0){
        setReviews(pulisciRecensioni(data.reviews));setRMsg(conNumero(data.reviews.length,"recensione trovata su Google Maps!","recensioni trovate su Google Maps!"));setUltimoLotto({auto:false});
        saveBatch('reviews', { url, label: nRecensioni(data.reviews.length)+' da Google Maps' }, data.reviews);
      }
      else setRErr("Nessuna recensione trovata per questo link.");
    }catch(e){setRErr(messaggioErrore(e));console.error("[gmaps scrape]",e);}
    setGmapsLoading(false);setRLoading(false);setTimeout(()=>setRMsg(""),8000);
  };
  const handleFileReview=async(e)=>{
    const file=e.target.files[0];if(!file)return;
    setRLoading(true);setRMsg("Leggo "+file.name+"...");setRErr("");
    try{
      const r=pulisciRecensioni(await parseFileReviews(file));
      if(Array.isArray(r)&&r.length>0){
        setReviews(r);setRMsg(nRecensioni(r.length)+" da "+file.name+"!");setUltimoLotto({auto:false});
        saveBatch('file', { label: nRecensioni(r.length)+' da '+file.name, fileName: file.name }, r);
      }
      else setRErr("Nessuna recensione trovata nel file.");
    }catch(e){setRErr(messaggioErrore(e));console.error("[parseFileReviews]",e);}
    setRLoading(false);setTimeout(()=>setRMsg(""),5000);
    e.target.value="";
  };
  const handleExtractVI=async()=>{
    setExtractingVI(true);
    const res=await extractColorsFromVI(genClient.viBase64,genClient.viMime,genClient.brandColors);
    if(res.titleColor)setRevTitleColor(res.titleColor);
    if(res.textColor)setRevTextColor(res.textColor||"#2a2a2a");
    if(res.authorColor)setRevAuthorColor(res.authorColor);
    setExtractingVI(false);
  };
  // Revisione v4: la scheda Recensioni si apriva vuota e non diceva che i
  // lotti importati stanno nello Storico. Ora mostra l'ultimo lotto importato.
  useEffect(()=>{
    if(mode!=="reviews"||reviews.length>0||ultimoLotto)return;
    const b=storyBatches.find(x=>x.source_type!=="topic"&&Array.isArray(x.stories)&&x.stories.length>0);
    if(!b)return;
    setReviews(pulisciRecensioni(b.stories));
    setUltimoLotto({auto:true,quando:b.created_at,label:b.source_meta?.label||""});
  },[mode,reviews.length,ultimoLotto,storyBatches]);
  // Anche le correzioni del semaforo passano da qui (testo nuovo della recensione).
  const tagliaEsitoRec=(r,nuovo)=>setReviews(p=>p.map(x=>x===r?{...x,text:nuovo}:x));
  const togliRec=r=>setReviews(p=>p.filter(x=>x!==r));
  // Una recensione per storia (revisione v5) e il suo semaforo.
  const recensioniStorie=useMemo(()=>unaRecensionePerStoria(reviews),[reviews]);
  const righeRec=useMemo(()=>recensioniStorie.map(r=>righeRecensione(testoRecensione(r?.text),genClient,new Date(),{esitoLetto:esitoLettoValido(r)})),[recensioniStorie,genClient]);
  // Revisione v9: cosa propone ogni scheda gialla, già ripassato dal controllo.
  const tagliRec=useMemo(()=>recensioniStorie.map(r=>taglioRecensione(testoRecensione(r?.text),genClient,{esitoLetto:esitoLettoValido(r)})),[recensioniStorie,genClient]);
  const recGialle=righeRec.filter(r=>!tuttoVerde(r)).length;
  const dlAllRev=async()=>{
    if(!reviews.length)return;
    setRMsg("Genero immagini...");
    try{
      const JSZip=await loadJSZip();
      const zip=new JSZip();
      const folder=zip.folder("recensioni_"+(genClient.name||"studio").replace(/\s/g,"_"));
      const groups=recensioniStorie;
      for(let i=0;i<groups.length;i++){
        setRMsg("Rendering "+(i+1)+"/"+groups.length+"...");
        await ensureFont(genClient.brandFont||"Montserrat");
        const dataUrl=await renderReviewJpeg(groups[i],reviewClient,{titleColor:revTitleColor,textColor:revTextColor,authorColor:revAuthorColor},soloIn);
        // dataUrl = "data:image/jpeg;base64,..."
        const b64=dataUrl.split(",")[1];
        folder.file("rec_"+(i+1)+".jpg", b64, {base64:true});
      }
      setRMsg("Creo ZIP...");
      const blob=await zip.generateAsync({type:"blob"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;
      a.download="recensioni_"+(genClient.name||"studio").replace(/\s/g,"_")+".zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setRMsg(conNumero(groups.length,"storia scaricata!","storie scaricate!"));
    }catch(e){
      console.error(e);
      setRMsg("Download non riuscito. "+messaggioErrore(e));
    }
    setTimeout(()=>setRMsg(""),4000);
  };

  return <div style={{minHeight:"100vh",background:"var(--bg)",color:"var(--ink)",fontFamily:"Montserrat,sans-serif",position:"relative"}}>
    <style>{`
      @keyframes spin{to{transform:rotate(360deg)}}
      @keyframes fadeSlideUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
      @keyframes fadeIn{from{opacity:0}to{opacity:1}}
      @keyframes orb{0%,100%{transform:scale(1) translate(0,0)}50%{transform:scale(1.08) translate(20px,-20px)}}
      *{box-sizing:border-box}
      ::selection{background:rgba(255,255,255,0.18)}
      ::-webkit-scrollbar{width:4px}
      ::-webkit-scrollbar-track{background:#000}
      ::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.15);border-radius:2px}
      input::placeholder,textarea::placeholder{color:rgba(26,26,46,0.40)!important}
      .storie-schede{display:flex;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
      .storie-schede::-webkit-scrollbar{display:none}
      .storie-schede>button{flex:1 0 auto;white-space:nowrap}
      .storie-impostazioni{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      @media (max-width:480px){
        .storie-impostazioni{grid-template-columns:1fr}
        .storie-due,.storie-colori{grid-template-columns:1fr!important}
      }
      input:focus,textarea:focus,select:focus{border-color:rgba(85,70,151,0.15)!important;box-shadow:0 0 0 3px rgba(85,70,151,0.03)!important}
      .glass-card{background:rgba(85,70,151,0.04);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid rgba(85,70,151,0.08);border-radius:20px}
      .btn-primary:hover:not(:disabled){background:#e8e8e8!important;transform:translateY(-1px)}
      .btn-secondary:hover{background:rgba(85,70,151,0.08)!important;border-color:rgba(85,70,151,0.15)!important}
      .client-card:hover{border-color:rgba(255,255,255,0.2)!important;transform:translateY(-2px)}
      .client-card{transition:transform .2s ease,border-color .2s ease}
    `}</style>
    {/* Background orbs */}
    <div style={{position:"fixed",inset:0,pointerEvents:"none",zIndex:0,overflow:"hidden"}}>
      <div style={{position:"absolute",top:"-15%",left:"-10%",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,rgba(85,70,151,0.03) 0%,transparent 65%)",animation:"orb 12s ease-in-out infinite"}}/>
      <div style={{position:"absolute",bottom:"-10%",right:"-8%",width:500,height:500,borderRadius:"50%",background:"radial-gradient(circle,rgba(85,70,151,0.03) 0%,transparent 65%)",animation:"orb 16s ease-in-out infinite reverse"}}/>
      <div style={{position:"absolute",top:"40%",right:"20%",width:300,height:300,borderRadius:"50%",background:"radial-gradient(circle,rgba(255,255,255,0.02) 0%,transparent 65%)",animation:"orb 20s ease-in-out infinite 4s"}}/>
    </div>
    <ZoomModal jpg={zoomJpg} onClose={()=>setZoomJpg(null)}/>
    {dialogo}
    <AlertDialog open={!!conferma} onOpenChange={o=>{if(!o)setConferma(null);}}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{conferma?.motivo==="altra_professione"?"Tema di un'altra professione":conferma?.motivo==="tema_medico"?"È un tema da medico":"Tema fuori dal tuo lavoro"}</AlertDialogTitle>
          <AlertDialogDescription>{conferma?.messaggio}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={()=>setTimeout(()=>document.getElementById("storie-tema")?.focus(),0)}>Cambia argomento</AlertDialogCancel>
          <AlertDialogAction onClick={()=>{const c=conferma;setConferma(null);if(!c)return;setTemaConfermato(c.argomento);generate(false,true);}}>{conferma?.motivo==="tema_medico"?"Sì, generale":"Genera lo stesso"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {modificaIdx!==null&&stories[modificaIdx]&&<StoryEditModal story={stories[modificaIdx]} onSave={st=>{cambiaStoria(modificaIdx,st);setModificaIdx(null);}} onClose={()=>setModificaIdx(null)}/>}
    {fuocoDi&&<PuntoFocale key={fuocoDi.id} aperto url={fuocoDi.url} tags={fuocoDi.tags} fuocoAttuale={fuocoDi.fuoco} onSalva={salvaFuoco} onChiudi={()=>setFuocoDi(null)}/>}
    {editRIdx!==null&&<ReviewEditModal review={reviews[editRIdx]} onSave={r=>{setReviews(p=>p.map((x,i)=>i===editRIdx?r:x));setEditRIdx(null);}} onClose={()=>setEditRIdx(null)}/>}

    <div style={{maxWidth:980,margin:"0 auto",padding:"28px 16px 80px"}}>

      {genClient&&<div style={{animation:"fadeSlideUp .4s ease"}}>
        {/* Schede scorrevoli: a 390 px «Storico» veniva tagliato (revisione v4). */}
        <div className="storie-schede" role="tablist" aria-label="Sezioni delle storie" style={{gap:0,marginBottom:22,borderBottom:"1.5px solid var(--line)"}}>
          {[
            {id:"content",label:"Storie"+(stories.length>0?" ("+stories.length+")":"")},
            {id:"reviews",label:"Recensioni"+(reviews.length>0?" ("+reviews.length+")":"")},
            {id:"templates",label:"Template"},
            {id:"history",label:"Storico"+(storyBatches.length>0?" ("+storyBatches.length+")":"")},
          ].map(tab=>(
            <button key={tab.id} role="tab" aria-selected={mode===tab.id} onClick={()=>setMode(tab.id)} style={{padding:"10px 16px",border:"none",borderBottom:mode===tab.id?"2px solid var(--rosa)":"2px solid transparent",background:"transparent",color:mode===tab.id?"var(--ink)":"var(--ink3)",fontWeight:800,fontSize:11,cursor:"pointer",fontFamily:"Montserrat,sans-serif",textTransform:"uppercase",letterSpacing:"0.6px",transition:"all .2s"}}>
              {tab.label}
            </button>
          ))}
        </div>

        {mode==="content"&&<div>
          <div className="storie-impostazioni" style={{marginBottom:20,background:"var(--surface)",borderRadius:14,padding:"16px",border:"1px solid var(--line)"}}>
            <div style={{gridColumn:"1 / -1"}}>
              <Lbl c="Di cosa vuoi parlare (facoltativo)" htmlFor="storie-tema"/>
              <Inp id="storie-tema" value={tema} maxLength={160} onChange={e=>setTema(e.target.value)} placeholder={segnapostoCampi(genClient?.profession?.resolved||null).storie}/>
              <div style={{fontSize:10,color:"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>Se lo lasci vuoto, le storie parlano dei temi del tuo Brand Kit.</div>
            </div>
            <div>
              <Lbl c={"Numero di storie: "+qty} htmlFor="storie-numero"/>
              <input id="storie-numero" type="range" min={1} max={STORIE_CURSORE_MASSIMO} step={1} value={Math.min(qty,STORIE_CURSORE_MASSIMO)} onChange={e=>setQty(+e.target.value)} aria-valuetext={nStorie(qty)} style={{width:"100%",accentColor:"var(--rosa)"}}/>
              <div style={{fontSize:10,color:"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>{RIGA_CURSORE} I quiz generano 2 storie ciascuno. Ci vogliono circa {stimaTempo(qty).testo}.</div>
            </div>
            <div>
              <Lbl c={"Tipologie attive: "+((types||genClient.selectedTypes).length)+" di "+STORY_TYPES.length}/>
              <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                {STORY_TYPES.map(t=>{
                  const ts=types||genClient.selectedTypes;
                  const sel=ts.includes(t.id);
                  return <Chip key={t.id} sel={sel} onClick={()=>{const cur=types?[...types]:[...genClient.selectedTypes];setTypes(sel?cur.filter(x=>x!==t.id):[...cur,t.id]);}}><span aria-hidden="true">{t.emoji}</span> {t.label}</Chip>;
                })}
              </div>
              <div style={{fontSize:10,color:"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>Con la spunta ✓ = si genera. Clicca per attivare o togliere.</div>
            </div>
            <div style={{gridColumn:"1 / -1"}}>
              <Lbl c="Immagini di sfondo"/>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <Chip sel={withPhotos} onClick={()=>scegliFoto(true)}><span aria-hidden="true">📷</span> Con foto</Chip>
                <Chip sel={!withPhotos} onClick={()=>scegliFoto(false)}><span aria-hidden="true">✕</span> Solo testo</Chip>
              </div>
              <div style={{fontSize:10,color:"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>Le foto appaiono solo nelle storie con testo, mai sui quiz</div>
              {avvisoGalleria&&<div role="status" style={{fontSize:11,fontWeight:600,color:"#92400e",background:"rgba(245,158,11,0.12)",border:"1px solid rgba(245,158,11,0.55)",borderRadius:10,padding:"8px 12px",marginTop:8,lineHeight:1.45}}>
                {avvisoGalleria}{" "}
                <Link to="/brand?tab=galleria" style={{color:"#554697",fontWeight:800,textDecoration:"underline"}}>Carica le tue foto</Link>
              </div>}
            </div>
          </div>
          {err&&<div role="alert" style={{color:"#c2410c",fontSize:12,marginBottom:14,padding:"10px 14px",background:"#FF6B6B10",borderRadius:10,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
            <span style={{flex:"1 1 240px"}}>{err}</span>
            {mancanti>0&&!loading&&stories.length>0&&<SBtn sx={{padding:"7px 12px",color:"var(--ink)"}} onClick={()=>generate(true)}>{mancanti===1?"Genera quella mancante":"Genera le "+mancanti+" mancanti"}</SBtn>}
          </div>}
          {loading&&<div role="status" style={{display:"flex",alignItems:"center",gap:10,marginBottom:14,padding:"12px 14px",background:"var(--viola-dim)",border:"1px solid rgba(85,70,151,0.2)",borderRadius:10}}>
            <div aria-hidden="true" style={{width:18,height:18,border:"3px solid rgba(85,70,151,0.25)",borderTop:"3px solid var(--viola)",borderRadius:"50%",animation:"spin 1s linear infinite",flexShrink:0}}/>
            <span style={{fontSize:12,fontWeight:600,color:"var(--ink)"}}>
              Scrivo {nStorie(avanzamento?.quante||qty)} per {genClient.name||"il brand"}: ci vogliono circa {stimaTempo(avanzamento?.quante||qty).testo}, resta su questa pagina.
              {avanzamento&&avanzamento.totale>1?" Blocchi da 6 pronti: "+avanzamento.pronti+" di "+avanzamento.totale+".":""}
            </span>
          </div>}
          <div style={{display:"flex",gap:10,marginBottom:24,flexWrap:"wrap"}}>
            <PBtn sx={{flex:1,padding:"14px",fontSize:14,minWidth:200}} disabled={loading} onClick={()=>generate(false)}>{loading?"Generazione...":"Genera le Storie"}</PBtn>
            {stories.length>0&&<SBtn sx={{padding:"14px 20px"}} onClick={()=>controlla("scaricare",righeTutte,dlAll)} disabled={!!genMsg||preparingSchedule}>{genMsg&&!preparingSchedule?"...":"Scarica Tutte"}</SBtn>}
            {stories.length>0&&<button onClick={()=>controlla("programmare",righeTutte,handleSchedule)} disabled={!!genMsg||preparingSchedule} style={{padding:"14px 20px",borderRadius:12,border:"none",cursor:preparingSchedule?"wait":"pointer",background:"linear-gradient(135deg, var(--viola) 0%, var(--rosa) 100%)",color:"#fff",fontSize:13,fontWeight:800,letterSpacing:"0.5px",textTransform:"uppercase",boxShadow:"0 4px 12px rgba(230,0,126,0.25)",opacity:(!!genMsg||preparingSchedule)?0.6:1}}>{preparingSchedule?"Preparo...":"⏰ Programma"}</button>}
            {withPhotos&&immaginiMassime>0&&<div style={{flexBasis:"100%",display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",fontSize:11,color:"var(--ink3)",fontFamily:"Montserrat,sans-serif"}}>
              <CostoStimato immagini={immaginiMassime} almassimo/>
              <span>al massimo: le foto della tua Galleria che c'entrano con la storia non costano.</span>
            </div>}
          </div>
          {stories.length>0&&lotto.avviso&&<div role="status" style={{fontSize:12,fontWeight:600,color:"#92400e",background:"rgba(245,158,11,0.12)",border:"1px solid rgba(245,158,11,0.55)",borderRadius:10,padding:"10px 14px",marginBottom:12,lineHeight:1.45}}>
            {lotto.avviso}
          </div>}
          {/* Revisione 16 (note v9): «Tema da medico: fallo leggere al medico…» in testa al lotto. */}
          {stories.length>0&&<TestataSemaforo righe={unisciRighe(righeLotto)} className="mb-3"/>}
          {stories.length>0&&<div style={{fontSize:12,fontWeight:600,color:storieGialle?"#b45309":"#15803d",marginBottom:10}}>
            Semaforo: {storieGialle?storieGialle+(storieGialle===1?" storia da rivedere (bordo giallo)":" storie da rivedere (bordo giallo)")+". Puoi correggere dal semaforo sotto ogni storia o con la matita.":"nessuna regola violata nelle storie. Non vuol dire che il contenuto è corretto: rileggile prima di pubblicarle."}
          </div>}
          {stories.length>0&&withPhotos&&(()=>{
            const stati=Object.values(fotoStato);
            if(!stati.length)return null;
            const pronte=stati.filter(x=>x==="ok").length, senza=stati.filter(x=>x==="senza").length, cerco=stati.filter(x=>x==="cerco").length;
            return <div style={{fontSize:12,fontWeight:600,color:"var(--ink2)",marginBottom:10}}>
              Foto pronte: {pronte} di {stati.length}{cerco>0?" · ne cerco ancora "+cerco+" (fino a un minuto l'una)":""}{senza>0?(senza===1?" · 1 senza foto: su quella storia c'è «Riprova la foto»":" · "+senza+" senza foto: su quelle storie c'è «Riprova la foto»"):""}
            </div>;
          })()}
          {stories.length>0&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(165px,1fr))",gap:12}}>
            {stories.map((s,i)=><StoryItem key={giro+"-"+i} story={s} client={storyClient} onRegen={regenOne} idx={i} onZoom={setZoomJpg} withPhotos={withPhotos} onFoto={segnaFoto} infoFoto={infoFoto[i]} onFotoMeta={segnaMeta} righe={righeLotto[i]} onCambia={cambiaStoria} onModifica={setModificaIdx} onPuntoFocale={setFuocoDi} controlla={controlla} brandId={brandReale?genClient.id:null}/>)}
          </div>}
        </div>}

        {mode==="reviews"&&<div>
          <div style={{background:S,borderRadius:14,padding:"16px 18px",border:GLASS_BD,marginBottom:14,display:"flex",flexDirection:"column",gap:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontSize:10,color:M,fontFamily:"monospace",textTransform:"uppercase",letterSpacing:"0.08em"}}>Colori Storia Recensioni</div>
              <div style={{display:"flex",gap:6,alignItems:"center"}}>
                {genClient.brandColors&&<div style={{display:"flex",gap:4,alignItems:"center"}}>
                  <span style={{fontSize:9,color:M,fontFamily:"monospace"}}>brand:</span>
                  {genClient.brandColors.slice(0,5).map((col,i)=><button key={i} type="button" title={"Usa "+col} aria-label={"Usa il colore "+col+" per titolo e autore"} onClick={()=>{setRevTitleColor(col);setRevAuthorColor(col);}} style={{width:18,height:18,padding:0,borderRadius:"50%",background:col,border:"2px solid "+(revTitleColor===col?"#fff":"#444"),cursor:"pointer",transition:"border .15s"}}/>)}
                </div>}
                <PBtn onClick={handleExtractVI} disabled={extractingVI} sx={{fontSize:10,padding:"5px 10px"}}>
                  {extractingVI?"Estraggo...":genClient.viBase64?"* Estrai dalla VI":"* Da brand colors"}
                </PBtn>
              </div>
            </div>
            <div className="storie-colori" style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
              {[
                {label:"Titolo",val:revTitleColor||"#2d6a2d",set:setRevTitleColor,reset:()=>setRevTitleColor(genClient.brandColors?.[0]||"#2d6a2d")},
                {label:"Testo",val:revTextColor||"#2a2a2a",set:setRevTextColor,reset:()=>setRevTextColor("#2a2a2a")},
                {label:"Autore",val:revAuthorColor||"#2d6a2d",set:setRevAuthorColor,reset:()=>setRevAuthorColor(genClient.brandColors?.[0]||"#2d6a2d")},
              ].map(({label,val,set,reset})=>(
                <div key={label} style={{display:"flex",flexDirection:"column",gap:6}}>
                  <div style={{fontSize:9,color:M,fontFamily:"monospace",textTransform:"uppercase",letterSpacing:"0.05em"}}>{label}</div>
                  <div style={{display:"flex",gap:5,alignItems:"center"}}>
                    <input type="color" aria-label={"Colore "+label.toLowerCase()} value={val} onChange={e=>set(e.target.value)}
                      style={{width:32,height:32,borderRadius:8,border:"2px solid "+val,background:"none",cursor:"pointer",padding:1,flexShrink:0}}/>
                    <input aria-label={"Codice del colore "+label.toLowerCase()} value={val} onChange={e=>set(e.target.value)}
                      style={{flex:1,background:"rgba(85,70,151,0.03)",border:GLASS_BD,borderRadius:6,padding:"4px 6px",color:T,fontSize:10,outline:"none",fontFamily:"monospace",minWidth:0}}/>
                  </div>
                  <button onClick={reset} aria-label={"Rimetti il colore del brand: "+label.toLowerCase()} style={{fontSize:9,color:M,background:"none",border:"none",cursor:"pointer",textAlign:"left",padding:0,fontFamily:"monospace",opacity:0.7}}>{"← colore del brand"}</button>
                </div>
              ))}
            </div>
          </div>
          <div style={{background:S,borderRadius:14,padding:"18px",border:GLASS_BD,marginBottom:14,display:"flex",flexDirection:"column",gap:12}}>
            <div>
              <Lbl c="Importa da Google Maps o MioDottore" htmlFor="rec-link"/>
              <div style={{fontSize:11,color:M,marginBottom:8}}>Incolla il link del centro: va bene anche quello corto di «Condividi» (maps.app.goo.gl) o la pagina MioDottore. Ci vogliono 1-3 minuti.</div>
              <div style={{display:"flex",gap:8}}>
                <input id="rec-link" value={gmapsUrl} onChange={e=>setGmapsUrl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleGmapsScrape()} placeholder="https://www.google.com/maps/place/..." style={{flex:1,background:"rgba(85,70,151,0.04)",border:GLASS_BD,borderRadius:12,padding:"9px 14px",color:T,fontSize:12,outline:"none",fontFamily:"inherit"}}/>
                <PBtn onClick={handleGmapsScrape} disabled={gmapsLoading||!gmapsUrl.trim()} sx={{fontSize:12,padding:"9px 14px",whiteSpace:"nowrap"}}>{gmapsLoading?"Scarico...":"Importa Recensioni"}</PBtn>
              </div>
            </div>
          </div>
          <div style={{background:S,borderRadius:14,padding:"18px",border:GLASS_BD,marginBottom:20,display:"flex",flexDirection:"column",gap:14}}>
            <div>
              <Lbl c="Carica File Recensioni"/>
              <div style={{fontSize:11,color:M,marginBottom:8}}>PDF, TXT, CSV, XLSX esportato come testo - l'AI estrae tutte le recensioni automaticamente</div>
              <div role="button" tabIndex={0} aria-label="Carica un file di recensioni (PDF, TXT, CSV, XLSX)" onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();fileRevRef.current.click();}}} onClick={()=>fileRevRef.current.click()} style={{border:"1.5px dashed var(--line)",borderRadius:10,padding:"14px",background:"rgba(85,70,151,0.03)",cursor:"pointer",textAlign:"center",display:"flex",gap:10,alignItems:"center",justifyContent:"center"}}>
                <span aria-hidden="true" style={{fontSize:20}}>📎</span>
                <span style={{fontSize:12,color:M}}>{rLoading?"Elaboro...":"Clicca per caricare PDF / TXT / CSV / XLSX"}</span>
              </div>
              <input ref={fileRevRef} type="file" aria-label="File di recensioni" accept=".pdf,.txt,.csv,.xlsx,.xls" style={{display:"none"}} onChange={handleFileReview}/>
            </div>
            <div style={{borderTop:GLASS_BD,paddingTop:14}}>
              <Lbl c="Oppure incolla testo" htmlFor="rec-testo"/>
              <div style={{fontSize:11,color:M,marginBottom:8}}>Copia da Google Maps o da qualsiasi fonte e incolla qui</div>
              <textarea id="rec-testo" value={manualText} onChange={e=>setManualText(e.target.value)} placeholder={"Mario Rossi 5 stelle\nOttimo studio, personale professionale...\n\nGiulia Bianchi 5 stelle\nConsiglio vivamente..."} style={{width:"100%",background:"rgba(85,70,151,0.03)",border:GLASS_BD,borderRadius:10,padding:"10px 13px",color:T,fontSize:12,outline:"none",boxSizing:"border-box",fontFamily:"inherit",resize:"vertical",minHeight:100}}/>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:8}}>
                <div style={{fontSize:11,color:rMsg?ACC:rErr?"#ffaa44":M,fontFamily:"monospace"}}>{rMsg||rErr||""}</div>
                <PBtn onClick={parseManual} disabled={rLoading||!manualText.trim()} sx={{fontSize:12,padding:"9px 16px"}}>{rLoading?"Elaboro...":"Elabora"}</PBtn>
              </div>
            </div>
          </div>
          {ultimoLotto?.auto&&reviews.length>0&&<div role="status" style={{fontSize:12,color:"var(--ink2)",marginBottom:12,padding:"10px 14px",background:"var(--viola-dim)",borderRadius:10,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
            <span style={{flex:"1 1 240px"}}>Stai vedendo l'ultimo lotto importato{ultimoLotto.label?" («"+ultimoLotto.label+"»":""}{ultimoLotto.quando?(ultimoLotto.label?", ":" (")+new Date(ultimoLotto.quando).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"})+")":(ultimoLotto.label?")":"")}. Tutti i lotti importati sono nello Storico.</span>
            <SBtn sx={{padding:"6px 12px"}} onClick={()=>setMode("history")}>Apri lo Storico</SBtn>
          </div>}
          {reviews.length>0&&<div>
            <div style={{display:"flex",gap:10,marginBottom:14,alignItems:"center",flexWrap:"wrap"}}>
              <div style={{flex:1,fontSize:12,color:M,fontFamily:"monospace"}}>{nRecensioni(reviews.length)+(reviews.length===1?", in una storia":", una per storia")}{recGialle?" · "+recGialle+" da rivedere (in giallo)":""}</div>
              <label style={{display:"flex",gap:6,alignItems:"center",fontSize:12,fontWeight:600,color:"var(--ink2)",cursor:"pointer"}}>
                <input type="checkbox" checked={soloIn} onChange={e=>setSoloIn(e.target.checked)}/>
                Solo iniziali del paziente
              </label>
              <SBtn onClick={()=>controlla("scaricare",()=>unisciRighe(righeRec,i=>"Recensione "+(i+1)),dlAllRev)} sx={{padding:"9px 16px"}}>Scarica Tutte</SBtn>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(165px,1fr))",gap:12}}>
              {recensioniStorie.map((rv,i)=><ReviewCard key={i+"-"+(rv?.name||"")} review={rv} client={reviewClient} idx={i} onZoom={setZoomJpg} onEdit={r=>setEditRIdx(reviews.indexOf(r))} onTaglia={tagliaEsitoRec} onTogli={togliRec} righe={righeRec[i]} taglio={tagliRec[i]} controlla={controlla} brandId={brandReale?genClient.id:null} titleColor={revTitleColor} textColor={revTextColor} authorColor={revAuthorColor} soloIn={soloIn}/>)}
            </div>
          </div>}
        </div>}

        {/* ── Tab: Template (unico per storie + recensioni) ── */}
        {mode==="templates"&&<div style={{animation:"fadeSlideUp .4s ease"}}>
          <div style={{maxWidth:720,margin:"0 auto 16px",background:"var(--surface)",borderRadius:16,padding:20,border:"1px solid var(--line)"}}>
            <Lbl c="Sfondi pronti (coi colori del tuo brand)"/>
            <p style={{fontSize:11,color:"var(--ink3)",marginBottom:14,fontFamily:"Montserrat,sans-serif"}}>
              Non serve caricare niente: scegli uno sfondo pronto, le storie escono già coi tuoi colori.
              {genClient.stilePost?" «Come i post» usa la stessa grafica dei tuoi caroselli ("+nomeLayout(genClient.stilePost.layout)+"): la cambi in Impostazioni.":""}
              {storyTemplate?" (Ora è attivo il template caricato: rimuovilo qui sotto per usare gli sfondi pronti.)":""}
            </p>
            <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
              {genClient.stilePost&&(()=>{
                const sel=!storyTemplate&&defaultBg===SFONDO_COME_I_POST;
                return <button key={SFONDO_COME_I_POST} aria-pressed={sel} aria-label={"Sfondo pronto: come i post, "+nomeLayout(genClient.stilePost.layout)} onClick={()=>{setStoryTemplate(null);setReviewTemplate(null);setDefaultBg(SFONDO_COME_I_POST);}} style={{width:96,cursor:"pointer",background:"transparent",border:"none",padding:0}}>
                  <div style={{aspectRatio:"9/16",borderRadius:10,border:sel?"3px solid var(--rosa)":"1px solid var(--line)",boxSizing:"border-box",...anteprimaComeIPost(genClient.stilePost)}}/>
                  <div style={{fontSize:10,fontWeight:sel?800:500,color:sel?"var(--rosa)":"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>{sel?"✓ ":""}Come i post</div>
                </button>;
              })()}
              {DEFAULT_BGS.map(bg=>{
                const sel=!storyTemplate&&defaultBg===bg.id;
                const c1=(genClient.brandColors&&genClient.brandColors[0])||"#554697";
                const c2=(genClient.brandColors&&genClient.brandColors[1])||c1;
                const anteprima=bg.id==="angoli"
                  ?{background:`radial-gradient(circle at 0% 0%, ${c1}22 0 38%, transparent 39%), radial-gradient(circle at 100% 100%, ${c2}1e 0 44%, transparent 45%), #f7f7fa`,borderTop:`3px solid ${c1}`}
                  :bg.id==="banda"
                  ?{background:`linear-gradient(170deg, transparent 28%, ${c1}16 29% 45%, transparent 46% 62%, ${c2}1a 63%), #f7f7fa`,borderBottom:`3px solid ${c1}`}
                  :{background:`radial-gradient(circle at 90% 8%, ${c1}1d 0 34%, transparent 35%), radial-gradient(circle at 6% 94%, ${c2}17 0 38%, transparent 39%), #f7f7fa`};
                return <button key={bg.id} aria-pressed={sel} aria-label={"Sfondo pronto: "+bg.label} onClick={()=>{setStoryTemplate(null);setReviewTemplate(null);setDefaultBg(bg.id);}} style={{width:96,cursor:"pointer",background:"transparent",border:"none",padding:0}}>
                  <div style={{aspectRatio:"9/16",borderRadius:10,border:sel?"3px solid var(--rosa)":"1px solid var(--line)",boxSizing:"border-box",...anteprima}}/>
                  <div style={{fontSize:10,fontWeight:sel?800:500,color:sel?"var(--rosa)":"var(--ink3)",marginTop:5,fontFamily:"Montserrat,sans-serif"}}>{sel?"✓ ":""}{bg.label}</div>
                </button>;
              })}
            </div>
          </div>

          <div style={{maxWidth:720,margin:"0 auto",background:"var(--surface)",borderRadius:16,padding:20,border:"1px solid var(--line)"}}>
            <Lbl c="Oppure carica il tuo template"/>
            <p style={{fontSize:11,color:"var(--ink3)",marginBottom:14,fontFamily:"Montserrat,sans-serif"}}>
              Sfondo 9:16 usato sia per storie sia per card recensioni. Non caricare il logo: per quello c'è il Brand Kit.
            </p>
            {storyTemplate?(
              <div style={{position:"relative",marginBottom:14}}>
                <img src={storyTemplate} alt="Template attivo" style={{width:"100%",maxHeight:380,objectFit:"contain",borderRadius:12,border:"1px solid var(--line)"}}/>
                <button onClick={()=>{setStoryTemplate(null);setReviewTemplate(null);}} aria-label="Rimuovi il template caricato" style={{position:"absolute",top:8,right:8,width:24,height:24,borderRadius:"50%",background:"rgba(0,0,0,0.5)",border:"none",color:"#fff",fontSize:14,cursor:"pointer",lineHeight:1}}>×</button>
              </div>
            ):(
              <div role="button" tabIndex={0} aria-label="Carica un'immagine 9:16 come template" onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();templateFileRef.current?.click();}}} onClick={()=>templateFileRef.current?.click()} style={{border:"2px dashed var(--line)",borderRadius:12,padding:30,textAlign:"center",cursor:"pointer",marginBottom:14,background:"var(--bg)"}}>
                <span style={{fontSize:28,opacity:0.3,display:"block",marginBottom:6}}>↑</span>
                <span style={{fontSize:11,color:"var(--ink3)",fontFamily:"Montserrat,sans-serif"}}>Carica immagine 9:16 personalizzata</span>
              </div>
            )}
            <input ref={templateFileRef} type="file" aria-label="Template 9:16" accept="image/*" style={{display:"none"}} onChange={e=>handleTemplateUpload("story",e)}/>
          </div>

        </div>}

        {mode==="history"&&<div style={{animation:"fadeSlideUp .4s ease"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div>
              <div style={{fontSize:14,fontWeight:800,color:"var(--ink)"}}>Storico generazioni</div>
              <div style={{fontSize:11,color:"var(--ink3)",marginTop:2}}>Le storie e recensioni generate per il brand attivo. Click per ricaricarle.</div>
            </div>
            <button onClick={reloadBatches} style={{fontSize:11,fontWeight:700,color:"var(--rosa)",background:"transparent",border:"1px solid var(--rosa)",borderRadius:8,padding:"6px 12px",cursor:"pointer"}}>↻ Aggiorna</button>
          </div>
          {storyBatches.length===0?(
            <div style={{padding:"40px 20px",textAlign:"center",background:"var(--surface)",borderRadius:14,border:"1px solid var(--line)"}}>
              <div style={{fontSize:32,opacity:0.3,marginBottom:8}}>📚</div>
              <div style={{fontSize:13,fontWeight:600,color:"var(--ink)"}}>Nessuna generazione salvata</div>
              <div style={{fontSize:11,color:"var(--ink3)",marginTop:4}}>Genera storie o carica recensioni: il batch verrà salvato automaticamente qui.</div>
            </div>
          ):(
            <div style={{display:"flex",flexDirection:"column",gap:10}}>
              {storyBatches.map(b=>{
                const date=new Date(b.created_at);
                const isStories=b.source_type==="topic";
                const sourceColor=isStories?"#3b82f6":(b.source_type==="reviews"?"#10b981":(b.source_type==="manual"?"#f59e0b":"#8b5cf6"));
                const sourceLabel=isStories?"Storie":(b.source_type==="reviews"?"Recensioni Google":(b.source_type==="manual"?"Recensioni manuali":"Recensioni da file"));
                const reload=async()=>{
                  if(isStories){
                    setMancanti(0);setErr("");setMode("content");
                    // Il lotto riaperto con le sue regole: argomento, tipologie,
                    // contenuti usciti prima di lui e correzioni che si fanno da sole.
                    const temaB=String(b.source_meta?.tema||"");
                    const tipiB=tipiValidi(b.source_meta?.types);
                    const ultimi=await ultimiPer({escludi:b.id,prima:Date.parse(b.created_at)||null});
                    const lista=rifinisciStorie(Array.isArray(b.stories)?b.stories:[],genClient,{tipi:tipiB.length?tipiB:undefined,tema:temaB});
                    await mostraLotto(lista,{tema:temaB,tipi:tipiB,avviso:temaB?richiestaRiscritta(temaB,eSanitario(genClient)):null,regolaTema:temaB?regolaAltraProfessione(temaB,kitTesto,serviziKit):"",ultimi});
                  }
                  else{setReviews(pulisciRecensioni(b.stories));setUltimoLotto({auto:false});setMode("reviews");}
                };
                return(
                  <div key={b.id} style={{background:"var(--surface)",border:"1px solid var(--line)",borderRadius:12,padding:"14px 16px",display:"flex",alignItems:"center",gap:12}}>
                    <div style={{width:42,height:42,borderRadius:10,background:sourceColor+"18",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:20}}>
                      {isStories?"📖":"⭐"}
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginBottom:4}}>
                        <span style={{fontSize:10,fontWeight:800,color:sourceColor,letterSpacing:"0.5px",textTransform:"uppercase"}}>{sourceLabel}</span>
                        <span style={{fontSize:11,fontWeight:700,color:"var(--ink)"}}>{isStories?nStorie(b.story_count):nRecensioni(b.story_count)}</span>
                        <span style={{fontSize:10,color:"var(--ink3)",fontFamily:"monospace"}}>{date.toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"})}</span>
                      </div>
                      <div style={{fontSize:12,color:"var(--ink2)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                        {b.source_meta?.label || (b.source_meta?.url ? b.source_meta.url : "Batch #"+b.id.substring(0,8))}
                      </div>
                    </div>
                    <button onClick={reload} style={{padding:"7px 14px",fontSize:11,fontWeight:700,background:"var(--rosa)",color:"#fff",border:"none",borderRadius:8,cursor:"pointer",letterSpacing:"0.4px"}}>
                      ↻ Ricarica
                    </button>
                    <button aria-label="Elimina questo lotto dallo Storico" title="Elimina" onClick={()=>{if(confirm("Eliminare questo lotto dallo Storico?"))deleteBatch(b.id);}} style={{padding:"7px 10px",fontSize:11,fontWeight:700,background:"transparent",color:"#ef4444",border:"1px solid rgba(239,68,68,0.3)",borderRadius:8,cursor:"pointer"}}>
                      <span aria-hidden="true">🗑</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>}

      </div>}

    </div>
    {scheduleOpen && (
      <ScheduleStoriesDialog
        open={scheduleOpen}
        onClose={()=>setScheduleOpen(false)}
        stories={scheduleItems||[]}
      />
    )}
  </div>;
}
