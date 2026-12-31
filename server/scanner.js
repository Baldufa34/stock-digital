import { createHash, randomUUID } from "node:crypto";

const ok = (body) => ({ status: 200, body });
const fail = (status, error) => ({ status, body: { error } });
const hash = (token) => createHash("sha256").update(token).digest("hex");
const isUuid = (x) => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const desktopScanTypes = ["scanStart", "scanPoll", "scanAck", "scanStop"];
export const publicScanTypes = ["scanConnect", "scanSend"];
export async function desktopScan(db, body, tenantId, userId) {
  if (body.type === "scanStart") {
    const id = randomUUID(), token = randomUUID();
    await db`delete from stock_private.scanner_sessions where tenant_id=${tenantId} and user_id=${userId}`;
    const [row] = await db`insert into stock_private.scanner_sessions(id,tenant_id,user_id,token_hash)
      values(${id},${tenantId},${userId},${hash(token)}) returning expires_at`;
    return ok({ id, token, expiresAt: row.expires_at });
  }
  if (!isUuid(body.id)) return fail(400, "Conexión incorrecta.");
  if (body.type === "scanStop") {
    await db`delete from stock_private.scanner_sessions where id=${body.id} and tenant_id=${tenantId} and user_id=${userId}`;
    return ok({ saved: true });
  }
  const [row] = await db`select * from stock_private.scanner_sessions where id=${body.id} and tenant_id=${tenantId} and user_id=${userId} and expires_at>now() for update`;
  if (!row) return fail(410, "La conexión ha caducado o se ha cerrado.");
  if (body.type === "scanAck") {
    if (!isUuid(body.eventId) || body.eventId !== row.event_id) return fail(409, "El código ya no está disponible.");
    await db`update stock_private.scanner_sessions set pending_code=null where id=${row.id}`;
    return ok({ saved: true });
  }
  return ok({ connected: !!row.connected_at, expiresAt: row.expires_at,
    pending: row.pending_code ? { id: row.event_id, code: row.pending_code } : null });
}
export async function publicScan(sql, body) {
  if (!isUuid(body.token)) return fail(400, "Enlace incorrecto.");
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (body.type === "scanSend" && (!isUuid(body.eventId) || !code || code.length > 64 || /[\x00-\x1f\x7f]/.test(code))) return fail(400, "Código incorrecto.");
  return sql.begin(async (db) => {
    const tokenHash = hash(body.token);
    const [hit] = await db`select tenant_id from stock_private.scanner_sessions where token_hash=${tokenHash} and expires_at>now()`;
    if (!hit) return fail(410, "La conexión ha caducado o se ha cerrado.");
    const [shop] = await db`select active from stock_private.tenants where id=${hit.tenant_id} for update`;
    if (!shop?.active) return fail(410, "La conexión ha caducado o se ha cerrado.");
    const [row] = await db`select * from stock_private.scanner_sessions where token_hash=${tokenHash} and expires_at>now() for update`;
    if (!row) return fail(410, "La conexión ha caducado o se ha cerrado.");
    if (body.type === "scanConnect") {
      await db`update stock_private.scanner_sessions set connected_at=coalesce(connected_at,now()) where id=${row.id}`;
      return ok({ connected: true });
    }
    if (!row.connected_at) return fail(409, "Conecta primero el móvil.");
    if (row.event_id === body.eventId) return ok({ accepted: true });
    if (row.pending_code !== null) return fail(409, "El ordenador todavía tiene un código pendiente. Ábrelo antes de escanear otro.");
    await db`update stock_private.scanner_sessions set event_id=${body.eventId},pending_code=${code} where id=${row.id}`;
    return ok({ accepted: true });
  });
}
