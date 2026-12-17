# FAD LeadHub – progetto completo aggiornato

## Migrazioni da eseguire su Neon (nell'ordine)
1. `database/17_migrazione_cte_prodotti.sql` – CTE dei prodotti
2. `database/18_migrazione_sicurezza.sql` – 2FA, dispositivi, limiti (PRIMA di pubblicare il codice)
3. `database/20_indice_report_performance.sql` – indice per il report performance
4. `database/19_recupero_lead_da_calendario.sql` – SOLO se devi recuperare i lead anonimizzati (leggi le istruzioni nel file)
5. `database/diagnostica_agenda_lead.sql` – solo letture, per capire i problemi dell'Agenda lead

## Variabili d'ambiente nuove (Netlify) – vedi `.env.example`
`MFA_REQUIRED`, `MFA_ENCRYPTION_KEY`, `AGENCY_NAME`, `REPORT_DIGITAL_FROM_EMAIL` (tutte facoltative).

## Novità rispetto allo zip originale
- Privacy: bottone «Privacy» (Privaclick) che segna l'informativa come firmata; niente più invio né caricamento PDF
- CTE dei prodotti gestite dall'amministratore e visibili in dashboard
- Sicurezza: 2FA, riconferma password, regole password, log accessi, limiti richieste (vedi `GUIDA_SICUREZZA.md`)
- Call Mode: contatti a gruppi di 3, passaggio istantaneo, selettore telefono/VoIP per agente, errori di salvataggio sempre visibili
- Agenda lead: pulsante «Riprogramma»
- Liste: «Scarica lista pulita» (toglie solo inesistenti e trasferiti), niente più anonimizzazione
- Risparmio crediti Netlify: campanella ogni 3 minuti, promemoria programmati solo lun–sab 6–21
- Report completo di Performance (PDF / CSV / JSON)
- Sezione Google Drive tolta dalle Impostazioni

## File eliminati rispetto all'originale
`netlify/functions/leads-purge.ts` e `netlify/functions/privacy-upload.ts`.
