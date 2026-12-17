import type { HandlerResponse } from "@netlify/functions";
import { json, rateLimit, requireUser, route, sql } from "./_shared/auth";
import { UUID_RE } from "./_shared/customers";
import { buildPdf } from "./_shared/report-pdf";
import { CONTACT_OUTCOMES, buildReport, emptyRaw, toCsv, type ProductRow, type Raw } from "./_shared/report-metrics";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

// Il CRM non ha un campo "formato digitale" sui contratti: contracts_digital e digital_rate restano null.
// Se confermi che "contratto con email" (with_email) equivale a "digitale", imposta REPORT_DIGITAL_FROM_EMAIL=1.
const DIGITAL_FROM_EMAIL = process.env.REPORT_DIGITAL_FROM_EMAIL === "1";

const newRaw = (): Raw => ({ ...emptyRaw(), contracts_digital: DIGITAL_FROM_EMAIL ? 0 : null });

// Report completo per periodo (schema "agency-performance-report" 1.0): JSON, CSV o PDF.
// Solo letture. Chi non ha "stats.view_all" vede solo i propri numeri, qualunque parametro arrivi dal browser.
export const handler = route("GET", async (event) => {
  const auth = await requireUser(event, ["stats.view_all", "stats.view_own"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;
  const viewAll = user.permissions.includes("stats.view_all");
  if (!(await rateLimit(`statsreport:${user.id}`, 30, 60))) return json(429, { error: "Troppe richieste. Riprova tra un minuto." });

  const q = event.queryStringParameters ?? {};
  const from = q.from ?? "";
  const to = q.to ?? "";
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  // le date devono esistere davvero (es. 30 febbraio non vale)
  const exists = (iso: string, ms: number) => !isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === iso;
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || !exists(from, fromMs) || !exists(to, toMs) || from > to) return json(400, { error: "Periodo non valido" });
  const days = Math.round((toMs - fromMs) / DAY_MS) + 1;
  if (days > 366) return json(400, { error: "Il periodo non può superare un anno" });

  const agentId: string | null = viewAll ? (q.agent_id && UUID_RE.test(q.agent_id) ? q.agent_id : null) : user.id;
  const officeId: string | null = viewAll && q.office_id && UUID_RE.test(q.office_id) ? q.office_id : null;
  const anonymize = q.anonymize === "1";
  const format = q.format === "csv" ? "csv" : q.format === "pdf" ? "pdf" : "json";
  const download = q.download === "1" || format !== "json";

  const [viewRows, timeRows, contractRows, customerRows, userRows] = await Promise.all([
    // numeri automatici + inseriti a mano (stessa vista della pagina Performance)
    sql`
      SELECT s.agent_id::text AS agent_id, s.stat_date::text AS d, s.chiamate, s.contatti, s.fissati, s.visti,
             s.chiusi, s.con_trattativa, s.senza_trattativa, s.pacchi
      FROM agent_stats_combined s JOIN users u ON u.id = s.agent_id
      WHERE s.stat_date BETWEEN ${from}::date AND ${to}::date
        AND (${agentId}::uuid IS NULL OR s.agent_id = ${agentId}::uuid)
        AND (${officeId}::uuid IS NULL OR u.office_id = ${officeId}::uuid)`,
    // tempi: per ogni esito, l'ultimo avvio chiamata dello stesso agente e contatto, al massimo 1800 s prima
    sql`
      SELECT o.agent_id::text AS agent_id, (o.created_at AT TIME ZONE 'Europe/Rome')::date::text AS d,
             count(*)::int AS samples, coalesce(sum(x.secs), 0)::int AS total,
             count(*) FILTER (WHERE o.outcome = ANY(${[...CONTACT_OUTCOMES]}::text[]))::int AS contact_n,
             coalesce(sum(x.secs) FILTER (WHERE o.outcome = ANY(${[...CONTACT_OUTCOMES]}::text[])), 0)::int AS contact_total,
             count(*) FILTER (WHERE o.outcome = 'appuntamento')::int AS appt_n,
             coalesce(sum(x.secs) FILTER (WHERE o.outcome = 'appuntamento'), 0)::int AS appt_total
      FROM lead_events o
      JOIN users u ON u.id = o.agent_id
      CROSS JOIN LATERAL (
        SELECT round(extract(epoch FROM (o.created_at - dl.created_at))::numeric)::int AS secs
        FROM lead_events dl
        WHERE dl.kind = 'dial' AND dl.agent_id = o.agent_id AND dl.lead_id = o.lead_id
          AND dl.created_at <= o.created_at AND dl.created_at >= o.created_at - interval '1800 seconds'
        ORDER BY dl.created_at DESC LIMIT 1
      ) x
      WHERE o.kind = 'outcome' AND o.lead_id IS NOT NULL
        AND o.created_at >= ${from}::date - interval '1 day' AND o.created_at < ${to}::date + interval '2 days'
        AND (o.created_at AT TIME ZONE 'Europe/Rome')::date BETWEEN ${from}::date AND ${to}::date
        AND (${agentId}::uuid IS NULL OR o.agent_id = ${agentId}::uuid)
        AND (${officeId}::uuid IS NULL OR u.office_id = ${officeId}::uuid)
      GROUP BY 1, 2`,
    // contratti stipulati nel periodo (uno per prodotto) con i loro agenti
    sql`
      SELECT c.id::text AS id, c.customer_id::text AS customer_id, p.name AS product, c.signed_at::text AS d,
             c.verification::text AS verification, c.with_iban, c.with_email,
             coalesce(array_agg(ca.agent_id::text) FILTER (WHERE ca.agent_id IS NOT NULL), '{}') AS agents
      FROM contracts c
      JOIN products p ON p.id = c.product_id
      LEFT JOIN contract_agents ca ON ca.contract_id = c.id
      WHERE c.signed_at BETWEEN ${from}::date AND ${to}::date
        AND (${agentId}::uuid IS NULL OR EXISTS (SELECT 1 FROM contract_agents x WHERE x.contract_id = c.id AND x.agent_id = ${agentId}::uuid))
        AND (${officeId}::uuid IS NULL OR EXISTS (
              SELECT 1 FROM contract_agents x JOIN users xu ON xu.id = x.agent_id WHERE x.contract_id = c.id AND xu.office_id = ${officeId}::uuid))
      GROUP BY c.id, p.name`,
    // clienti inseriti in anagrafica nel periodo, per agente responsabile
    sql`
      SELECT c.agent_id::text AS agent_id, (c.created_at AT TIME ZONE 'Europe/Rome')::date::text AS d, count(*)::int AS n
      FROM customers c LEFT JOIN users u ON u.id = c.agent_id
      WHERE (c.created_at AT TIME ZONE 'Europe/Rome')::date BETWEEN ${from}::date AND ${to}::date
        AND (${agentId}::uuid IS NULL OR c.agent_id = ${agentId}::uuid)
        AND (${officeId}::uuid IS NULL OR u.office_id = ${officeId}::uuid)
      GROUP BY 1, 2`,
    sql`SELECT id::text AS id, first_name, last_name, office_id::text AS office_id FROM users`,
  ]);

  const names = new Map<string, string>(userRows.map((u) => [u.id as string, `${u.first_name} ${u.last_name}`.trim()]));
  // chi compare nell'elenco agenti: quelli del filtro (agente, ufficio) oppure tutti
  const inScope = (id: string) => {
    if (agentId) return id === agentId;
    if (officeId) return userRows.some((u) => u.id === id && u.office_id === officeId);
    return true;
  };

  const agentRaw = new Map<string, Raw>();
  const dayRaw = new Map<string, Raw>();
  const total = newRaw();
  const rawOf = (map: Map<string, Raw>, key: string) => {
    let r = map.get(key);
    if (!r) map.set(key, (r = newRaw()));
    return r;
  };

  // 1) numeri di base
  const activeDates = new Set<string>();
  for (const r of viewRows) {
    const targets = [rawOf(agentRaw, r.agent_id), rawOf(dayRaw, r.d), total];
    for (const t of targets) {
      t.calls += Number(r.chiamate);
      t.contacts += Number(r.contatti);
      t.appointments_set += Number(r.fissati);
      t.meetings_held += Number(r.visti);
      t.closed_deals += Number(r.chiusi);
      t.meetings_with_negotiation += Number(r.con_trattativa);
      t.meetings_without_negotiation += Number(r.senza_trattativa);
      t.no_shows += Number(r.pacchi);
    }
    rawOf(agentRaw, r.agent_id).active_days += 1;
    rawOf(dayRaw, r.d).active_days = 1;
    activeDates.add(r.d);
  }
  total.active_days = activeDates.size;

  // 2) tempi di chiamata
  for (const r of timeRows) {
    for (const t of [rawOf(agentRaw, r.agent_id), rawOf(dayRaw, r.d), total]) {
      t.call_time_samples += Number(r.samples);
      t.call_time_total_s += Number(r.total);
      t.call_time_contact_n += Number(r.contact_n);
      t.call_time_contact_total_s += Number(r.contact_total);
      t.call_time_appointment_n += Number(r.appt_n);
      t.call_time_appointment_total_s += Number(r.appt_total);
    }
  }

  // 3) contratti: nel totale e nel giorno un contratto conta una volta; per agente conta per ciascuno dei suoi agenti
  const customersOf = new Map<string, Set<string>>(); // "agent:<id>" | "day:<d>" | "total" | "product:<nome>"
  const addCustomer = (key: string, customerId: string) => {
    let s = customersOf.get(key);
    if (!s) customersOf.set(key, (s = new Set()));
    s.add(customerId);
  };
  const productMap = new Map<string, ProductRow>();
  const applyContract = (t: Raw, c: (typeof contractRows)[number]) => {
    t.contracts_signed += 1;
    if (c.verification === "OK") t.contracts_verified_ok += 1;
    else if (c.verification === "KO") t.contracts_ko += 1;
    else t.contracts_in_verification += 1;
    if (c.with_iban === true) t.contracts_with_iban += 1;
    if (DIGITAL_FROM_EMAIL && c.with_email === true && t.contracts_digital !== null) t.contracts_digital += 1;
  };
  for (const c of contractRows) {
    applyContract(total, c);
    applyContract(rawOf(dayRaw, c.d), c);
    addCustomer("total", c.customer_id);
    addCustomer(`day:${c.d}`, c.customer_id);
    for (const a of c.agents as string[]) {
      if (!inScope(a)) continue;
      applyContract(rawOf(agentRaw, a), c);
      addCustomer(`agent:${a}`, c.customer_id);
    }
    let p = productMap.get(c.product);
    if (!p) productMap.set(c.product, (p = { product: c.product, contracts_signed: 0, customers_closed: 0, contracts_verified_ok: 0, contracts_ko: 0, contracts_in_verification: 0 }));
    p.contracts_signed += 1;
    if (c.verification === "OK") p.contracts_verified_ok += 1;
    else if (c.verification === "KO") p.contracts_ko += 1;
    else p.contracts_in_verification += 1;
    addCustomer(`product:${c.product}`, c.customer_id);
  }
  total.customers_closed = customersOf.get("total")?.size ?? 0;
  for (const [key, set] of customersOf) {
    if (key.startsWith("agent:")) agentRaw.get(key.slice(6))!.customers_closed = set.size;
    else if (key.startsWith("day:")) dayRaw.get(key.slice(4))!.customers_closed = set.size;
    else if (key.startsWith("product:")) productMap.get(key.slice(8))!.customers_closed = set.size;
  }

  // 4) nuovi clienti
  for (const r of customerRows) {
    total.new_customers += Number(r.n);
    rawOf(dayRaw, r.d).new_customers += Number(r.n);
    if (r.agent_id && inScope(r.agent_id)) rawOf(agentRaw, r.agent_id).new_customers += Number(r.n);
  }

  const agents = [...agentRaw.entries()]
    .filter(([id]) => inScope(id))
    .map(([id, raw]) => ({ id, name: names.get(id) ?? "Agente", raw }));
  const daily = [...dayRaw.entries()].map(([date, raw]) => ({ date, raw }));

  const agency = (process.env.AGENCY_NAME || "").trim() || "F.A.D. SRL";
  const report = buildReport({
    agency, from, to, days, agentId, officeId, anonymize,
    generatedAt: new Date().toISOString(),
    total, agents, daily, products: [...productMap.values()],
  });

  const headers = { "Cache-Control": "no-store" };
  const fileName = (ext: string) => `report-performance_${from}_${to}.${ext}`;
  const attach = (ext: string) => (download ? { "Content-Disposition": `attachment; filename="${fileName(ext)}"` } : {});

  if (format === "csv") {
    return { statusCode: 200, headers: { ...headers, ...attach("csv"), "Content-Type": "text/csv; charset=utf-8" }, body: toCsv(report) } satisfies HandlerResponse;
  }
  if (format === "pdf") {
    let scope = "tutta l'agenzia";
    if (agentId && !anonymize) scope = `agente ${names.get(agentId) ?? ""}`.trim();
    else if (officeId && !anonymize) scope = `ufficio ${(await sql`SELECT name FROM offices WHERE id = ${officeId}::uuid`)[0]?.name ?? ""}`.trim();
    else if (agentId || officeId) scope = "selezione filtrata";
    if (anonymize) scope += " (agenti anonimizzati)";
    const pdf = await buildPdf(report, scope.charAt(0).toUpperCase() + scope.slice(1));
    return {
      statusCode: 200,
      headers: { ...headers, ...attach("pdf"), "Content-Type": "application/pdf" },
      body: Buffer.from(pdf).toString("base64"),
      isBase64Encoded: true,
    } satisfies HandlerResponse;
  }
  if (download) {
    return { statusCode: 200, headers: { ...headers, ...attach("json"), "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(report, null, 1) } satisfies HandlerResponse;
  }
  return json(200, report, headers);
});
