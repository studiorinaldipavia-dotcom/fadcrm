# FAD LeadHub

LeadHub (lead di telemarketing Luce / Gas / Telefonia) ora è una parte del CRM: stesso login, stessi ruoli, stessa grafica e stesso database Neon.

## 1. Cosa fare per attivarlo (3 passi)

1. **Database (Neon)** – SQL Editor → esegui in ordine `database/07_migrazione_leadhub.sql`, `database/08_migrazione_leadhub_modifiche.sql` e `database/09_migrazione_leadhub_via_gestore.sql` `database/10_migrazione_ruoli_orari_condivisioni.sql` e `database/11_migrazione_performance_notifiche.sql` (una volta sola; rieseguibili senza danni). La 08 aggiunge civico, codice fiscale e il permesso **customers.delete**.
2. **Pubblicazione** – carica lo zip come sempre su Netlify. Il build installa da solo la nuova libreria `read-excel-file` (serve per i file `.xlsx`). Nessuna nuova variabile d'ambiente.
3. **Permessi** – nessuna azione se usi i ruoli standard:

| Ruolo | Call Mode + Agenda lead (`leads.work`) | Pannello LeadHub (`leads.manage`) |
|---|---|---|
| Agente, Trainer | sì | no |
| Manager | sì | sì |
| Amministratore | sì | sì |
| Segreteria | no | no |

Per cambiare i permessi di una persona: **Agenti & permessi** → apri la persona → permessi (compaiono le due voci nuove "LeadHub: …").

## 2. Dove si trova nel menu

- **Call Mode** (agenti): un contatto alla volta, pulsanti grandi in basso.
- **Agenda lead** (agenti): appuntamenti del giorno in ordine di orario, con mappe ed esito finale.
- **LeadHub** (amministrazione): 4 schede – *Liste e upload*, *Assegnazione*, *Control Room*, *Report e pulizia*.

## 3. Flusso di lavoro

1. **Admin carica la lista** (CSV o Excel). Il sistema indovina le colonne dai titoli; si possono correggere prima di importare. Doppioni (stesso telefono nella lista) e righe senza telefono valido vengono scartati e conteggiati.
2. **Assegnazione**: filtro per lista / città / settore, poi *Equa (round-robin)* tra gli agenti scelti oppure *Manuale* a un agente con quantità. "Riprendi non lavorati" restituisce al pool i contatti non ancora chiamati.
3. **Agente (mattina 09:00–13:00, Call Mode)**: "Chiama ora" apre il telefono (`tel:`); poi un tocco su:
   - *Appuntamento* → sceglie data/ora → crea anche l'evento nel **Calendario** del CRM;
   - *Da ricontattare* → torna in coda dopo circa 1 ora;
   - *Non interessato* → chiuso;
   - *Segreteria* → riprova dopo circa 1 ora (massimo 3 tentativi).
   Nome, telefono, indirizzo e città si correggono con un tocco sul campo; "Numero inesistente / sbagliato" toglie il contatto dalla coda. Dopo ogni esito compare "Annulla" per 8 secondi.
4. **Agenda (dalle 14:00)**: pulsante "Portami lì" (Apple Maps su iPhone/iPad, Google Maps altrove) e esito finale:
   - *Contratto chiuso* → il contatto diventa **Cliente** nel CRM (assegnato all'agente, prodotto già indicato) e compare "Apri scheda cliente";
   - *Annullato* → l'evento nel Calendario viene marcato "Annullato".
5. **Admin – Control Room**: si aggiorna ogni 10 secondi: chiamate, appuntamenti, contratti chiusi, conversione e ultima attività per agente.
6. **Admin – Report e pulizia**: elenco di cosa hanno corretto/segnalato gli agenti (valore originale → corretto), export CSV dei dati puliti, eliminazione dei numeri errati, pulizia della lista.

## 4. Privacy e pulizia automatica (GDPR)

- Ogni lista è una sessione. Con **Chiudi sessione** parte il conto alla rovescia di **24 ore**; poi nomi, telefoni, indirizzi, città e note vengono **anonimizzati** (restano solo esito, settore e date per le statistiche).
- Lo fa ogni ora la funzione programmata `leads-purge` (attiva sul sito pubblicato). In più il pannello admin esegue la pulizia quando lo apri.
- Gli appuntamenti futuri ancora in attesa non vengono anonimizzati finché non passano.
- "Ripulisci ora" anonimizza subito; "Elimina" cancella la lista del tutto.
- Un agente non scarica mai l'elenco: il server gli restituisce **un solo lead alla volta** e solo quelli assegnati a lui (controllo lato server, non nell'app).
- I clienti creati da "Contratto chiuso" entrano nel CRM e **non** vengono anonimizzati (sono clienti reali).

## 5. Verifiche consigliate dopo la pubblicazione

