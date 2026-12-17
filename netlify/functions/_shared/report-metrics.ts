// Report performance (schema "agency-performance-report" v1.0).
// Modulo PURO (nessun accesso a database o rete): catalogo delle 35 metriche, formule, JSON e CSV.
// Chiavi, formule e arrotondamenti sono quelli della specifica: non vanno rinominati ne' modificati.

export type Unit = "count" | "percent" | "seconds" | "ratio";

export type MetricDef = { key: string; label: string; group: string; unit: Unit; description: string };

const G1 = "Attività commerciale";
const G2 = "Contratti e clienti";
const G3 = "Tempi di chiamata";
const G4 = "Percentuali e rapporti";

export const METRICS: MetricDef[] = [
  { key: "calls", label: "Chiamate", group: G1, unit: "count", description: "Esiti registrati dopo una chiamata: una riga per ogni esito inserito in Call Mode." },
  { key: "contacts", label: "Contatti", group: G1, unit: "count", description: "Persone raggiunte: esito appuntamento, non interessato, da ricontattare o persona sbagliata, contate una volta per contatto e per giorno. Include i numeri inseriti a mano." },
  { key: "appointments_set", label: "Appuntamenti fissati", group: G1, unit: "count", description: "Contatti con esito appuntamento, contati una volta per contatto e per giorno. Include i numeri inseriti a mano." },
  { key: "meetings_held", label: "Incontri avvenuti (visti)", group: G1, unit: "count", description: "Appuntamenti svolti: conclusi con contratto + con trattativa + senza trattativa. Si conta nel giorno in cui l'incontro riceve l'esito." },
  { key: "meetings_with_negotiation", label: "Incontri con trattativa", group: G1, unit: "count", description: "Incontri avvenuti con una trattativa ma senza contratto." },
  { key: "meetings_without_negotiation", label: "Incontri senza trattativa", group: G1, unit: "count", description: "Incontri avvenuti senza nessuna offerta." },
  { key: "closed_deals", label: "Contratti conclusi", group: G1, unit: "count", description: "Incontri conclusi con un contratto (esito \"contratto chiuso\" sull'appuntamento)." },
  { key: "no_shows", label: "Pacchi", group: G1, unit: "count", description: "Appuntamenti annullati o non visti." },
  { key: "active_days", label: "Giorni con attività", group: G1, unit: "count", description: "Giorni con almeno un numero registrato. Per il totale: giorni del periodo in cui almeno un agente ha lavorato." },

  { key: "contracts_signed", label: "Contratti stipulati", group: G2, unit: "count", description: "Contratti registrati con data di stipula nel periodo. Un pacchetto con più prodotti conta un contratto per prodotto." },
  { key: "customers_closed", label: "Clienti chiusi", group: G2, unit: "count", description: "Clienti diversi con almeno un contratto stipulato nel periodo (un cliente con più contratti conta una volta)." },
  { key: "new_customers", label: "Nuovi clienti", group: G2, unit: "count", description: "Clienti inseriti in anagrafica nel periodo." },
  { key: "contracts_verified_ok", label: "Contratti verificati OK", group: G2, unit: "count", description: "Contratti stipulati nel periodo con verifica OK." },
  { key: "contracts_ko", label: "Contratti KO", group: G2, unit: "count", description: "Contratti stipulati nel periodo con verifica KO." },
  { key: "contracts_in_verification", label: "Contratti in verifica", group: G2, unit: "count", description: "Contratti stipulati nel periodo non ancora verificati." },
  { key: "contracts_with_iban", label: "Contratti con IBAN", group: G2, unit: "count", description: "Contratti stipulati nel periodo con pagamento tramite IBAN." },
  { key: "contracts_digital", label: "Contratti digitali", group: G2, unit: "count", description: "Contratti stipulati nel periodo in formato digitale." },

  { key: "call_time_total_s", label: "Tempo totale in chiamata", group: G3, unit: "seconds", description: "Somma dei tempi misurati: per ogni esito, secondi dall'ultimo \"Chiama ora\" dello stesso contatto. Si misurano solo le chiamate con esito entro 30 minuti dall'avvio." },
  { key: "call_time_samples", label: "Chiamate con tempo misurato", group: G3, unit: "count", description: "Chiamate per cui esiste un avvio chiamata e un esito entro 30 minuti: sono la base di tutti i tempi medi." },
  { key: "call_time_avg_s", label: "Tempo medio per chiamata", group: G3, unit: "seconds", description: "Tempo totale in chiamata diviso le chiamate con tempo misurato." },
  { key: "call_time_contact_avg_s", label: "Tempo medio per chiamata con contatto", group: G3, unit: "seconds", description: "Tempo medio delle sole chiamate in cui la persona è stata raggiunta (esiti da contatto)." },
  { key: "call_time_appointment_avg_s", label: "Tempo medio per chiamata con appuntamento", group: G3, unit: "seconds", description: "Tempo medio delle sole chiamate chiuse con esito appuntamento." },
  { key: "call_time_per_appointment_s", label: "Tempo in chiamata per appuntamento fissato", group: G3, unit: "seconds", description: "Tempo totale in chiamata diviso gli appuntamenti fissati: quanto tempo al telefono serve per ottenerne uno." },
  { key: "call_time_per_day_s", label: "Tempo in chiamata per giorno attivo", group: G3, unit: "seconds", description: "Tempo totale in chiamata diviso i giorni con attività." },

  { key: "contact_rate", label: "% contatti sulle chiamate", group: G4, unit: "percent", description: "Contatti / chiamate x 100." },
  { key: "appointment_per_contact_rate", label: "% appuntamenti sui contatti", group: G4, unit: "percent", description: "Appuntamenti fissati / contatti x 100." },
  { key: "appointment_per_call_rate", label: "% appuntamenti sulle chiamate", group: G4, unit: "percent", description: "Appuntamenti fissati / chiamate x 100." },
  { key: "meeting_per_appointment_rate", label: "% incontri sugli appuntamenti fissati", group: G4, unit: "percent", description: "Incontri avvenuti / appuntamenti fissati x 100. È un rapporto tra due conteggi dello stesso periodo, non segue lo stesso appuntamento: può superare 100." },
  { key: "close_rate", label: "% chiusura sugli incontri", group: G4, unit: "percent", description: "Contratti conclusi / incontri avvenuti x 100." },
  { key: "no_show_rate", label: "% pacchi sugli appuntamenti fissati", group: G4, unit: "percent", description: "Pacchi / appuntamenti fissati x 100. Rapporto tra conteggi dello stesso periodo." },
  { key: "iban_rate", label: "% contratti con IBAN", group: G4, unit: "percent", description: "Contratti con IBAN / contratti stipulati x 100." },
  { key: "digital_rate", label: "% contratti digitali", group: G4, unit: "percent", description: "Contratti digitali / contratti stipulati x 100." },
  { key: "calls_per_day", label: "Chiamate per giorno attivo", group: G4, unit: "ratio", description: "Chiamate / giorni con attività." },
  { key: "calls_per_appointment", label: "Chiamate per appuntamento", group: G4, unit: "ratio", description: "Chiamate / appuntamenti fissati." },
  { key: "contacts_per_appointment", label: "Contatti per appuntamento", group: G4, unit: "ratio", description: "Contatti / appuntamenti fissati." },
];

