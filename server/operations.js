import { randomUUID } from "node:crypto";
import { desktopScanTypes, publicScanTypes, desktopScan, publicScan } from "./scanner.js";
import {
  apply,
  empty,
  preview,
  find,
  saleProtection,
} from "../src/components/generated/stock.js";

const owner = "owner";
const employee = "employee";
export const isUuid = (x) =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fail = (status, error) => ({ status, body: { error } });
const ok = (body) => ({ status: 200, body });
const validEmail = (x) =>
  typeof x === "string" &&
  x.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const email = (x) => (typeof x === "string" ? x.trim().toLowerCase() : "");
const name = (x) => (typeof x === "string" ? x.trim() : "");
const tenantTypes = new Set([
  "read",
  "write",
  "team",
  "invite",
  "removeMember",
  "revokeInvite",
  "renewOwner",
  ...desktopScanTypes,
]);
const mutations = new Set([
  "create",
  "edit",
  "delete",
  "move",
  "sale",
  "order",
  "finish",
  "cancel",
  "name",
  "branding",
]);
const validLogo = (x) =>
  x === "" ||
  (typeof x === "string" &&
    x.length <= 64000 &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x));
async function setInvite(db, tenant, address, role) {
  const token = randomUUID();
  await db`insert into stock_private.invites(token,tenant_id,email,role)
    values(${token},${tenant},${address},${role})
    on conflict(tenant_id,email) do update set token=excluded.token,role=excluded.role,expires_at=excluded.expires_at`;
  return token;
}

