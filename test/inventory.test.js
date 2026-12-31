import test from "node:test";
import assert from "node:assert/strict";
import {
  apply,
  available,
  empty,
  preview,
  find,
  saleProtection,
} from "../src/components/generated/stock.js";
const item = {
  type: "create",
  code: "001",
  name: "Pantalón",
  color: "Verde",
  size: "M",
  category: "Moda",
  min: 1,
  qty: 1,
};
const sale = { type: "move", code: "001", n: 1, kind: "Venta" };
const order = {
  type: "order",
  ref: "P1",
  channel: "Instagram",
  lines: [{ code: "001", n: 1 }],
};
const seed = () => apply(empty(), item);
const free = (s) => available(s, find(s, "001"));
test("no se puede vender la última prenda reservada y cancelar la libera", () => {
  const s = apply(seed(), order);
  assert.equal(free(s), 0);
  assert.throws(() => apply(s, sale));
  const next = apply(s, { type: "cancel", id: s.orders[0].id });
  assert.equal(free(next), 1);
  assert.equal(free(apply(next, sale)), 0);
});
test("entrega una sola vez", () => {
  const s = apply(seed(), order),
    finish = { type: "finish", id: s.orders[0].id };
  const done = apply(s, finish);
  assert.equal(done.products[0].qty, 0);
  assert.equal(free(done), 0);
  assert.throws(() => apply(done, finish));
});
test("enlace caduca, no reserva hasta confirmar y no permite venta doble", () => {
  let s = apply(seed(), { ...order, link: true });
  const token = s.orders[0].token;
  assert.equal(free(s), 1);
  assert.throws(() => apply(s, { type: "confirm", token }, s.orders[0].until));
  assert.throws(() => apply(apply(s, sale), { type: "confirm", token }));
  const confirmed = apply(s, { type: "confirm", token });
  assert.equal(free(confirmed), 0);
  assert.deepEqual(apply(confirmed, { type: "confirm", token }), confirmed);
  assert.equal(preview(s, token).ref, undefined);
});
test("variantes independientes y pedidos atómicos", () => {
  const a = apply(seed(), { ...item, code: "002", size: "L", qty: 0 });
  assert.throws(() => apply(a, item));
  assert.throws(() =>
    apply(a, { ...order, lines: [...order.lines, { code: "002", n: 1 }] }),
  );
  assert.equal(free(a), 1);
  assert.throws(() =>
    apply(a, { ...order, lines: [...order.lines, ...order.lines] }),
  );
  for (const n of [0, -1, 1.1, "1"])
    assert.throws(() => apply(a, { ...sale, n }));
});
test("dos enlaces compiten por una unidad, cancelar el ganador permite confirmar el otro", () => {
  const first = apply(seed(), { ...order, link: true });
  const second = apply(first, {
    ...order,
    link: true,
    ref: "P2",
    channel: "WhatsApp",
  });
  const [a, b] = second.orders;
  const locked = apply(second, { type: "confirm", token: a.token });
  assert.throws(() => apply(locked, { type: "confirm", token: b.token }));
  assert.equal(free(locked), 0);
  const released = apply(locked, { type: "cancel", id: a.id });
  assert.equal(free(apply(released, { type: "confirm", token: b.token })), 0);
  assert.throws(() => apply(released, { type: "confirm", token: a.token }));
});
test("no duplica el mismo código leído como UPC o como EAN con cero inicial", () => {
  const s = apply(empty(), { ...item, code: "036000291452" });
  assert.throws(() => apply(s, { ...item, code: "0036000291452" }));
});