export const METRIC_KEYS = METRICS.map((m) => m.key);
export const GROUPS = [G1, G2, G3, G4];
export const CONTACT_OUTCOMES = ["appuntamento", "non_interessato", "da_ricontattare", "persona_sbagliata"] as const;
export const CALL_MAX_GAP_SECONDS = 1800;

/** Dati grezzi di un'entita' (totale, agente o giorno): da qui si calcolano tutte le 35 metriche. */
export type Raw = {
  calls: number;
  contacts: number;
  appointments_set: number;
  meetings_held: number;
  meetings_with_negotiation: number;
  meetings_without_negotiation: number;
  closed_deals: number;
  no_shows: number;
  active_days: number;
  contracts_signed: number;
  customers_closed: number;
  new_customers: number;
  contracts_verified_ok: number;
  contracts_ko: number;
  contracts_in_verification: number;
  contracts_with_iban: number;
  /** null = il dato non esiste nel CRM: la metrica resta null per tutti */
  contracts_digital: number | null;
  call_time_total_s: number;
  call_time_samples: number;
  call_time_contact_total_s: number;
  call_time_contact_n: number;
  call_time_appointment_total_s: number;
  call_time_appointment_n: number;
};

export type MetricValues = Record<string, number | null>;

/**
 * a * scale / b arrotondato (mezzo verso l'alto) a "decimals" decimali, con aritmetica sugli interi:
 * nessun errore da virgola mobile (es. 1.005). Divisore 0 => null.
 */