1. Admin: carica un CSV di prova con 6 righe → assegna in modo equa a 2 agenti.
2. Agente A (telefono): Call Mode mostra solo i suoi lead; prova i 4 esiti e "Annulla".
3. Agente A: correggi un indirizzo e segna un numero errato → Admin, scheda Report: compaiono con valori originali.
4. Fissa un appuntamento → compare in Agenda lead **e** nel Calendario.
5. Agenda: "Contratto chiuso" → il cliente è nella pagina Clienti.
6. Admin: Control Room mostra i numeri; chiudi la sessione e verifica "pulizia tra 23h 59m".
7. Agente B non deve vedere nulla dei lead di A (nemmeno provando a cambiare indirizzi nel browser).


## 6. Novità della seconda versione

- **Logo** FAD in menu, login e pagina di firma.
- **Elimina cliente** (scheda cliente → "Elimina cliente"): serve il permesso `customers.delete` (di base solo Amministratore; assegnabile da Agenti & permessi). Si conferma scrivendo nome e cognome; cancella contratti, documenti, note, storico, appuntamenti e i file su Drive.
- **Agenda lead**: aggiungi, modifica o elimina un appuntamento a mano; "Salva in rubrica" scarica la scheda contatto (.vcf); compaiono anche i **richiami**. Eliminando un appuntamento preso da lista, il contatto torna "da chiamare".
- **Call Mode**: contatori Da chiamare / Contatti (appuntamenti + non interessati) / Chiamati / App; ricerca per numero o ultime cifre (lente in alto); campi Codice fiscale, Tipologia, Via e Civico; layout compatto su smartphone; menu laterale ora sopra la barra esiti.
- **Segreteria/NR** manda il contatto a fine lista (max 3 tentativi). **Da ricontattare** chiede "Fra un'ora" oppure giorno e ora, e lo inserisce in Agenda lead e Calendario.
- Giorno e ora si scelgono con un selettore proprio (non più quello nativo del telefono, che usciva tagliato).
- Caricamento liste: colonne **Via** e **Civico** separate.

## 7. Terza versione

- **Performance**: trainer e manager possono inserire i numeri (presi, visti, chiusi…) per sé e per altri trainer/agenti (nuovo permesso `stats.enter_others`, assegnabile da Agenti & permessi). Su smartphone il pulsante "Salva numeri" resta sempre visibile in fondo alla finestra.
- **Contatti** in Call Mode: ogni lead conta una sola volta tra appuntamento, non interessato e da richiamare.
- **Scheda Call Mode** come da wireframe: Città · Tentativo/Esito · Salta; Codice fiscale; Nome e cognome; Numero; tipo **Via** (V, VLE, VCO, PZ, PZLE) + Indirizzo + Civico; Note e Gestore. Tutto modificabile con un tocco. "Tipologia" è stata tolta.
- **Ricerca**: la barra in alto compare solo in Clienti; in Call Mode cerca tra i tuoi lead per nome o numero (anche solo ultime cifre).
- **Caricamento liste**: ora si sceglie anche la colonna di *Codice fiscale*, *Tipo via* e *Gestore*.

## 8. Quarta versione

**Esegui anche `database/10_migrazione_ruoli_orari_condivisioni.sql`** (ruoli personalizzabili, orario Call Mode, condivisioni, nuovi permessi `roles.manage` e `agents.delete`, di base solo Amministratore).

- **Condividi appuntamento** (Agenda lead → Condividi): scegli uno o più colleghi; lo vedono nella loro agenda in sola lettura con "Condiviso da …".
- **Privacy**: niente più firma col dito. Il cliente sceglie i consensi e conferma; nel PDF e nella pagina finale compaiono giorno, data, ora e **Codice ID** (PRV-XXXXXXXX), oltre all'IP.
- **Control Room**: nuova colonna *Contatti* per agente (ogni lead una sola volta).
- **Elimina profilo agente** (Agenti & permessi → scheda persona): solo con `agents.delete`, scrivendo nome e cognome. Se l'agente ha clienti o task della segreteria collegati non si cancella (per non perdere lo storico): va messo "Sospeso" oppure si riassegnano prima i suoi clienti.
- **Orario Call Mode**: di base 09:00–15:30 per tutti. Manager e amministratore scelgono la fine (13:30, 15:30 o 17:30) in LeadHub → Control Room. Fuori orario: nessun nuovo contatto, niente pulsanti Chiama/esito (bloccati anche dal server); restano ricerca e statistiche.
- **Ruoli**: Agenti & permessi → scheda *Ruoli e permessi* (solo con `roles.manage`): modifica i permessi di ogni ruolo, crea nuovi ruoli partendo da una copia (permessi), rinomina, elimina (se nessuno lo usa). Il listino di ogni ruolo si regola in Provvigioni, dove i nuovi ruoli compaiono da soli. L'amministratore ha sempre tutti i permessi.