test("avisa de las reservas, identifica cada pedido y permite solo las unidades libres", () => {
  const initial = apply(empty(), { ...item, qty: 3 });
  const held = apply(initial, order);
  const twoHeld = apply(held, { ...order, ref: "P2", channel: "WhatsApp" });
  const warning = saleProtection(twoHeld, find(twoHeld, item.code), 1);
  assert.equal(warning.held, 2);
  assert.equal(warning.free, 1);
  assert.equal(warning.blocked, false);
  assert.equal(warning.title, "Atención: reserva activa");
  assert.deepEqual(
    warning.orders.map(({ ref, channel, n }) => ({ ref, channel, n })),
    [
      { ref: "P2", channel: "WhatsApp", n: 1 },
      { ref: "P1", channel: "Instagram", n: 1 },
    ],
  );
  assert.equal(
    saleProtection(twoHeld, find(twoHeld, item.code), 2).blocked,
    true,
  );
  assert.throws(() => apply(twoHeld, { ...sale, n: 2 }), /unidades reservadas/);
  const sold = apply(twoHeld, sale);
  const blocked = saleProtection(sold, find(sold, item.code), 1);
  assert.equal(blocked.free, 0);
  assert.equal(blocked.title, "Venta bloqueada");
  assert.equal(blocked.blocked, true);
  assert.throws(() => apply(sold, sale), /unidades reservadas/);
  assert.equal(
    saleProtection(sold, find(sold, item.code), 1, "Retirada").blocked,
    true,
  );
  assert.equal(
    saleProtection(sold, find(sold, item.code), 1, "Entrada").blocked,
    false,
  );
  assert.equal(apply(sold, { ...sale, kind: "Entrada" }).products[0].qty, 3);
});

test("los enlaces pendientes y los pedidos cerrados no aparecen como reservas activas", () => {
  const pending = apply(seed(), { ...order, link: true });
  assert.equal(saleProtection(pending, find(pending, item.code)).held, 0);
  const confirmed = apply(pending, {
    type: "confirm",
    token: pending.orders[0].token,
  });
  assert.equal(saleProtection(confirmed, find(confirmed, item.code)).held, 1);
  for (const type of ["finish", "cancel"]) {
    const closed = apply(confirmed, { type, id: confirmed.orders[0].id });
    const protection = saleProtection(closed, find(closed, item.code));
    assert.equal(protection.held, 0);
    assert.deepEqual(protection.orders, []);
    assert.equal(protection.title, "");
    assert.equal(protection.free, type === "cancel" ? 1 : 0);
  }
});

test("eliminar respeta reservas y enlaces activos, conserva pedidos y movimientos", () => {
  const remove = { type: "delete", code: item.code };
  const reserved = apply(seed(), order);
  assert.throws(() => apply(reserved, remove), /reservas o enlaces activos/);
  const pending = apply(seed(), { ...order, link: true });
  assert.throws(() => apply(pending, remove), /reservas o enlaces activos/);
  const closed = apply(reserved, { type: "cancel", id: reserved.orders[0].id });
  // Simulate older entries without a product snapshot.
  for (const l of closed.orders[0].lines) delete l.product;
  for (const l of closed.log) delete l.product;
  const deleted = apply(closed, remove);
  assert.equal(deleted.products.length, 0);
  assert.equal(deleted.orders[0].lines[0].product.name, item.name);
  assert.equal(deleted.log[0].action, "Eliminación");
  assert.equal(deleted.log[0].n, -1);
  assert.equal(deleted.log[0].product.name, item.name);
  assert.equal(deleted.log.length, closed.log.length + 1);
  assert.equal(deleted.rev, closed.rev + 1);
  assert.throws(() => apply(deleted, remove));
  const recreated = apply(deleted, { ...item, name: "Otra prenda" });
  assert.equal(recreated.orders[0].lines[0].product.name, item.name);
  assert.equal(recreated.log[1].product.name, item.name);
  const expired = apply(pending, remove, pending.orders[0].until);
  assert.equal(expired.products.length, 0);
  assert.equal(preview(expired, pending.orders[0].token).lines[0].name, item.name);
  assert.equal(preview(expired, pending.orders[0].token).lines[0].ok, false);
});

