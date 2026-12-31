import { createClient } from "@supabase/supabase-js";
import { connectDatabase } from "../server/database.js";
import { publicScanTypes } from "../server/scanner.js";
import { isUuid, operate } from "../server/operations.js";

let ready, auth;
function config() {
  const { DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLIC_KEY, PLATFORM_ADMIN_ID } =
    process.env;
  if (
    !DATABASE_URL ||
    !SUPABASE_URL ||
    !SUPABASE_PUBLIC_KEY ||
    !isUuid(PLATFORM_ADMIN_ID)
  )
    return null;
  try {
    const url = new URL(SUPABASE_URL);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    // Never return private/service-role keys in the public configuration.
    if (!SUPABASE_PUBLIC_KEY.startsWith("sb_publishable_")) {
      const claims = JSON.parse(
        Buffer.from(SUPABASE_PUBLIC_KEY.split(".")[1], "base64url").toString(
          "utf8",
        ),
      );
      if (claims.role !== "anon") return null;
    }
  } catch {
    return null;
  }
  return {
    url: SUPABASE_URL,
    key: SUPABASE_PUBLIC_KEY,
    adminId: PLATFORM_ADMIN_ID,
  };
}

function database() {
  return (ready ??= connectDatabase(process.env.DATABASE_URL).catch((err) => {
    ready = null;
    throw err;
  }));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  // Public health check returns readiness only, never secrets or tenant data.
  if (req.method === "GET" && req.query?.health === "1") {
    if (!config()) return res.status(503).json({ ok: false });
    try {
      const sql = await database();
      await sql`select 1`;
      return res.status(200).json({ ok: true });
    } catch (e) {
      console.error("Stock Digital health:", e.code || e.name || "connection error");
      return res.status(503).json({ ok: false });
    }
  }
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return res.status(405).end();
  const cfg = config();
  if (!cfg)
    return res
      .status(503)
      .json({
        error:
          "La plataforma todavía no está configurada. Contacta con el administrador.",
      });
  const body = req.body;
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    JSON.stringify(body).length > 100000
  )
    return res.status(400).json({ error: "Solicitud incorrecta." });
  if (body.type === "config") return res.json({ url: cfg.url, key: cfg.key });
  try {
    let user;
    if (!["preview", "confirm", ...publicScanTypes].includes(body.type)) {
      const bearer = req.headers.authorization;
      if (
        typeof bearer !== "string" ||
        !bearer.startsWith("Bearer ") ||
        bearer.length > 10000
      )
        return res.status(401).json({ error: "Inicia sesión." });
      auth ??= createClient(cfg.url, cfg.key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { data, error } = await auth.auth.getUser(bearer.slice(7));
      if (
        error ||
        !data?.user ||
        !isUuid(data.user.id) ||
        !data.user.email_confirmed_at ||
        !data.user.email
      )
        return res
          .status(401)
          .json({
            error: "Sesión no válida. Confirma tu correo e inicia sesión.",
          });
      user = data.user;
    }
    const sql = await database();
    let adminId = cfg.adminId;
    if (process.env.STOCK_DB_MIGRATED === "true") {
      // Only a user validated by Auth with a confirmed matching email can
      // bind the single configured administrator, once. Never trust body data.
      if (user) {
        await sql`update stock_private.platform_admin
          set user_id = ${user.id}
          where singleton = true and user_id is null
          and email = ${user.email.toLowerCase()}`;
      }
      const [admin] = await sql`select user_id from stock_private.platform_admin
        where singleton = true`;
      adminId = admin?.user_id ?? null;
    }
    const result = await operate(sql, body, user, adminId);
    return res.status(result.status).json(result.body);
  } catch (e) {
    console.error("Stock Digital:", e.code || e.name || "connection error");
    return res
      .status(503)
      .json({
        error:
          "Servicio temporalmente no disponible. Actualiza antes de repetir la operación.",
      });
  }
}
