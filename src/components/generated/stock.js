// Motor compartido por la demo, la API y las pruebas. Cada código identifica una variante.
export const empty = () => ({
  rev: 0,
  name: "Mi tienda",
  products: [],
  orders: [],
  log: [],
});
export function demo() {
  const s = empty();
  const names = [
    "Blazer de lino",
    "Vaquero recto",
    "Bolso de piel",
    "Camisa Oxford",
    "Vestido midi",
    "Mocasines clásicos",
    "Jersey de punto",
    "Camiseta de rayas",
    "Pantalón de pinzas",
  ];
  const colors = [
    "Arena",
    "Azul claro",
    "Cuero",
    "Blanco",
    "Verde",
    "Negro",
    "Burdeos",
    "Marino",
    "Crudo",
  ];
  const category = [
    "Chaquetas",
    "Pantalones",
    "Accesorios",
    "Camisas",
    "Vestidos",
    "Calzado",
    "Jerséis",
    "Camisetas",
    "Pantalones",
  ];
  s.products = names.map((name, i) => ({
    name,
    code: "84370000000" + String(i + 1) + [3, 0, 7, 4, 1, 8, 5, 2, 9][i],
    size: ["M", "38", "Única", "S", "M", "39", "L", "S", "40"][i],
    color: colors[i],
    category: category[i],
    qty: [12, 3, 6, 0, 9, 2, 7, 15, 4][i],
    min: 2,
    photo: i,
  }));
  for (const [i, n, ref, channel] of [
    [0, 2, "Pedido 102", "Instagram"],
    [1, 1, "Pedido 103", "WhatsApp"],
    [4, 1, "Pedido 104", "Instagram"],
  ]) {
    const p = s.products[i];
    s.orders.unshift({
      id: String(i),
      ref,
      channel,
      lines: [{ code: p.code, n }],
      status: "Reservado",
      date: Date.now() - i * 60000,
    });
    s.log.unshift({
      date: Date.now() - i * 60000,
      action: "Reserva",
      code: p.code,
      n,
      ref,
    });
  }
  return s;
}
export function reserved(s, code) {
  return s.orders.reduce(
    (v, o) =>
      v +
      (o.status === "Reservado"
        ? o.lines.find((l) => l.code === code)?.n || 0
        : 0),
    0,
  );
}
export const available = (s, p) => p.qty - reserved(s, p.code);
export const find = (s, code) => s.products.find((p) => p.code === code);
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
  const record = (action, code, n, ref = "") =>
    s.log.unshift({ action, code, n, date: now, ref });
  const stock = (code, n) => {
    const p = find(s, code);
    check(p, "Código no encontrado.");
    check(
      available(s, p) >= n,
      "No quedan suficientes unidades disponibles de " +
        p.name +
        " (" +
        p.size +
        ").",
    );
    return p;
  };
  switch (a.type) {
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
          !s.orders.some(
            (o) =>
              ["Reservado", "Enlace"].includes(status(o, now)) &&
              o.lines.some((l) => l.code === code),
          ),
          "Cierra las reservas y los enlaces activos antes de editar la variante.",
        );
        Object.assign(p, data);
        record("Edición", code, 0);
      }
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
      record(a.kind, p.code, add ? n : -n, clean(a.note || "", 100, true));
      break;
    }
    case "order": {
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
        stock(code, n);
        if (!a.link) record("Reserva", code, n, ref);
        return { code, n };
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
    lines: o.lines.map((l) => {
      const p = find(s, l.code);
      return {
        name: p.name,
        color: p.color,
        size: p.size,
        n: l.n,
        ok: available(s, p) >= l.n,
      };
    }),
  };
}
