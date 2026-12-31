// Motor compartido por la API y las pruebas. Cada código identifica una variante.
export const empty = () => ({
  rev: 0,
  name: "Mi tienda",
  products: [],
  orders: [],
  log: [],
});
// Only confirmed reservations hold units. Pending links never block a sale.
export function reservationsFor(s, code) {
  return s.orders.flatMap((order) => {
    if (order.status !== "Reservado") return [];
    const line = order.lines.find((l) => l.code === code);
    return line
      ? [{ id: order.id, ref: order.ref, channel: order.channel, n: line.n }]
      : [];
  });
}
export function reserved(s, code) {
  return reservationsFor(s, code).reduce((total, order) => total + order.n, 0);
}
export const available = (s, p) => p ? p.qty - reserved(s, p.code) : 0;
export const productSnapshot = (p) => p ? { name: p.name, size: p.size, color: p.color } : null;
export function deletionBlock(s, code, now = Date.now()) {
  return s.orders.some((o) => ["Reservado", "Enlace"].includes(status(o, now)) && o.lines.some(l => l.code === code));
}

// Shared by the UI and the stock engine so the warning and block use the same rules.
export function saleProtection(s, p, n = 1, kind = "Venta") {
  const orders = reservationsFor(s, p.code);
  const held = orders.reduce((total, order) => total + order.n, 0);
  const free = p.qty - held;
  const blocked = kind !== "Entrada" && n > free;
  const heldText =
    held === 1 ? "1 unidad reservada" : held + " unidades reservadas";
  const freeText = free === 1 ? "1 unidad libre" : free + " unidades libres";
  const title = held
    ? blocked
      ? kind === "Retirada"
        ? "Retirada bloqueada"
        : "Venta bloqueada"
      : "Atención: reserva activa"
    : "";
  const description = held
    ? kind === "Entrada"
      ? "Hay " + heldText + ". Mantén las reservas apartadas."
      : blocked
        ? "Hay " +
          heldText +
          ". " +
          (free === 0
            ? "No queda ninguna unidad libre."
            : "Solo quedan " + freeText + ".") +
          " No uses las unidades reservadas. Entrégalas desde Pedidos."
        : "Hay " +
          heldText +
          ". Solo puedes vender o retirar " +
          freeText +
          ". No uses las prendas apartadas."
    : "";
  return { orders, held, free, blocked, title, description };
}
export const find = (s, code) => s.products.find((p) => p.code === code);
// Money is stored as integer cents, never floating-point euro amounts.
export const MAX_PRICE_CENTS = 99999999;
export const hasPrice = (v) => Number.isSafeInteger(v) && v >= 0 && v <= MAX_PRICE_CENTS;
export function parsePrice(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(raw)) throw Error("Introduce un precio válido (hasta dos decimales).");
  const [whole, fraction = ""] = raw.replace(",", ".").split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!hasPrice(cents)) throw Error("Precio fuera de rango.");
  return cents;
}
export function lookupBarcode(s, code) {
  const x = String(code).trim();
  return find(s, x) || (/^0\d{12}$/.test(x) && find(s, x.slice(1))) || (/^\d{12}$/.test(x) && find(s, "0" + x));
}
export function saleQuote(s, lines) {
  let total = 0, complete = true, valid = lines.length > 0 && lines.length <= 50;
  const seen = new Set();
  const items = lines.map(l => {
    const p = find(s, l.code);
    const n = l.n;
    const validQty = Number.isSafeInteger(n) && n > 0 && n <= 999999;
    const free = available(s, p);
    const priced = hasPrice(p?.priceCents);
    const duplicate = seen.has(l.code);
    seen.add(l.code);
    const subtotal = priced && validQty ? p.priceCents * n : null;
    complete &&= subtotal !== null;
    valid &&= !!p && validQty && n <= free && priced && !duplicate;
    if (subtotal !== null) total += subtotal;
    return { ...l, product: p, free, held: reserved(s, l.code), subtotal };
  });
  return { items, total: complete ? total : null, valid };
}
export function orderTotal(lines) {
  if (!lines.length || !lines.every(l => hasPrice(l.unitPriceCents) && Number.isSafeInteger(l.n) && l.n > 0)) return null;
  return lines.reduce((sum, l) => sum + l.unitPriceCents * l.n, 0);
}

