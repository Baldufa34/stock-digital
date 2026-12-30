import test from "node:test";
import assert from "node:assert/strict";
import {
  apply,
  available,
  empty,
  preview,
  find,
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