export function ratio(a: number, b: number, decimals: number, scale = 1): number | null {
  if (!b) return null;
  const f = 10 ** decimals;
  const num = a * scale * f;
  return Math.floor((2 * num + b) / (2 * b)) / f;
}

export function computeMetrics(raw: Raw): MetricValues {
  const digital = raw.contracts_digital;
  const v: MetricValues = {
    calls: raw.calls,
    contacts: raw.contacts,
    appointments_set: raw.appointments_set,
    meetings_held: raw.meetings_held,
    meetings_with_negotiation: raw.meetings_with_negotiation,
    meetings_without_negotiation: raw.meetings_without_negotiation,
    closed_deals: raw.closed_deals,
    no_shows: raw.no_shows,
    active_days: raw.active_days,
    contracts_signed: raw.contracts_signed,
    customers_closed: raw.customers_closed,
    new_customers: raw.new_customers,
    contracts_verified_ok: raw.contracts_verified_ok,
    contracts_ko: raw.contracts_ko,
    contracts_in_verification: raw.contracts_in_verification,
    contracts_with_iban: raw.contracts_with_iban,
    contracts_digital: digital,
    call_time_total_s: raw.call_time_total_s,
    call_time_samples: raw.call_time_samples,
    call_time_avg_s: ratio(raw.call_time_total_s, raw.call_time_samples, 0),
    call_time_contact_avg_s: ratio(raw.call_time_contact_total_s, raw.call_time_contact_n, 0),
    call_time_appointment_avg_s: ratio(raw.call_time_appointment_total_s, raw.call_time_appointment_n, 0),
    call_time_per_appointment_s: ratio(raw.call_time_total_s, raw.appointments_set, 0),
    call_time_per_day_s: ratio(raw.call_time_total_s, raw.active_days, 0),
    contact_rate: ratio(raw.contacts, raw.calls, 1, 100),
    appointment_per_contact_rate: ratio(raw.appointments_set, raw.contacts, 1, 100),
    appointment_per_call_rate: ratio(raw.appointments_set, raw.calls, 1, 100),
    meeting_per_appointment_rate: ratio(raw.meetings_held, raw.appointments_set, 1, 100),
    close_rate: ratio(raw.closed_deals, raw.meetings_held, 1, 100),
    no_show_rate: ratio(raw.no_shows, raw.appointments_set, 1, 100),
    iban_rate: ratio(raw.contracts_with_iban, raw.contracts_signed, 1, 100),
    digital_rate: digital === null ? null : ratio(digital, raw.contracts_signed, 1, 100),
    calls_per_day: ratio(raw.calls, raw.active_days, 2),
    calls_per_appointment: ratio(raw.calls, raw.appointments_set, 2),
    contacts_per_appointment: ratio(raw.contacts, raw.appointments_set, 2),
  };
  // stesso ordine del catalogo
  return Object.fromEntries(METRIC_KEYS.map((k) => [k, v[k]]));
}

export const emptyRaw = (): Raw => ({
  calls: 0, contacts: 0, appointments_set: 0, meetings_held: 0, meetings_with_negotiation: 0, meetings_without_negotiation: 0,
  closed_deals: 0, no_shows: 0, active_days: 0, contracts_signed: 0, customers_closed: 0, new_customers: 0,
  contracts_verified_ok: 0, contracts_ko: 0, contracts_in_verification: 0, contracts_with_iban: 0, contracts_digital: 0,
  call_time_total_s: 0, call_time_samples: 0, call_time_contact_total_s: 0, call_time_contact_n: 0,
  call_time_appointment_total_s: 0, call_time_appointment_n: 0,
});