export const status = (o, now = Date.now()) =>
  o.status === "Enlace" && o.until <= now ? "Caducado" : o.status;
function check(test, msg) {
  if (!test) throw new Error(msg);
}
function clean(v, max = 80, optional = false) {
  check(
    typeof v === "string" && v.trim().length <= max && (optional || v.trim()),
    "Revisa los campos obligatorios y su longitud.",
  );
  return v.trim();
}
function units(n, least = 1) {
  check(
    Number.isSafeInteger(n) && n >= least && n <= 999999,
    "Cantidad no válida.",
  );
  return n;
}
export function apply(state, a, now = Date.now()) {
  const s = structuredClone(state);
  const record = (action, code, n, ref = "", extra = {}) =>
    s.log.unshift({ action, code, n, date: now, ref, product: productSnapshot(find(s, code)), ...extra });
  const stock = (code, n) => {
    const p = find(s, code);
    check(p, "Código no encontrado.");
    const protection = saleProtection(s, p, n);
    check(
      !protection.blocked,
      protection.held
        ? protection.description
        : "No quedan suficientes unidades disponibles de " +
            p.name +
            " (" +
            p.size +
            ").",
    );
    return p;
  };
  switch (a.type) {
    case "branding":
      s.logo = a.logo;
      s.name = clean(a.name, 45);
      break;
    case "name":
      s.name = clean(a.name, 45);
      break;
    case "create":
    case "edit": {
      const code = clean(a.code, 64),
        p = find(s, code);
      const data = {
        code,
        name: clean(a.name),
        size: clean(a.size, 24),
        color: clean(a.color, 35),
        category: clean(a.category, 40),
        min: units(a.min, 0),
      };
      const priceCents = a.priceCents === undefined ? (p?.priceCents ?? null) : a.priceCents;
      check(priceCents === null || hasPrice(priceCents), "Precio no válido.");
      data.priceCents = priceCents;
      if (a.type === "create") {
        check(
          !p &&
            !(/^0\d{12}$/.test(code) && find(s, code.slice(1))) &&
            !(/^\d{12}$/.test(code) && find(s, "0" + code)),
          "El código ya está registrado.",
        );
        s.products.unshift({ ...data, qty: units(a.qty, 0) });
        record("Alta", code, a.qty);
      } else {
        check(p, "No existe el producto.");
        check(
          !deletionBlock(s, code, now) || ["name", "size", "color", "category"].every(key => p[key] === data[key]),
          "Cierra las reservas y los enlaces activos antes de editar la variante.",
        );
        Object.assign(p, data);
        record("Edición", code, 0);
      }
      break;
    }
    case "delete": {
      const code = clean(a.code, 64), p = find(s, code);
      check(p, "No existe el producto.");
      check(!deletionBlock(s, code, now), "No puedes eliminar un producto con reservas o enlaces activos. Ciérralos primero.");
      // Preserve old orders and movements, including data created before snapshots.
      const snapshot = productSnapshot(p);
      for (const o of s.orders) for (const l of o.lines) {
        if (l.code === code && !l.product) l.product = snapshot;
      }
      for (const entry of s.log) if (entry.code === code && !entry.product) entry.product = snapshot;
      record("Eliminación", code, -p.qty, "Producto eliminado del inventario");
      s.products = s.products.filter(item => item.code !== code);
      break;
    }
    case "move": {
      const n = units(a.n),
        add = a.kind === "Entrada";
      check(
        ["Entrada", "Venta", "Retirada"].includes(a.kind),
        "Movimiento incorrecto.",
      );
      const p = stock(a.code, add ? 0 : n);
      p.qty = units(p.qty + (add ? n : -n), 0);
      record(a.kind, p.code, add ? n : -n, clean(a.note || "", 100, true),
        a.kind === "Venta" && hasPrice(p.priceCents) ? { unitPriceCents: p.priceCents, totalCents: p.priceCents * n } : {});
      break;
    }
    case "sale": {
      check(typeof a.saleId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(a.saleId), "Identificador de venta incorrecto.");
      // Repeating the same transaction after a network interruption is safe.
      const prior = s.log.filter(l => l.saleId === a.saleId);
      if (prior.length) {
        check(Array.isArray(a.lines) && a.lines.length === prior.length &&
          prior.every(entry => a.lines.some(l => l && l.code === entry.code && l.n === -entry.n)),
          "Esta venta ya se registró con otras cantidades. Revisa Movimientos.");
        return s;
      }
      check(Array.isArray(a.lines) && a.lines.length > 0 && a.lines.length <= 50, "Selecciona entre 1 y 50 variantes.");
      const seen = new Set();
      const saleLines = a.lines.map(l => {
        const code = clean(l.code, 64), n = units(l.n);
        check(!seen.has(code), "Variante duplicada.");
        seen.add(code);
        const p = stock(code, n);
        check(hasPrice(p.priceCents), "Asigna un precio a " + p.name + " antes de venderlo.");
        return { p, n };
      });
      const ref = "Venta " + a.saleId.slice(0, 8).toUpperCase();
      for (const {p, n} of saleLines) {
        p.qty -= n;
        record("Venta", p.code, -n, ref, { saleId: a.saleId, unitPriceCents: p.priceCents, totalCents: p.priceCents * n });
      }
      break;
    }
    case "order": {
      check(
        a.link === undefined || typeof a.link === "boolean",
        "Tipo de pedido no válido.",
      );
      check(
        ["Instagram", "WhatsApp", "Tienda"].includes(a.channel),
        "Canal no válido.",
      );
      check(
        Array.isArray(a.lines) && a.lines.length && a.lines.length <= 50,
        "Selecciona entre 1 y 50 variantes.",
      );
      const seen = new Set();
      const ref = clean(a.ref, 60);
      const lines = a.lines.map((l) => {
        const code = clean(l.code, 64),
          n = units(l.n);
        check(!seen.has(code), "Variante duplicada.");
        seen.add(code);
        const p = stock(code, n);
        if (!a.link) record("Reserva", code, n, ref);
        return { code, n, product: productSnapshot(p), unitPriceCents: hasPrice(p.priceCents) ? p.priceCents : null };
      });
      const id = crypto.randomUUID();
      s.orders.unshift({
        id,
        ref,
        channel: a.channel,
        lines,
        date: now,
        status: a.link ? "Enlace" : "Reservado",
        ...(a.link
          ? { token: crypto.randomUUID(), until: now + 86400000 }
          : {}),
      });
      break;
    }
    case "confirm": {
      const o = s.orders.find((o) => o.token && o.token === a.token);
      check(o, "Enlace no válido.");
      if (o.status === "Reservado") return s;
      check(status(o, now) === "Enlace", "El enlace ya no está activo.");
      for (const l of o.lines) {
        stock(l.code, l.n);
        record("Reserva", l.code, l.n, o.ref);
      }
      o.status = "Reservado";
      o.confirmed = now;
      break;
    }
    case "finish":
    case "cancel": {
      const o = s.orders.find((o) => o.id === a.id);
      check(
        o &&
          (o.status === "Reservado" ||
            (o.status === "Enlace" && a.type === "cancel")),
        "Pedido ya cerrado o sin confirmar.",
      );
      const finish = a.type === "finish";
      if (o.status === "Reservado")
        for (const l of o.lines) {
          if (finish) find(s, l.code).qty -= l.n;
          record(
            finish ? "Entrega" : "Liberación",
            l.code,
            finish ? -l.n : l.n,
            o.ref,
            finish && hasPrice(l.unitPriceCents) ? { unitPriceCents: l.unitPriceCents, totalCents: l.unitPriceCents * l.n } : {},
          );
        }
      o.status = finish ? "Entregado" : "Cancelado";
      o.closed = now;
      break;
    }
    default:
      throw new Error("Acción no permitida.");
  }
  s.rev++;
  return s;
}
export function preview(s, token) {
  const o = s.orders.find((o) => o.token && o.token === token);
  if (!o) throw new Error("Enlace no válido.");
  return {
    name: s.name,
    status: status(o),
    until: o.until,
    totalCents: orderTotal(o.lines),
    lines: o.lines.map((l) => {
      const p = find(s, l.code), snapshot = l.product || p || { name: "Producto eliminado", color: "", size: "" };
      return {
        name: snapshot.name,
        color: snapshot.color,
        size: snapshot.size,
        n: l.n,
        unitPriceCents: hasPrice(l.unitPriceCents) ? l.unitPriceCents : null,
        ok: !!p && available(s, p) >= l.n,
      };
    }),
  };
}