test("precios en céntimos exactos y productos antiguos sin precio", async () => {
  const {parsePrice, hasPrice} = await import("../src/components/generated/stock.js");
  assert.equal(parsePrice("19,95"), 1995);
  assert.equal(parsePrice("0.10"), 10);
  assert.equal(parsePrice("2"), 200);
  assert.equal(parsePrice("0"), 0);
  assert.equal(parsePrice(""), null);
  for (const bad of ["-1", "1.999", "1e2", "9999999", "hola", "2,"]) assert.throws(() => parsePrice(bad));
  assert.equal(hasPrice(null), false);
  assert.equal(hasPrice(0), true);
  assert.throws(() => apply(empty(), {...item, priceCents: 2.5}), /Precio/);
  const old = seed();
  assert.equal(old.products[0].priceCents, null);
  const edited = apply(old, {...item, type:"edit", priceCents:1995});
  assert.equal(find(edited, item.code).priceCents, 1995);
  const editWithoutPrice = apply(edited, {...item, type:"edit"});
  assert.equal(find(editWithoutPrice, item.code).priceCents, 1995);
});
test("venta múltiple calcula total exacto, descuenta todo y registra importe sin duplicar", async () => {
  const {saleQuote} = await import("../src/components/generated/stock.js");
  const s = apply(apply(empty(), {...item, qty:3, priceCents:1995}), {...item, code:"002", qty:4, priceCents:1010});
  const action = {type:"sale", saleId:crypto.randomUUID(), lines:[{code:"001",n:2},{code:"002",n:3}]};
  const quote = saleQuote(s, action.lines);
  assert.equal(quote.total, 7020);
  assert.equal(quote.valid, true);
  const next = apply(s, action);
  assert.equal(find(next,"001").qty, 1);
  assert.equal(find(next,"002").qty, 1);
  const movements = next.log.filter(l => l.saleId === action.saleId);
  assert.equal(movements.length, 2);
  assert.equal(movements.reduce((sum,l) => sum+l.totalCents,0), 7020);
  assert.deepEqual(apply(next, action), next);
  assert.throws(() => apply(next, {...action, lines:[{code:"001",n:1},{code:"002",n:3}]}), /ya se registró/);
  assert.equal(next.rev, s.rev + 1);
});
test("una venta múltiple es atómica, no vende reservas ni productos sin precio", async () => {
  const {saleQuote, lookupBarcode} = await import("../src/components/generated/stock.js");
  let s = apply(apply(empty(), {...item, priceCents:110, qty:2}), {...item, code:"002", priceCents:200, qty:1});
  s = apply(s, {...order, lines:[{code:"002",n:1}]});
  const action = {type:"sale", saleId:crypto.randomUUID(), lines:[{code:"001",n:1},{code:"002",n:1}]};
  assert.equal(saleQuote(s,action.lines).valid, false);
  assert.throws(() => apply(s,action), /unidades reservadas/);
  assert.equal(find(s,"001").qty,2);
  assert.equal(find(s,"002").qty,1);
  assert.throws(() => apply(seed(), {...action, lines:[{code:"001",n:1}]}), /precio/);
  assert.throws(() => apply(s, {...action, lines:[{code:"001",n:1},{code:"001",n:1}]}), /duplicada/);
  const withUPC = apply(empty(), {...item, code:"036000291452",priceCents:0});
  assert.equal(lookupBarcode(withUPC,"0036000291452").code,"036000291452");
  assert.equal(saleQuote(withUPC,[{code:"036000291452",n:1}]).total,0);
});
test("el pedido mantiene su importe aunque cambie el precio de la variante", async () => {
  const {orderTotal} = await import("../src/components/generated/stock.js");
  const start = apply(empty(), {...item, priceCents:1499});
  const pending = apply(start, {...order,link:true});
  const changed = apply(pending, {...item,type:"edit",priceCents:2499});
  assert.equal(changed.products[0].priceCents,2499);
  assert.equal(orderTotal(changed.orders[0].lines),1499);
  assert.equal(preview(changed,pending.orders[0].token).totalCents,1499);
  const confirmed = apply(changed,{type:"confirm",token:pending.orders[0].token});
  const finished = apply(confirmed,{type:"finish",id:confirmed.orders[0].id});
  assert.equal(finished.log[0].totalCents,1499);
});
