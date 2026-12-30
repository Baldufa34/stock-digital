import postgres from "postgres";
import { timingSafeEqual } from "node:crypto";
import { apply, empty, preview } from "../src/components/generated/stock.js";

let ready;
async function init() {
  const sql = postgres(process.env.DATABASE_URL, {
    max: 1,
    prepare: false,
    idle_timeout: 15,
    connect_timeout: 8,
  });
  await sql.begin(async (db) => {
    await db`select pg_advisory_xact_lock(5627119)`;
    await db`create schema if not exists stock_private`;
    await db`revoke all on schema stock_private from public`;
    await db`create table if not exists stock_private.store (id int primary key, data jsonb not null)`;
    await db`insert into stock_private.store(id,data) values (1,${db.json(empty())}) on conflict do nothing`;
  });
  return sql;
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return res.status(405).end();
  const { type, token, rev, action } = req.body || {};
  const secret = process.env.STOCK_KEY;
  if (!secret && !process.env.DATABASE_URL)
    return res.status(200).json({ mode: "demo" });
  if (!process.env.DATABASE_URL || !secret || secret.length < 32)
    return res
      .status(503)
      .json({ error: "Comprueba DATABASE_URL y STOCK_KEY en el servidor." });
  if (type === "mode") return res.json({ mode: "cloud" });
  const shared = type === "preview" || type === "confirm";
  if (shared) {
    if (typeof token !== "string" || token.length !== 36)
      return res.status(400).json({ error: "Enlace incorrecto." });
  } else {
    const given = Buffer.from(req.headers.authorization || ""),
      expected = Buffer.from("Bearer " + secret);
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return res.status(401).json({ error: "Clave de tienda incorrecta." });
  }
  try {
    const sql = await (ready ??= init().catch((err) => {
      ready = null;
      throw err;
    }));
    const result = await sql.begin(async (db) => {
      const write = type === "confirm" || type === "write";
      const [row] = write
        ? await db`select data from stock_private.store where id=1 for update`
        : await db`select data from stock_private.store where id=1`;
      let state = row.data;
      if (type === "write" && rev !== state.rev)
        return {
          error:
            "El inventario ha cambiado. Revisa las cantidades y vuelve a intentarlo.",
          state,
        };
      if (type === "read" && rev === state.rev) return { same: true };
      if (write) {
        try {
          state = apply(state, shared ? { type: "confirm", token } : action);
        } catch (e) {
          return {
            error: shared
              ? "Ya no se puede reservar. Consulta la disponibilidad con la tienda."
              : e.message,
          };
        }
        await db`update stock_private.store set data=${db.json(state)} where id=1`;
      }
      if (shared) {
        try {
          return { order: preview(state, token) };
        } catch {
          return { error: "Enlace no válido." };
        }
      }
      return { state };
    });
    return res.status(result.error ? 409 : 200).json(result);
  } catch (e) {
    console.error("Stock database:", e.code || "connection error");
    return res
      .status(503)
      .json({
        error:
          "Sin conexión con la tienda. Actualiza antes de repetir la operación.",
      });
  }
}