## 9. Quinta versione (esegui anche la `11_migrazione_performance_notifiche.sql`)

**Agenda lead – nuova scheda:** nome, numero, via/città con l'icona per salvare in rubrica; sotto Note e Gestore; poi "Indicazioni Google Maps" e "Indicazioni Apple Maps"; poi gli esiti: **Contratto concluso** (grande), **Incontrato con trattativa**, **Incontrato senza trattativa**; in fondo Condividi · Modifica · Elimina. *Elimina* sparisce (e il server la blocca) quando la Call Mode è chiusa. L'esito si può correggere finché il contratto non è concluso (poi il contatto è un cliente).

**Performance automatica:** i dati arrivano da soli dalla Call Mode e dall'Agenda: Chiamate (esiti registrati), Contatti (ogni lead una volta al giorno), Appuntamenti fissati, Incontri (visti = conclusi + con + senza trattativa), Contratti conclusi. "Aggiungi numeri" (ex Inserisci numeri) ha il titolo **Zona/Network** e permette di aggiungere contatti, fissati, con/senza trattativa, conclusi e pacchi: si **sommano** agli automatici; la finestra mostra anche quanto è già stato raccolto da solo. Il promemoria "inserisci i numeri di ieri" è stato tolto dalla Dashboard.

**Criticità e formazione:** ogni agente vede il confronto con la media degli ALTRI agenti nel periodo (senza vedere i dati dei singoli colleghi): pochi contatti = parli con poche persone; poche chiamate = chiami poco; pochi appuntamenti sui contatti; appuntamenti poco realizzati; molti incontri ma pochi contratti = problema in vendita; troppi incontri senza trattativa; trattative che non si chiudono. Ogni voce indica l'area di formazione. Chi vede tutta la performance li vede per ogni agente. Servono almeno altri 2 agenti con dati nel periodo.

**Notifiche (campanella in alto, per tutti):** appuntamenti condivisi con te; promemoria del calendario 1 giorno prima e 2 ore prima (anche per gli appuntamenti lead condivisi); task della segreteria (assegnate a te, in scadenza, completate). per la segreteria "nuovo contratto da verificare"; per gli agenti l'esito OK/KO/di nuovo in verifica con il motivo. Un tocco apre la sezione giusta. Con "Attiva gli avvisi sul dispositivo" il browser mostra anche un avviso quando l'app è aperta in secondo piano. Le notifiche push ad app chiusa richiederebbero un servizio dedicato e non sono incluse.

## 10. Annullato / non visto = pacco (esegui `database/12_migrazione_pacchi_automatici.sql`)

Nella scheda Agenda lead c'è il quarto esito **Annullato / non visto (pacco)**. Conta da solo nei **Pacchi** della Performance (si somma ai pacchi inseriti a mano), l'evento in Calendario diventa «Annullato · …» e, se correggi l'esito, torna normale. Non crea nessun cliente.

## 11. Sesta versione (esegui `database/13_migrazione_secondo_numero_e_agenti_cliente.sql`)

- **Agenti sul cliente**: trainer, agenti e manager (permesso `customers.add_agents`) possono aggiungere altri agenti a un cliente, dalla scheda cliente (**+ Aggiungi agente**) o dal modulo cliente. Possono solo **aggiungere**: togliere un agente resta riservato a chi può modificare tutti i clienti. Ogni aggiunta finisce nello storico del cliente.
- **Caricamento liste = anteprima Call Mode**: dopo aver scelto il file compare la scheda identica a quella della Call Mode. Sotto ogni riquadro scegli la colonna del file che lo riempie, così decidi le posizioni come le vedranno agenti e trainer. Le frecce ‹ › cambiano il contatto di esempio. Provincia e Settore (non presenti nella scheda) sono in fondo.
- **Via a testo libero**: in Call Mode (e in Agenda) non c'è più il menù a discesa ma una riga di testo. Si scrive la sigla come serve: V, VLE, STR (strada), SP (strada provinciale), SS... Le sigle note si leggono per esteso negli indirizzi, le altre restano come scritte.
- **Secondo numero**: nel caricamento liste c'è la colonna *Secondo numero*. Se è piena, in Call Mode la riga del telefono si divide a metà (primo e secondo numero) e compare il pulsante **2° numero** per chiamarlo. Se manca, l'interfaccia resta com'è e a destra del primo numero c'è il tastino **+** per aggiungerlo. Il secondo numero si vede e si modifica anche in Agenda, si salva in rubrica e vale nella ricerca.

## 11. Inesistente e Trasferito / persona sbagliata (esegui `database/14_migrazione_trasferito_persona_sbagliata.sql`)

