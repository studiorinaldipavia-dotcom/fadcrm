import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReportData } from "../services/api";
import { fmtDate, fmtValue } from "./reportFormat";

// PDF del report performance, creato nel browser: A4 verticale, font standard, margini 40 pt.
const W = 595.28;
const H = 841.89;
const M = 40;
const CW = W - 2 * M;

// solo caratteri latini (font standard): il resto diventa "?"
const safe = (s: string) =>
  s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

const romeStamp = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function buildPdf(report: ReportData, scopeLabel: string): Promise<Uint8Array> {
  const METRICS = report.metrics;
  const GROUPS = [...new Set(METRICS.map((m) => m.group))];
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const newPage = () => {
    page = doc.addPage([W, H]);
    y = H - M;
  };
  const ensure = (h: number) => {
    if (y - h < M + 28) newPage(); // 28 pt riservati al piè di pagina
  };
  const width = (t: string, size: number, f: PDFFont) => f.widthOfTextAtSize(t, size);
  const fit = (t: string, size: number, f: PDFFont, max: number) => {
    let s = safe(t);
    if (width(s, size, f) <= max) return s;
    while (s.length > 1 && width(`${s}.`, size, f) > max) s = s.slice(0, -1);
    return `${s}.`;
  };
  const wrap = (t: string, size: number, f: PDFFont, max: number): string[] => {
    const lines: string[] = [];
    let line = "";
    for (const word of safe(t).split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (width(next, size, f) <= max) line = next;
      else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const paragraph = (t: string, size = 8.5, f = font, gap = 3) => {
    for (const l of wrap(t, size, f, CW)) {
      ensure(size + 2);
      page.drawText(l, { x: M, y: y - size, size, font: f, color: rgb(0.2, 0.2, 0.2) });
      y -= size + 2;
    }
    y -= gap;
  };
  const heading = (t: string) => {
    ensure(30);
    y -= 8;
    page.drawText(safe(t), { x: M, y: y - 12, size: 12, font: bold, color: rgb(0.1, 0.1, 0.1) });
    y -= 20;
  };

  // tabella: prima colonna a sinistra, le altre a destra; intestazione ripetuta a ogni pagina; righe alternate
  const table = (headers: string[], rows: string[][], widths: number[]) => {
    const size = widths.length > 8 ? 7 : 8;
    const rowH = size + 7;
    const cell = (text: string, i: number, top: number, f: PDFFont) => {
      const s = fit(text, size, f, widths[i] - 6);
      const x0 = M + widths.slice(0, i).reduce((a, b) => a + b, 0);
      const x = i === 0 ? x0 + 3 : x0 + widths[i] - 3 - width(s, size, f);
      page.drawText(s, { x, y: top - size - 3, size, font: f, color: rgb(0.1, 0.1, 0.1) });
    };
    const header = () => {
      ensure(rowH * 2);
      page.drawRectangle({ x: M, y: y - rowH, width: widths.reduce((a, b) => a + b, 0), height: rowH, color: rgb(0.88, 0.88, 0.88) });
      headers.forEach((h, i) => cell(h, i, y, bold));
      y -= rowH;
    };
    header();
    rows.forEach((row, n) => {
      if (y - rowH < M + 28) {
        newPage();
        header();
      }
      if (n % 2 === 1) page.drawRectangle({ x: M, y: y - rowH, width: widths.reduce((a, b) => a + b, 0), height: rowH, color: rgb(0.965, 0.965, 0.965) });
      row.forEach((c, i) => cell(c, i, y, font));
      y -= rowH;
    });
    y -= 6;
  };

  const equal = (first: number, cols: number) => [first, ...Array(cols).fill((CW - first) / cols)];

  /* 1. Intestazione */
  page.drawText("Report performance agenzia", { x: M, y: y - 18, size: 18, font: bold, color: rgb(0.05, 0.05, 0.05) });
  y -= 28;
  page.drawText(fit(report.agency, 12, font, CW), { x: M, y: y - 12, size: 12, font, color: rgb(0.2, 0.2, 0.2) });
  y -= 20;
  paragraph(
    `Periodo: dal ${fmtDate(report.period.from)} al ${fmtDate(report.period.to)} (${report.period.days} ${report.period.days === 1 ? "giorno" : "giorni"}) · generato il ${romeStamp(report.generated_at)}`,
    9,
  );
  paragraph(`Ambito: ${scopeLabel} · fuso orario Europe/Rome · schema ${report.schema} v${report.schema_version}`, 9);

  /* 2. Quattro tabelle Metrica | Totale */
  for (const g of GROUPS) {
    heading(g);
    table(
      ["Metrica", "Totale"],
      METRICS.filter((m) => m.group === g).map((m) => [m.label, fmtValue(report.totals[m.key], m.unit)]),
      [CW - 130, 130],
    );
  }

  const unitOf = (key: string) => METRICS.find((m) => m.key === key)!.unit;
  const v = (metrics: Record<string, number | null>, key: string) => fmtValue(metrics[key], unitOf(key));

  /* 3. Risultati per agente */
  heading("Risultati per agente");
  if (report.agents.length === 0) paragraph("Nessun dato nel periodo.");
  else
    table(
      ["Agente", "Chiamate", "Contatti", "Fissati", "Visti", "Conclusi", "Pacchi", "Contratti", "Clienti ch.", "T. medio", "T./appunt."],
      report.agents.map((a) => [
        a.name,
        v(a.metrics, "calls"), v(a.metrics, "contacts"), v(a.metrics, "appointments_set"), v(a.metrics, "meetings_held"),
        v(a.metrics, "closed_deals"), v(a.metrics, "no_shows"), v(a.metrics, "contracts_signed"), v(a.metrics, "customers_closed"),
        v(a.metrics, "call_time_avg_s"), v(a.metrics, "call_time_per_appointment_s"),
      ]),
      equal(95, 10),
    );

  /* 4. Percentuali per agente */
  heading("Percentuali per agente");
  if (report.agents.length === 0) paragraph("Nessun dato nel periodo.");
  else
    table(
      ["Agente", "% contatti", "% app./cont.", "% app./ch.", "% chiusura", "% pacchi", "Chiam./gg", "Chiam./app.", "Tempo totale"],
      report.agents.map((a) => [
        a.name,
        v(a.metrics, "contact_rate"), v(a.metrics, "appointment_per_contact_rate"), v(a.metrics, "appointment_per_call_rate"),
        v(a.metrics, "close_rate"), v(a.metrics, "no_show_rate"), v(a.metrics, "calls_per_day"), v(a.metrics, "calls_per_appointment"),
        v(a.metrics, "call_time_total_s"),
      ]),
      equal(82, 8),
    );

  /* 5. Andamento giorno per giorno */
  heading("Andamento giorno per giorno");
  if (report.daily.length === 0) paragraph("Nessun dato nel periodo.");
  else
    table(
      ["Data", "Chiamate", "Contatti", "Fissati", "Visti", "Conclusi", "Pacchi", "Contratti", "Clienti ch.", "Tempo chiam."],
      report.daily.map((d) => [
        fmtDate(d.date),
        v(d.metrics, "calls"), v(d.metrics, "contacts"), v(d.metrics, "appointments_set"), v(d.metrics, "meetings_held"),
        v(d.metrics, "closed_deals"), v(d.metrics, "no_shows"), v(d.metrics, "contracts_signed"), v(d.metrics, "customers_closed"),
        v(d.metrics, "call_time_total_s"),
      ]),
      [58, ...Array(8).fill(48), CW - 58 - 8 * 48],
    );

  /* 6. Contratti per prodotto */
  heading("Contratti per prodotto");
  if (report.products.length === 0) paragraph("Nessun contratto stipulato nel periodo.");
  else
    table(
      ["Prodotto", "Contratti", "Clienti ch.", "Verif. OK", "KO", "In verifica"],
      report.products.map((p) => [p.product, String(p.contracts_signed), String(p.customers_closed), String(p.contracts_verified_ok), String(p.contracts_ko), String(p.contracts_in_verification)]),
      equal(175, 5),
    );

  /* 7. Definizioni e regole di calcolo */
  heading("Definizioni e regole di calcolo");
  for (const m of METRICS) {
    ensure(28);
    page.drawText(fit(`${m.label} (${m.key})`, 8.5, bold, CW), { x: M, y: y - 9, size: 8.5, font: bold, color: rgb(0.1, 0.1, 0.1) });
    y -= 12;
    paragraph(m.description, 8, font, 2);
  }
  y -= 4;
  paragraph(
    "Regole comuni. Date e giorni sono nel fuso Europe/Rome: un evento conta nel giorno (fuso di Roma) in cui è stato registrato. " +
      "Tempo di chiamata: per ogni esito si cerca l'ultimo avvio chiamata dello stesso agente e dello stesso contatto, avvenuto prima o nello stesso istante dell'esito e non più di 30 minuti (1800 secondi) prima; " +
      "se non esiste, la chiamata non è misurata. Esiti da contatto: appuntamento, non interessato, da ricontattare, persona sbagliata. " +
      "Arrotondamenti: percentuali a 1 decimale, rapporti a 2 decimali, tempi a secondi interi (0,5 verso l'alto). Dove il divisore è zero il valore è assente (-). " +
      "Le metriche derivate del totale sono calcolate dai dati grezzi del totale, non come media degli agenti.",
    8,
  );

  /* 8. Piè di pagina su ogni pagina */
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const left = fit(`${report.agency} · Report performance · ${fmtDate(report.period.from)} - ${fmtDate(report.period.to)} · schema ${report.schema_version}`, 7.5, font, CW - 70);
    p.drawText(left, { x: M, y: M - 14, size: 7.5, font, color: rgb(0.4, 0.4, 0.4) });
    const right = `Pagina ${i + 1}`;
    p.drawText(right, { x: W - M - width(right, 7.5, font), y: M - 14, size: 7.5, font, color: rgb(0.4, 0.4, 0.4) });
  });

  return doc.save();
}