/* ---------- Struttura del report ---------- */

export type ProductRow = {
  product: string;
  contracts_signed: number;
  customers_closed: number;
  contracts_verified_ok: number;
  contracts_ko: number;
  contracts_in_verification: number;
};

export type ReportInput = {
  agency: string;
  from: string;
  to: string;
  days: number;
  agentId: string | null;
  officeId: string | null;
  anonymize: boolean;
  generatedAt: string;
  total: Raw;
  agents: { id: string; name: string; raw: Raw }[];
  daily: { date: string; raw: Raw }[];
  products: ProductRow[];
};

export type Report = {
  schema: "agency-performance-report";
  schema_version: "1.0";
  agency: string;
  generated_at: string;
  timezone: "Europe/Rome";
  period: { from: string; to: string; days: number };
  scope: { agent_id: string | null; office_id: string | null; anonymized: boolean };
  rules: { call_max_gap_seconds: number; contact_outcomes: string[]; stat_date_timezone: "Europe/Rome" };
  metrics: { key: string; label: string; group: string; unit: Unit; description: string }[];
  totals: MetricValues;
  agents: { agent_id: string; name: string; metrics: MetricValues }[];
  daily: { date: string; metrics: MetricValues }[];
  products: ProductRow[];
};

export function buildReport(input: ReportInput): Report {
  const byName = [...input.agents].sort((a, b) => a.name.localeCompare(b.name, "it"));
  const agents = byName.map((a, i) => ({
    agent_id: input.anonymize ? `A${String(i + 1).padStart(2, "0")}` : a.id,
    name: input.anonymize ? `Agente ${String(i + 1).padStart(2, "0")}` : a.name,
    metrics: computeMetrics(a.raw),
  }));
  const products = [...input.products].sort((a, b) => b.contracts_signed - a.contracts_signed || a.product.localeCompare(b.product, "it"));
  return {
    schema: "agency-performance-report",
    schema_version: "1.0",
    agency: input.agency,
    generated_at: input.generatedAt,
    timezone: "Europe/Rome",
    period: { from: input.from, to: input.to, days: input.days },
    scope: {
      agent_id: input.anonymize ? null : input.agentId,
      office_id: input.anonymize ? null : input.officeId,
      anonymized: input.anonymize,
    },
    rules: { call_max_gap_seconds: CALL_MAX_GAP_SECONDS, contact_outcomes: [...CONTACT_OUTCOMES], stat_date_timezone: "Europe/Rome" },
    metrics: METRICS.map((m) => ({ key: m.key, label: m.label, group: m.group, unit: m.unit, description: m.description })),
    totals: computeMetrics(input.total),
    agents,
    daily: [...input.daily].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, metrics: computeMetrics(d.raw) })),
    products,
  };
}

/* ---------- CSV (formato "lungo": una riga per metrica) ---------- */

const csvCell = (value: string | number | null): string => {
  if (value === null) return "";
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const PRODUCT_METRICS = ["contracts_signed", "customers_closed", "contracts_verified_ok", "contracts_ko", "contracts_in_verification"] as const;

export function toCsv(report: Report): string {
  const lines: string[] = ["schema_version,agency,period_from,period_to,scope,entity_id,entity_name,metric,value,unit"];
  const base = [report.schema_version, report.agency, report.period.from, report.period.to];
  const push = (scope: string, id: string, name: string, metric: string, value: number | null, unit: string) =>
    lines.push([...base, scope, id, name, metric, value, unit].map(csvCell).join(","));
  const metricRows = (scope: string, id: string, name: string, values: MetricValues) => {
    for (const m of METRICS) push(scope, id, name, m.key, values[m.key] ?? null, m.unit);
  };
  metricRows("total", "all", "Totale", report.totals);
  for (const a of report.agents) metricRows("agent", a.agent_id, a.name, a.metrics);
  for (const d of report.daily) metricRows("day", d.date, d.date, d.metrics);
  for (const p of report.products) for (const k of PRODUCT_METRICS) push("product", p.product, p.product, k, p[k], "count");
  return lines.join("\r\n") + "\r\n";
}
