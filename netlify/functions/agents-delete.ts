import { json, logAudit, parseBody, requireUser, route, sql } from "./_shared/auth";
import { requireSudo } from "./_shared/security";
import { UUID_RE } from "./_shared/customers";

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

// Elimina il profilo di un agente. Solo con "agents.delete" e scrivendo nome e cognome.
// Si puo' eliminare anche se ha clienti, clienti condivisi, task o contratti:
//  - clienti, task della segreteria e appuntamenti/richiami lead in corso passano a "reassign_to" (se manca, a chi elimina)
//  - i contratti RESTANO (appartengono al cliente): l'agente viene tolto dai contratti
//  - le provvigioni e le rettifiche di quell'agente vengono cancellate: se ce ne sono serve "accept_losses": true
export const handler = route("POST", async (event) => {
  const auth = await requireUser(event, ["agents.delete"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;
  const denied = requireSudo(event, user);
  if (denied) return denied;

  const body = parseBody(event);
  const id = String(body.id ?? "");
  if (!UUID_RE.test(id)) return json(400, { error: "Agente non valido" });
  if (id === user.id) return json(400, { error: "Non puoi eliminare il tuo profilo" });

  const target = (await sql`SELECT id, first_name, last_name, role FROM users WHERE id = ${id}::uuid`)[0];
  if (!target) return json(404, { error: "Agente non trovato" });
  if (norm(String(body.confirm_name ?? "")) !== norm(`${target.first_name} ${target.last_name}`))
    return json(400, { error: "Il nome e cognome scritti non corrispondono" });

  if (target.role === "amministratore") {
    const admins = await sql`SELECT count(*)::int AS n FROM users WHERE role = 'amministratore' AND status = 'attivo' AND id <> ${id}::uuid`;
    if (admins[0].n === 0) return json(400, { error: "Deve restare almeno un amministratore attivo" });
  }

  // chi riceve clienti, task e appuntamenti in corso: la persona scelta, altrimenti chi sta eliminando
  const requested = String(body.reassign_to ?? "").trim();
  let receiverId = user.id;
  if (requested) {
    if (!UUID_RE.test(requested) || requested === id) return json(400, { error: "Persona scelta non valida" });
    const receiver = (await sql`SELECT id FROM users WHERE id = ${requested}::uuid AND status = 'attivo'`)[0];
    if (!receiver) return json(400, { error: "La persona scelta per ricevere i clienti non è attiva" });
    receiverId = requested;
  }

  const me = id;
  const to = receiverId;

  const c = (
    await sql`
    SELECT
      (SELECT count(*) FROM customers WHERE agent_id = ${me}::uuid)::int AS customers,
      (SELECT count(*) FROM customer_agents WHERE agent_id = ${me}::uuid)::int AS shared,
      (SELECT count(*) FROM secretary_tasks WHERE agent_id = ${me}::uuid)::int AS tasks,
      (SELECT count(*) FROM commission_entries WHERE agent_id = ${me}::uuid)::int AS entries,
      (SELECT count(*) FROM commission_entries WHERE agent_id = ${me}::uuid AND status = 'maturata')::int AS entries_unpaid,
      (SELECT count(*) FROM commission_adjustments WHERE agent_id = ${me}::uuid)::int AS adjustments,
      (SELECT count(*) FROM commission_adjustments WHERE agent_id = ${me}::uuid AND paid_at IS NULL)::int AS adjustments_unpaid,
      (SELECT count(*) FROM contract_agents ca WHERE ca.agent_id = ${me}::uuid
         AND NOT EXISTS (SELECT 1 FROM contract_agents o WHERE o.contract_id = ca.contract_id AND o.agent_id <> ${me}::uuid))::int AS solo_contracts`
  )[0];

  // provvigioni e contratti senza altri agenti: l'amministratore deve confermare di aver capito cosa si perde
  if ((c.entries > 0 || c.adjustments > 0 || c.solo_contracts > 0) && body.accept_losses !== true) {
    const parts: string[] = [];
    if (c.entries > 0) parts.push(`${c.entries} provvigioni (${c.entries_unpaid} non ancora liquidate)`);
    if (c.adjustments > 0) parts.push(`${c.adjustments} rettifiche (${c.adjustments_unpaid} non pagate)`);
    const solo = c.solo_contracts > 0 ? ` ${c.solo_contracts} contratti resteranno senza agente.` : "";
    return json(409, {
      code: "confirm_losses",
      error: `Eliminando questo agente si cancellano anche: ${parts.join(" e ") || "nessuna provvigione"}.${solo} I contratti restano nel gestionale.`,
    });
  }

  await sql.transaction([
    // clienti (anche quelli di cui era responsabile) e task della segreteria passano a chi riceve
    sql`UPDATE customers SET agent_id = ${to}::uuid WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM customer_agents WHERE agent_id = ${to}::uuid AND customer_id IN (SELECT id FROM customers WHERE agent_id = ${to}::uuid)`,
    sql`UPDATE secretary_tasks SET agent_id = ${to}::uuid WHERE agent_id = ${me}::uuid`,
    // appuntamenti e richiami lead in corso (con il loro evento in calendario) passano a chi riceve
    sql`UPDATE calendar_events SET agent_id = ${to}::uuid
        WHERE id IN (SELECT calendar_event_id FROM leads
                     WHERE assigned_to = ${me}::uuid AND calendar_event_id IS NOT NULL AND outcome IN ('appuntamento', 'da_ricontattare') AND customer_id IS NULL)`,
    sql`UPDATE leads SET assigned_to = ${to}::uuid, assigned_at = now()
        WHERE assigned_to = ${me}::uuid AND outcome IN ('appuntamento', 'da_ricontattare') AND customer_id IS NULL`,
    // contratti: restano, l'agente viene tolto; provvigioni e rettifiche dell'agente si cancellano
    sql`DELETE FROM commission_entries WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM commission_adjustments WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM contract_agents WHERE agent_id = ${me}::uuid`,
    sql`UPDATE contracts SET verified_by = NULL WHERE verified_by = ${me}::uuid`,
    sql`UPDATE contracts SET created_by = NULL WHERE created_by = ${me}::uuid`,
    sql`UPDATE contract_documents SET uploaded_by = NULL WHERE uploaded_by = ${me}::uuid`,
    sql`UPDATE commission_rates SET updated_by = NULL WHERE updated_by = ${me}::uuid`,
    sql`UPDATE commission_adjustments SET created_by = NULL WHERE created_by = ${me}::uuid`,
    // dati personali dell'agente
    sql`DELETE FROM daily_agent_stats WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM calendar_events WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM customer_agents WHERE agent_id = ${me}::uuid`,
    sql`DELETE FROM lead_events WHERE agent_id = ${me}::uuid`,
    sql`UPDATE leads SET assigned_to = NULL, assigned_at = NULL WHERE assigned_to = ${me}::uuid`,
    // dove compariva solo come autore: resta il dato, senza il nome
    sql`UPDATE leads SET corrected_by = NULL WHERE corrected_by = ${me}::uuid`,
    sql`UPDATE lead_lists SET uploaded_by = NULL WHERE uploaded_by = ${me}::uuid`,
    sql`UPDATE customers SET created_by = NULL WHERE created_by = ${me}::uuid`,
    sql`UPDATE customer_notes SET author_id = NULL WHERE author_id = ${me}::uuid`,
    sql`UPDATE customer_history SET actor_id = NULL WHERE actor_id = ${me}::uuid`,
    sql`UPDATE secretary_tasks SET created_by = NULL WHERE created_by = ${me}::uuid`,
    sql`UPDATE secretary_tasks SET closed_by = NULL WHERE closed_by = ${me}::uuid`,
    sql`UPDATE daily_agent_stats SET entered_by = NULL WHERE entered_by = ${me}::uuid`,
    sql`UPDATE calendar_events SET manager_id = NULL WHERE manager_id = ${me}::uuid`,
    sql`UPDATE calendar_events SET created_by = NULL WHERE created_by = ${me}::uuid`,
    sql`UPDATE audit_logs SET actor_id = NULL WHERE actor_id = ${me}::uuid`,
    sql`UPDATE privacy_requests SET sent_by = NULL WHERE sent_by = ${me}::uuid`,
    sql`UPDATE customer_agents SET added_by = NULL WHERE added_by = ${me}::uuid`,
    sql`DELETE FROM users WHERE id = ${me}::uuid`,
  ]);

  await logAudit(user.id, "agente_eliminato", "users", null, {
    nome: `${target.first_name} ${target.last_name}`,
    role: target.role,
    passati_a: to,
    clienti: c.customers,
    clienti_condivisi: c.shared,
    task: c.tasks,
    provvigioni_cancellate: c.entries,
    rettifiche_cancellate: c.adjustments,
    contratti_senza_agente: c.solo_contracts,
  });
  return json(200, { ok: true });
});