In Call Mode il vecchio link è diviso in due pulsanti:
- **Inesistente**: il numero non esiste. Esce dalla lista, **non** conta come contatto.
- **Trasferito / persona sbagliata**: hai parlato con qualcuno ma non è la persona giusta. Esce dalla lista e **conta come contatto** (in Call Mode, Control Room e Performance).

Entrambi finiscono in LeadHub → Report e pulizia, dove "Elimina inesistenti e trasferiti" li toglie dal database. I contatti già contati restano nelle statistiche anche dopo l'eliminazione. Il tasto Annulla (3 minuti) funziona come per gli altri esiti.

## 12. Segreteria giornaliera, assegnati del giorno, promemoria (nessuna nuova migrazione)

- **Segreteria/NR**: il contatto ricompare da richiamare **solo nella stessa giornata** (fine lista, max 3 tentativi). Il giorno dopo sparisce dalla coda e dai contatori. Restano per il giorno dopo solo i **Da ricontattare** (con il loro orario).
- **Assegnati del giorno** (Control Room): si azzerano ogni giorno = lead ancora da fare + lead lavorati oggi; la barra di avanzamento si basa su questo numero.
- **Trasferito / persona sbagliata** conta come **contatto** in Call Mode, Control Room e Performance (serve aver eseguito la migrazione 14).
- **Promemoria**: se un appuntamento viene preso nella stessa giornata per il giorno dopo, **non** parte il promemoria "Domani"; resta quello "Tra poco" (2 ore prima). I promemoria "Domani" già creati e non letti per appuntamenti presi in giornata vengono rimossi.

## 13. Classifica, esiti dei richiami, esito dato da un collega (esegui `database/15_migrazione_classifica_esiti_richiami.sql`)

- **Conteggi Control Room**: "Trattati" = lead esitati oggi (uno per lead); "Assegnati del giorno" = da fare + esitati oggi, senza doppi conteggi; barra = trattati/assegnati.
- **Scarica per esito** (Report e pulizia): scegli l'esito (es. Segreteria/NR) e scarica il CSV di una lista o di tutte.
- **Agenda lead**: l'appuntamento esitato si riduce a esito, nome, numero e indirizzo; la «v» a destra apre gli esiti modificabili. Se l'esito è dato da un collega compare «Esitato da …» e i numeri (Performance, cliente) vanno a chi ha creato l'appuntamento.
- **Richiami in Agenda**: Contratto fatto, Appuntamento (scelta data/ora), Annullato / pacco, Chiamato senza trattativa. Questi esiti **non** entrano in Performance.
- **Media appuntamenti di oggi** (appuntamenti fissati ÷ agenti che hanno chiamato): in Dashboard e Control Room per chi ha il permesso `stats.leaderboard` (trainer, manager, amministratore).
- **Classifica obiettivi** (Performance, stesso permesso): giornaliera e settimanale (lunedì–oggi) con più contratti e percentuale di chiusura più alta (contratti ÷ incontri).
- **Ricerca in Call Mode**: trova i contatti da chiamare e i lavorati dell'ultima settimana; i più vecchi spariscono dalla ricerca ma restano nelle liste scaricabili.

## 14. Condivisi a destra, filtro per città in Call Mode (nessuna nuova migrazione)

- **Agenda lead**: gli appuntamenti e i richiami **condivisi con te** hanno la barra colorata a **destra** (i tuoi l'hanno a sinistra).
- **Call Mode → Città** (sopra «da chiamare»): elenco delle città dei contatti da chiamare con quanti per città. Puoi scegliere una o più città: vedi e chiami solo quelle e i contatori si adattano. Finiti i nuovi contatti di quelle città, richiami anche le loro **segreterie di oggi** (e i richiami scaduti). «Mostra tutte» azzera il filtro; la scelta si ricorda anche chiudendo l'app.
- Se cambi la città di un contatto durante la chiamata, finisce nel foglio «Aggiunti manualmente – [Città]».


## Segreteria (task)

La Segreteria non verifica più contratti: gestisce solo le task.

- **KO da recuperare**: la segreteria sceglie un cliente già fatto, l'agente collegato e scrive il motivo del KO. L'agente richiama il cliente e chiude con *Recuperato* oppure *Non recuperabile* (con nota obbligatoria).
- **Task manuali**: la segreteria scrive cosa deve fare l'agente (con scadenza facoltativa). L'agente la chiude con *Fatto*.
- L'agente riceve una notifica per ogni task nuova e un promemoria alla scadenza; chi ha creato la task viene avvisato alla chiusura.
- Permessi: `tasks.manage` (crea, modifica, riapre, elimina: Segreteria e Amministratore) e `tasks.view_own` (vede e chiude le proprie task: Agente, Trainer, Manager).
- Contratti, provvigioni e documenti dei contratti non esistono più. Migrazione: `database/16_migrazione_fad_leadhub_task_segreteria.sql`.
