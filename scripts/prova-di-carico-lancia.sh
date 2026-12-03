#!/usr/bin/env bash
# Prova di carico pronta da lanciare (note revisione v4, riga 1 «Tenuta sotto
# sforzo»; v5, sezione 8: prova a 30 storie prima di alzare il cursore oltre 18).
#
# ATTENZIONE: chiama le generazioni in PRODUZIONE e spende crediti (Gemini).
# Si lancia SOLO con l'ok di Attilio. Mentre gira, tenere aperto Supabase →
# Observability → Database (memoria, connessioni, swap del server Small).
#
# Cosa fa, in ordine:
#   1. 10 letture del database senza carico (la base);
#   2. 3 post-carosello insieme sul brand di prova (generate-content);
#   3. un minuto di pausa;
#   4. 30 storie insieme: 5 chiamate da 6 storie (generate-stories).
# Mentre gira, lo script legge il database ogni 2 secondi e scrive i tempi.
# L'esito va anche in un file: esiti-prova-di-carico/AAAAMMGG-HHMM.txt
#
# Uso, dalla cartella del progetto:
#   PROVA_BRAND=<id del brand di prova> bash scripts/prova-di-carico-lancia.sh
# Email e password dell'account che possiede il brand le chiede lo script e
# non le stampa (oppure: PROVA_TOKEN=<access token> già valido).

set -euo pipefail
cd "$(dirname "$0")/.."

CLIENT=src/integrations/supabase/client.ts
SUPABASE_URL=$(sed -n 's/^const SUPABASE_URL = "\(.*\)";/\1/p' "$CLIENT")
SUPABASE_ANON_KEY=$(sed -n 's/^const SUPABASE_PUBLISHABLE_KEY = "\(.*\)";/\1/p' "$CLIENT")
export SUPABASE_URL SUPABASE_ANON_KEY
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "Non trovo indirizzo e chiave pubblica in $CLIENT." >&2
  exit 1
fi

if [ -z "${PROVA_BRAND:-}" ]; then
  echo "Manca il brand di prova: PROVA_BRAND=<id> bash scripts/prova-di-carico-lancia.sh" >&2
  exit 1
fi

echo "Prova di carico in PRODUZIONE ($SUPABASE_URL), brand $PROVA_BRAND."
echo "Chiama Gemini e spende crediti: 3 post-carosello e 30 storie."
read -r -p "Scrivi SI per continuare: " conferma
if [ "$conferma" != "SI" ]; then
  echo "Fermata: nessuna chiamata fatta."
  exit 0
fi

if [ -z "${PROVA_TOKEN:-}" ]; then
  read -r -p "Email dell'account di prova: " PROVA_EMAIL
  read -r -s -p "Password (non si vede mentre scrivi): " PROVA_PASSWORD
  echo
  export PROVA_EMAIL PROVA_PASSWORD
fi

mkdir -p esiti-prova-di-carico
ESITO="esiti-prova-di-carico/$(date +%Y%m%d-%H%M).txt"

{
  echo "=== $(date '+%d/%m/%Y %H:%M:%S') · base, senza carico"
  node scripts/prova-di-carico.mjs --solo-letture 10 --lettura-ogni-ms 500
  echo
  echo "=== $(date '+%H:%M:%S') · 3 post-carosello insieme"
  node scripts/prova-di-carico.mjs --esegui --funzione generate-content --quante 3 --brand "$PROVA_BRAND"
  echo
  echo "=== $(date '+%H:%M:%S') · pausa di un minuto"
  sleep 60
  echo "=== $(date '+%H:%M:%S') · 30 storie insieme (5 chiamate da 6)"
  node scripts/prova-di-carico.mjs --esegui --funzione generate-stories --quante 5 --brand "$PROVA_BRAND"
  echo
  echo "=== $(date '+%H:%M:%S') · fine"
} 2>&1 | tee "$ESITO"

echo
echo "Esito salvato in $ESITO"
echo "Dopo la prova: guardare in Observability il picco di memoria e lo swap,"
echo "e cancellare (con l'ok di Attilio) le righe del brand di prova create adesso."
