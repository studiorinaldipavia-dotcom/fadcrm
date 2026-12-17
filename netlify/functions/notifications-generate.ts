import { schedule } from "@netlify/functions";
import { sql } from "./_shared/auth";
import { generateReminders } from "./_shared/notifications";

// Ogni 15 minuti, dal lunedi' al sabato dalle 6 alle 21 (ora italiana), prepara i promemoria per tutti
// e ripulisce le notifiche vecchie (oltre 30 giorni).
// L'orario di Netlify e' UTC: la pianificazione 4-20 UTC copre sia l'ora legale sia quella solare,
// poi il controllo qui sotto taglia gli estremi in base all'ora italiana.
export const handler = schedule("*/15 4-20 * * 1-6", async () => {
  try {
    const rome = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Rome" }));
    if (rome.getDay() === 0 || rome.getHours() < 6 || rome.getHours() > 21) return { statusCode: 200 };
    await generateReminders(null);
    await sql`DELETE FROM notifications WHERE created_at < now() - interval '30 days'`;
    return { statusCode: 200 };
  } catch (error) {
    console.error(error);
    return { statusCode: 500 };
  }
});
