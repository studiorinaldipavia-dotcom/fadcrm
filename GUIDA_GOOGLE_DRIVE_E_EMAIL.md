# Guida passo per passo: Google Drive ed email privacy col tuo dominio (gratis)

Due cose da collegare, indipendenti tra loro:

| Cosa | A cosa serve nel CRM | Costo |
|---|---|---|
| **A. Google Drive** | Salva i PDF delle informative privacy firmate nella cartella CLIENTI | 0 € |
| **B. Email col tuo dominio** | Invia al cliente il link della privacy da `privacy@fad.it` (o `info@privacy-sicura.it`) | 0 € per 100–200 email al mese |

Tutte le "chiavi" si incollano su **Netlify → Site configuration → Environment variables**. Dopo ogni modifica alle variabili: **Deploys → Trigger deploy → Deploy site**.

> **Importante: non serve una "chiave API" semplice di Google.** Per Drive il CRM usa il collegamento con l'account Google aziendale (OAuth): si ottengono tre valori (ID client, segreto client, refresh token). Qui sotto c'è come averli.
> Non incollare mai queste chiavi in chat, email o nel codice: solo in Netlify.

Tempo stimato: Drive 20–30 minuti; email 30–60 minuti (l'attesa maggiore è la propagazione dei DNS, da pochi minuti a qualche ora).

---

# PARTE A — Collegare Google Drive

## A1. Prepara la cartella CLIENTI su Drive
1. Accedi a **drive.google.com** con l'account Google che userà il CRM (es. `amministrazione@fad.it` se hai Google Workspace, oppure un Gmail aziendale dedicato).
2. **Nuovo → Nuova cartella** → chiamala `CLIENTI`.
3. Aprila: nell'indirizzo del browser trovi `https://drive.google.com/drive/folders/1AbCdEf...`. Il testo **dopo `folders/`** è l'**ID cartella**. Copialo e tienilo da parte: sarà `GOOGLE_DRIVE_FOLDER_ID`.

## A2. Crea il progetto su Google Cloud e attiva Drive
1. Vai su **console.cloud.google.com** con lo **stesso account** di prima.
2. In alto, menu dei progetti → **Nuovo progetto** → nome `FAD LeadHub` → **Crea**. Assicurati che sia selezionato.
3. Menu ☰ → **API e servizi → Libreria**.
4. Cerca **Google Drive API** → **Abilita**.
5. (Solo se userai Gmail per le email, vedi parte B, opzione "gmail") cerca anche **Gmail API** → **Abilita**.
6. Non serve attivare la fatturazione: l'uso del CRM resta nei limiti gratuiti.

## A3. Schermata di consenso OAuth ("Google Auth Platform")
Menu ☰ → **API e servizi → Schermata consenso OAuth** (oppure **Google Auth Platform**). Se te lo chiede, premi **Inizia**.
1. **Nome app**: `FAD LeadHub`. **Email di assistenza**: la tua. Avanti.
2. **Tipo di utenti (Pubblico)**:
   - **Interno** → se l'account è Google Workspace (es. `@fad.it`). Non scade e non serve verifica. **È la scelta migliore se hai Workspace.**
   - **Esterno** → se è un normale Gmail.
3. Email di contatto → conferma e crea.
4. **Solo se hai scelto "Esterno"**:
   - **Pubblico → Utenti di prova → Aggiungi** il tuo indirizzo Gmail.
   - Poi nella stessa pagina premi **Pubblica app** (stato **"In produzione"**).
   - ⚠️ Se l'app resta **"In test"**, il collegamento **scade dopo 7 giorni** e il CRM smette di salvare su Drive. È l'errore più frequente.

## A4. Crea le credenziali (ID client e segreto)
1. Menu ☰ → **API e servizi → Credenziali** (oppure Google Auth Platform → **Client**).
2. **Crea credenziali → ID client OAuth** (o **Crea client**).
3. Tipo di applicazione: **Applicazione web**. Nome: `CRM Netlify`.
4. **URI di reindirizzamento autorizzati → Aggiungi URI**, scrivi esattamente:
   `https://developers.google.com/oauthplayground`
5. **Crea**. Compaiono **ID client** (finisce con `.apps.googleusercontent.com`) e **Segreto client** (inizia con `GOCSPX-`).
   Copiali subito in un file privato: il segreto potrebbe non essere più mostrato per intero.

## A5. Ottieni il Refresh token (OAuth Playground)
1. Apri **developers.google.com/oauthplayground**.
2. Ingranaggio ⚙️ in alto a destra → spunta **Use your own OAuth credentials** → incolla **ID client** e **Segreto client**. Controlla che **Access type** sia **Offline**. Chiudi.
3. **Passo 1** (colonna di sinistra): nel campo in basso "Input your own scopes" scrivi:
   - solo Drive: `https://www.googleapis.com/auth/drive`
   - Drive + Gmail (solo se userai Gmail per le email): `https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/gmail.send`
4. **Authorize APIs** → scegli l'account aziendale → se compare "App non verificata": **Avanzate → Vai a FAD LeadHub (non sicura)** → **Consenti** tutte le richieste.
5. **Passo 2**: **Exchange authorization code for tokens**.
6. Copia il **Refresh token** (inizia con `1//`). Sarà `GOOGLE_REFRESH_TOKEN`.

## A6. Inserisci i valori su Netlify
**Site configuration → Environment variables → Add a variable**, una per riga:

| Nome | Valore |
|---|---|
| `GOOGLE_CLIENT_ID` | l'ID client (…apps.googleusercontent.com) |
| `GOOGLE_CLIENT_SECRET` | il segreto (GOCSPX-…) — spunta "Contains secret values" |
| `GOOGLE_REFRESH_TOKEN` | il refresh token (1//…) — spunta "Contains secret values" |
| `GOOGLE_DRIVE_FOLDER_ID` | l'ID della cartella CLIENTI |

Poi **Deploys → Trigger deploy → Deploy site** e attendi "Published".

## A7. Verifica
1. Nel CRM (come amministratore): **Impostazioni → Google Drive → Verifica collegamento**. Deve dire che la cartella è raggiungibile e mostrare il nome `CLIENTI`.
2. Prova vera: apri un cliente di prova e carica un PDF (o invia/firma un'informativa privacy). Su Drive deve comparire `CLIENTI/Nome Cognome/…`.

## A8. Se qualcosa non funziona
| Messaggio / sintomo | Causa e rimedio |
|---|---|
| `invalid_grant` o "Google non risponde con queste credenziali" dopo qualche giorno | L'app OAuth era "In test": **pubblicala** (A3) e rigenera il refresh token (A5). |
| `Google Drive API has not been used…` / 403 | Non hai abilitato la Drive API nel progetto giusto (A2). |
| Verifica dice "L'ID indicato non è una cartella" / 404 | `GOOGLE_DRIVE_FOLDER_ID` sbagliato: copia solo il testo dopo `folders/`, senza `?usp=…`. |
| Cartella raggiungibile ma non salva | Il token è di un altro account rispetto a quello proprietario della cartella: rifai A5 con l'account giusto. |
| Dopo aver cambiato la password Google non va più | Rigenera il refresh token (A5) e aggiornalo su Netlify. |
| Hai incollato le variabili ma non cambia nulla | Manca il nuovo deploy (A6). |

## A9. Alternativa: account di servizio (sconsigliata)
Il CRM supporta anche `GOOGLE_CLIENT_EMAIL` + `GOOGLE_PRIVATE_KEY` (account di servizio). Funziona bene solo con un **Drive condiviso** di Google Workspace; con un Drive personale gli account di servizio **non hanno spazio di archiviazione** e il caricamento dei PDF fallisce. Per questo la procedura sopra (OAuth) è quella consigliata.

---

# PARTE B — Email privacy da `privacy@fad.it` (o `info@privacy-sicura.it`), gratis

## B1. Come funziona (3 pezzi diversi)
1. **Invio**: chi spedisce materialmente l'email al cliente. Il CRM la affida a un servizio di invio gratuito che usa il **tuo dominio** come mittente.
2. **Autenticazione**: tre record DNS (SPF, DKIM, DMARC) che dimostrano ai provider (Gmail, Outlook…) che l'email arriva davvero dal tuo dominio. Senza, finisce in spam.
3. **Risposte**: se il cliente risponde a `privacy@…`, la risposta deve arrivare a una casella che leggi. Si risolve gratis con un inoltro.

> Una vera casella `privacy@fad.it` con login (come Gmail) è **a pagamento** (es. Google Workspace). Per **inviare** il link privacy non serve: basta un servizio di invio autenticato + un inoltro per le risposte. È la soluzione gratuita qui descritta.

## B2. Quale servizio di invio usare (limiti verificati a ottobre 2026: ricontrolla sul sito prima di iniziare)
| Servizio | Gratis | Limite | Pro | Contro |
|---|---|---|---|---|
| **Resend** (consigliato) | sì | 3.000 email/mese, max **100 al giorno**, **1 dominio** | Nessuna scritta del fornitore nell'email, configurazione semplice | 1 solo dominio; se un giorno superi 100 invii, si blocca fino al giorno dopo |
| **Brevo** | sì | **300 al giorno** (circa 9.000/mese) | Limite più alto | Può aggiungere un piccolo marchio Brevo nel piè di pagina sul piano gratuito; autenticazione DNS obbligatoria |
| Gmail (account Google) | sì | ~500/giorno | Nessun DNS da fare | Il mittente è l'account Google, **non** `privacy@fad.it` |

Con **100–200 email al mese** sei ampiamente sotto qualsiasi limite. Il CRM sceglie da solo il servizio in base alla chiave presente (o con `MAIL_PROVIDER`).

## B3. Scegli indirizzo e dominio
- Hai due domini: scegline **uno** come mittente (consigliato: `privacy@fad.it`, è il nome dell'azienda e il cliente si fida di più). Con Resend gratuito è 1 dominio.
- L'indirizzo mittente è libero: `privacy@`, `info@`, `noreply@`… non serve crearlo come casella per poter inviare. Conta solo che il **dominio** sia verificato.
- L'altro dominio (`privacy-sicura.it`) puoi tenerlo per un secondo momento (Brevo/Resend a pagamento) o farlo reindirizzare al sito.

## B4. Procedura con Resend (consigliata)
1. Crea l'account su **resend.com** (gratuito, senza carta).
2. **Domains → Add Domain** → scrivi `fad.it` → regione **EU (Irlanda)** → **Add**.
3. Resend mostra una tabella di **record DNS** (di solito: un TXT per DKIM, un MX e un TXT per SPF sul sotto-dominio `send`). **Lasciala aperta.**
4. Vai nel pannello DNS di dove hai comprato il dominio (Aruba, Register.it, GoDaddy, Cloudflare…): cerca **"Gestione DNS" / "Zona DNS"** e aggiungi **esattamente** ogni record: tipo, nome (host) e valore.
   - Se il pannello aggiunge già `.fad.it` al nome, scrivi solo la parte prima (es. `resend._domainkey`).
   - Non cancellare i record che esistono già (sito, posta). Aggiungi soltanto.
5. Torna su Resend → **Verify DNS Records**. Può servire da 5 minuti a qualche ora. Stato finale: **Verified** (verde).
6. **API Keys → Create API Key** → nome `CRM`, permesso **Sending access** (solo invio), dominio `fad.it` → **Add** → copia la chiave (inizia con `re_`, si vede una volta sola).
7. Su **Netlify → Environment variables** aggiungi:

| Nome | Valore |
|---|---|
| `MAIL_PROVIDER` | `resend` |
| `RESEND_API_KEY` | la chiave `re_…` (secret) |
| `MAIL_FROM_ADDRESS` | `privacy@fad.it` |
| `MAIL_FROM_NAME` | `F.A.D. SRL` |
| `MAIL_REPLY_TO` | l'indirizzo che legge le risposte (es. il tuo Gmail, oppure `privacy@fad.it` se hai fatto B7) |
| `SITE_URL` | l'indirizzo del CRM, es. `https://leadhub.fad.it` (serve per il link nella mail) |

8. **Deploy site** (come in A6).

## B5. Alternativa con Brevo (se ti serve il limite da 300 al giorno)
1. Crea l'account su **brevo.com** (piano gratuito).
2. **Senders, domains & dedicated IPs → Domains → Add a domain** → `fad.it`.
3. Brevo mostra i record DNS (codice di verifica TXT, **DKIM**, e consiglia **DMARC**): aggiungili come in B4.4 → **Authenticate**.
4. **Senders → Add a sender**: `privacy@fad.it`, nome `F.A.D. SRL`.
5. Menu del profilo → **SMTP & API → API Keys → Generate a new API key** (la chiave **API**, non la "SMTP key") → copia (`xkeysib-…`).
6. Netlify: `MAIL_PROVIDER` = `brevo`, `BREVO_API_KEY`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `MAIL_REPLY_TO`, `SITE_URL` → **Deploy site**.
7. Se i destinatari vedono un mittente tipo `brevosend.com`, l'autenticazione del dominio non è ancora completa: ricontrolla i record.

## B6. Regole DNS da non sbagliare
- **Un solo record SPF per dominio** (`v=spf1 …`). Se ne esiste già uno, **non aggiungerne un secondo**: unisci i `include:` nello stesso record. Resend usa un sotto-dominio dedicato, quindi di solito non crea conflitti.
- **DMARC** (consigliato). Aggiungi un TXT con nome `_dmarc` e valore:
  `v=DMARC1; p=none; rua=mailto:privacy@fad.it`
  (`p=none` = solo monitoraggio, nessun rischio. Un solo record DMARC per dominio.)
- Dopo l'inserimento i DNS possono impiegare da pochi minuti a 24 ore.

## B7. Ricevere le risposte a `privacy@fad.it` (gratis)
Scegli **una** strada:

**Strada 1 — Più semplice: `MAIL_REPLY_TO`.**
Metti in `MAIL_REPLY_TO` un indirizzo che già leggi (es. il tuo Gmail). Quando il cliente preme "Rispondi", la risposta arriva lì. Nessun DNS in più.

**Strada 2 — Inoltro con Cloudflare Email Routing (gratis).**
1. Crea un account gratuito su **cloudflare.com** → **Add a site** → `fad.it` → piano **Free**.
2. Cloudflare ti dà due *nameserver*: nel pannello del registrar del dominio sostituisci i nameserver con i loro. ⚠️ Prima di confermare, verifica che Cloudflare abbia importato **tutti** i record esistenti (sito, email, ecc.): quelli mancanti smetterebbero di funzionare.
3. In Cloudflare: **Email → Email Routing → Enable** → **Routes → Create address** → `privacy@fad.it` → **Destination**: il tuo Gmail → conferma la mail di verifica.
4. Ora tutto ciò che arriva a `privacy@fad.it` finisce nel tuo Gmail. Metti `MAIL_REPLY_TO` = `privacy@fad.it`.
5. (Se il DNS è già gestito da un registrar che offre l'inoltro email gratuito, puoi usare quello e saltare Cloudflare.)

**Facoltativo — Rispondere dal tuo Gmail "come" privacy@fad.it:** Gmail → Impostazioni → **Account** → **Invia messaggio come** → **Aggiungi un altro indirizzo**, usando come server SMTP quello del servizio scelto (Resend: `smtp.resend.com`, utente `resend`, password = API key; Brevo: `smtp-relay.brevo.com`, porta 587, utente e *SMTP key* mostrati in Brevo). Controlla i dati esatti nella documentazione del servizio.

## B8. Prova finale
1. Nel CRM crea un cliente di prova con **la tua email**, codice fiscale e telefono.
2. Apri il cliente → **Invia informativa privacy** → **Email**.
3. Controlla la casella: mittente `F.A.D. SRL <privacy@fad.it>`; apri il link, scegli i consensi e **conferma** (compaiono giorno, data, ora e codice ID).
4. Se arriva in **Spam**: segnala "Non è spam" e controlla che su Resend/Brevo il dominio sia **Verified**. In Gmail: ⋮ → **Mostra originale** → devono comparire `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`.
5. Se compare "Invio email non riuscito": su Netlify → **Logs → Functions → privacy-send** c'è il motivo.

## B9. Errori tipici
| Sintomo | Rimedio |
|---|---|
| "L'invio email non è ancora configurato" | Mancano `MAIL_FROM_ADDRESS` o la chiave del servizio, oppure non hai rifatto il **Deploy**. |
| Rifiutato 403 / "domain is not verified" | Il dominio non è ancora **Verified**: controlla i record DNS (B4.4–B4.5). |
| Rifiutato 422 / "from address" | `MAIL_FROM_ADDRESS` deve usare **esattamente** il dominio verificato (`…@fad.it`). |
| Rifiutato 429 / limite giornaliero | Hai superato 100 invii nel giorno (Resend gratis): riprova domani, oppure passa a Brevo (300/giorno). |
| Va sempre in spam | Aggiungi DMARC (B6), verifica SPF/DKIM (B8.4), evita di inviare a molti indirizzi nuovi tutti insieme il primo giorno. |
| Le risposte dei clienti non arrivano | Controlla `MAIL_REPLY_TO` e, se usi l'inoltro, che l'indirizzo di destinazione sia verificato. |

## B10. Costi e limiti in sintesi
- **100–200 email/mese**: 0 € con Resend (3.000/mese, 100/giorno) o Brevo (300/giorno).
- Se in futuro superi i limiti: Resend a pagamento parte da circa 20 $/mese; Brevo da circa 9 $/mese. I prezzi cambiano: controlla i siti.
- Il dominio ha il suo costo annuale al registrar (già lo possiedi); i record DNS non costano.

## B11. Nota sulla privacy
Il mittente deve essere riconoscibile (nome azienda + dominio reale) e l'email deve contenere il link all'informativa: il CRM lo fa già. Per eventuali dubbi su consensi e conservazione dei dati confrontati con il tuo consulente privacy: questa guida è tecnica, non è una consulenza legale.

---

## Riepilogo variabili Netlify

| Nome | Obbligatoria per | Esempio |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Drive | `123…apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Drive | `GOCSPX-…` |
| `GOOGLE_REFRESH_TOKEN` | Drive | `1//0g…` |
| `GOOGLE_DRIVE_FOLDER_ID` | Drive | `1AbCdEf…` |
| `MAIL_PROVIDER` | Email | `resend` / `brevo` / `gmail` |
| `RESEND_API_KEY` o `BREVO_API_KEY` | Email | `re_…` / `xkeysib-…` |
| `MAIL_FROM_ADDRESS` | Email | `privacy@fad.it` |
| `MAIL_FROM_NAME` | facoltativa | `F.A.D. SRL` |
| `MAIL_REPLY_TO` | facoltativa (consigliata) | `privacy@fad.it` |
| `SITE_URL` | link nelle email | `https://leadhub.fad.it` |