export async function operate(sql, body, user, adminId) {
  const { type, tenantId, token, rev, action } = body;
  if (publicScanTypes.includes(type)) return publicScan(sql, body);
  const admin = !!user && user.id === adminId;
  const isPublic = type === "preview" || type === "confirm";
  if (!isPublic && !user) return fail(401, "Inicia sesión.");
  if (isPublic && !isUuid(token)) return fail(400, "Enlace incorrecto.");
  if (type === "workspaces") {
    const shops =
      await sql`select t.id,t.data->>'name' as name,t.data->>'logo' as logo,t.active,m.role
      from stock_private.members m join stock_private.tenants t on t.id=m.tenant_id
      where m.user_id=${user.id} order by t.created_at`;
    return ok({ shops, admin, email: user.email });
  }
  if (type === "admin") {
    if (!admin) return fail(403, "Acceso restringido.");
    const shops =
      await sql`select t.id,t.data->>'name' as name,t.active,t.owner_email,t.created_at,
      (select count(*)::int from stock_private.members m where m.tenant_id=t.id) as members,
      (select i.token from stock_private.invites i where i.tenant_id=t.id and role='owner' and expires_at>now() limit 1) as invite
      from stock_private.tenants t order by t.created_at desc`;
    return ok({ shops });
  }
  if (type === "createTenant") {
    if (!admin) return fail(403, "Acceso restringido.");
    const title = name(body.name),
      address = email(body.email);
    if (!title || title.length > 45 || !validEmail(address))
      return fail(400, "Revisa el nombre y el correo del negocio.");
    return sql.begin(async (db) => {
      const id = randomUUID(),
        state = { ...empty(), name: title };
      await db`insert into stock_private.tenants(id,data,owner_email) values(${id},${db.json(state)},${address})`;
      const invite = await setInvite(db, id, address, owner);
      return ok({ id, invite });
    });
  }
  if (type === "claim") {
    if (!isUuid(token)) return fail(400, "Enlace de invitación incorrecto.");
    return sql.begin(async (db) => {
      // Lock tenant first; membership changes share the same lock order.
      const [hit] =
        await db`select tenant_id from stock_private.invites where token=${token}`;
      if (!hit)
        return fail(404, "Invitación usada o no válida. Solicita otra.");
      const [shop] =
        await db`select active from stock_private.tenants where id=${hit.tenant_id} for update`;
      const [invite] =
        await db`select * from stock_private.invites where token=${token} and expires_at>now()`;
      if (!shop?.active || !invite)
        return fail(403, "Invitación caducada o tienda suspendida.");
      if (email(user.email) !== invite.email)
        return fail(403, "Accede con el correo al que se envió la invitación.");
      await db`insert into stock_private.members(tenant_id,user_id,email,role) values(${invite.tenant_id},${user.id},${invite.email},${invite.role})
        on conflict(tenant_id,user_id) do nothing`;
      await db`delete from stock_private.invites where token=${token}`;
      return ok({ id: invite.tenant_id });
    });
  }
  if (type === "setActive") {
    if (!admin) return fail(403, "Acceso restringido.");
    if (!isUuid(tenantId) || typeof body.active !== "boolean")
      return fail(400, "Datos incorrectos.");
    return sql.begin(async (db) => {
      const rows = await db`update stock_private.tenants set active=${body.active} where id=${tenantId} returning id`;
      if (!rows.length) return fail(404, "Tienda no encontrada.");
      if (!body.active) await db`delete from stock_private.scanner_sessions where tenant_id=${tenantId}`;
      return ok({ saved: true });
    });
  }
  if (isPublic) {
    return sql.begin(async (db) => {
      const [link] =
        await db`select tenant_id from stock_private.order_links where token=${token}`;
      if (!link) return fail(404, "Enlace no disponible.");
      const [row] =
        await db`select data,active from stock_private.tenants where id=${link.tenant_id} for update`;
      if (!row?.active) return fail(404, "Enlace no disponible.");
      let state = row.data;
      if (type === "confirm") {
        try {
          state = apply(state, { type: "confirm", token });
        } catch {
          return fail(
            409,
            "Ya no se puede reservar. Consulta la disponibilidad con la tienda.",
          );
        }
        await db`update stock_private.tenants set data=${db.json(state)} where id=${link.tenant_id}`;
      }
      try {
        return ok({ order: preview(state, token) });
      } catch {
        return fail(404, "Enlace no disponible.");
      }
    });
  }
  if (!tenantTypes.has(type) || !isUuid(tenantId))
    return fail(400, "Solicitud incorrecta.");
  // A read needs a committed snapshot and membership, not an exclusive row
  // lock. Writes still lock the tenant and compare its revision atomically.
  if (type === "read") {
    const [row] = await sql`select t.data,m.role
      from stock_private.tenants t join stock_private.members m on m.tenant_id=t.id
      where t.id=${tenantId} and m.user_id=${user.id} and t.active=true`;
    if (!row) return fail(403, "No tienes acceso a esta tienda o está suspendida.");
    return ok(rev === row.data.rev ? { same: true } : { state: row.data, role: row.role });
  }
  // Frequent phone polling only reads a private mailbox; it must not lock
  // the inventory or compete with the customer's actual sale.
  if (type === "scanPoll") {
    if (!isUuid(body.id)) return fail(400, "Conexión incorrecta.");
    const [row] = await sql`select ss.id,ss.connected_at,ss.expires_at,ss.event_id,ss.pending_code
      from stock_private.tenants t join stock_private.members m on m.tenant_id=t.id and m.user_id=${user.id}
      left join stock_private.scanner_sessions ss on ss.tenant_id=t.id and ss.user_id=m.user_id
      and ss.id=${body.id} and ss.expires_at>now()
      where t.id=${tenantId} and t.active=true`;
    if (!row) return fail(403, "No tienes acceso a esta tienda o está suspendida.");
    if (!row.id) return fail(410, "La conexión ha caducado o se ha cerrado.");
    return ok({ connected: !!row.connected_at, expiresAt: row.expires_at,
      pending: row.pending_code ? {id:row.event_id,code:row.pending_code} : null });
  }
  return sql.begin(async (db) => {
    const [row] =
      await db`select data,active,owner_email from stock_private.tenants where id=${tenantId} for update`;
    if (!row) return fail(403, "No tienes acceso a esta tienda.");
    if (type === "renewOwner") {
      if (!admin) return fail(403, "Acceso restringido.");
      const [member] =
        await db`select user_id from stock_private.members where tenant_id=${tenantId} and role='owner'`;
      if (member) return fail(409, "El propietario ya tiene acceso.");
      return ok({
        invite: await setInvite(db, tenantId, row.owner_email, owner),
      });
    }
    const [member] =
      await db`select role from stock_private.members where tenant_id=${tenantId} and user_id=${user.id}`;
    if (!member || !row.active)
      return fail(403, "No tienes acceso a esta tienda o está suspendida.");
    if (desktopScanTypes.includes(type)) return desktopScan(db, body, tenantId, user.id);
    if (type === "team") {
      if (member.role !== owner)
        return fail(403, "Solo el propietario puede gestionar empleados.");
      const members =
        await db`select user_id,email,role from stock_private.members where tenant_id=${tenantId} order by role desc,email`;
      const invites =
        await db`select token,email,role,expires_at from stock_private.invites where tenant_id=${tenantId} order by email`;
      return ok({ members, invites });
    }
    if (["invite", "removeMember", "revokeInvite"].includes(type)) {
      if (member.role !== owner)
        return fail(403, "Solo el propietario puede gestionar empleados.");
      if (type === "invite") {
        const address = email(body.email);
        if (!validEmail(address)) return fail(400, "Correo incorrecto.");
        const [existing] =
          await db`select 1 from stock_private.members where tenant_id=${tenantId} and email=${address}`;
        if (existing || address === row.owner_email)
          return fail(409, "Esa persona ya pertenece a la tienda.");
        return ok({ invite: await setInvite(db, tenantId, address, employee) });
      }
      if (type === "removeMember") {
        if (!isUuid(body.userId)) return fail(400, "Usuario incorrecto.");
        const result =
          await db`delete from stock_private.members where tenant_id=${tenantId} and user_id=${body.userId} and role='employee' returning user_id`;
        return result.length
          ? ok({ saved: true })
          : fail(404, "Empleado no encontrado.");
      }
      if (!isUuid(token)) return fail(400, "Invitación incorrecta.");
      await db`delete from stock_private.invites where tenant_id=${tenantId} and token=${token} and role='employee'`;
      return ok({ saved: true });
    }
    const state = row.data;
    if (!action || !mutations.has(action.type))
      return fail(400, "Operación incorrecta.");
    if (action.type === "delete" && member.role !== owner)
      return fail(403, "Solo el propietario puede eliminar productos.");
    if (["name", "branding"].includes(action.type) && member.role !== owner)
      return fail(403, "Solo el propietario puede cambiar los ajustes.");
    if (action.type === "branding" && !validLogo(action.logo))
      return fail(400, "Logotipo no válido o demasiado grande.");
    if (action.type === "sale" && isUuid(action.saleId) && state.log.some(l => l.saleId === action.saleId)) {
      try { apply(state, action); return ok({ state }); }
      catch (e) { return fail(409, e.message); }
    }
    if (rev !== state.rev) {
      // If a remote confirmation arrived after the sale screen was opened,
      // return the current quantities and a specific reservation warning.
      const saleLine = action.type === "sale" && Array.isArray(action.lines) && action.lines.find(l => {
        const p = l && find(state, l.code);
        return p && Number.isSafeInteger(l.n) && saleProtection(state, p, l.n).blocked && saleProtection(state, p, l.n).held;
      });
      const product = action.type === "move" ? find(state, action.code) : saleLine ? find(state, saleLine.code) : null;
      const protection =
        product && Number.isSafeInteger(saleLine ? saleLine.n : action.n)
          ? saleProtection(state, product, saleLine ? saleLine.n : action.n, saleLine ? "Venta" : action.kind)
          : null;
      return {
        status: 409,
        body: {
          error:
            protection?.held && protection.blocked
              ? protection.description
              : "El inventario ha cambiado. Revisa las cantidades y vuelve a intentarlo.",
          state,
        },
      };
    }
    let next;
    try {
      next = apply(state, action);
    } catch (e) {
      return fail(409, e.message);
    }
    for (let i = 0; i < next.log.length - state.log.length; i++)
      next.log[i].actor = user.email;
    await db`update stock_private.tenants set data=${db.json(next)} where id=${tenantId}`;
    if (action.type === "order" && action.link === true)
      await db`insert into stock_private.order_links(token,tenant_id) values(${next.orders[0].token},${tenantId})`;
    return ok({ state: next });
  });
}
