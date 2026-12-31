import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { connectDatabase } from "../server/database.js";
import { operate } from "../server/operations.js";
const dbUrl = process.env.TEST_DATABASE_URL;
test(
  "aislamiento, invitaciones, permisos, suspensión y concurrencia",
  { skip: !dbUrl },
  async () => {
    const db = await connectDatabase(dbUrl);
    try {
      const u = (email) => ({ id: randomUUID(), email });
      const admin = u("admin@example.test"),
        a = u("a@example.test"),
        b = u("b@example.test"),
        staff = u("staff@example.test"),
        visitor = u("visitor@example.test");
      const call = (user, body) => operate(db, body, user, admin.id);
      const create = (user, name, email) =>
        call(user, { type: "createTenant", name, email });
      assert.equal(
        (await create(visitor, "Intruso", visitor.email)).status,
        403,
      );
      assert.equal((await call(a, { type: "admin" })).status, 403);
      const A = (await create(admin, "Tienda A", a.email)).body,
        B = (await create(admin, "Tienda B", b.email)).body;
      const claim = (user, token) => call(user, { type: "claim", token });
      assert.equal((await claim(b, A.invite)).status, 403);
      assert.equal((await claim(a, A.invite)).status, 200);
      assert.equal((await claim(a, A.invite)).status, 404);
      assert.equal((await claim(b, B.invite)).status, 200);
      const read = (user, id) => call(user, { type: "read", tenantId: id });
      const write = (user, id, rev, action) =>
        call(user, { type: "write", tenantId: id, rev, action });
      assert.equal((await read(a, B.id)).status, 403);
      assert.equal((await read(b, A.id)).status, 403);
      assert.equal((await read(admin, A.id)).status, 403);
      const state = (await read(a, A.id)).body.state;
      assert.deepEqual(state.products, []);
      assert.deepEqual(state.orders, []);
      assert.deepEqual(state.log, []);
      assert.equal(
        (await call(a, { type: "workspaces" })).body.shops.length,
        1,
      );
      const product = {
        type: "create",
        code: "012345",
        name: "Prenda real",
        size: "M",
        color: "Negro",
        category: "Ropa",
        qty: 1,
        min: 1,
      };
      assert.equal((await write(a, A.id, 0, product)).status, 200);
      assert.equal((await write(a, B.id, 0, product)).status, 403);
      assert.equal((await read(b, B.id)).body.state.products.length, 0);
      assert.equal(
        (await write(b, B.id, 0, { ...product, qty: 5 })).status,
        200,
      );
      const scanner = (await call(a, { type: "scanStart", tenantId: A.id })).body;
      assert.ok(scanner.token && scanner.id);
      assert.equal((await call(b, { type: "scanPoll", tenantId: A.id, id: scanner.id })).status, 403);
      assert.equal((await call(b, { type: "scanPoll", tenantId: B.id, id: scanner.id })).status, 410);
      assert.equal((await call(null, { type: "scanConnect", token: scanner.token })).status, 200);
      const eventId = randomUUID();
      const scan = { type: "scanSend", token: scanner.token, code: product.code, eventId };
      assert.equal((await call(null, scan)).status, 200);
      assert.equal((await call(null, {...scan, eventId: randomUUID()})).status, 409);
      const result = await call(a, { type: "scanPoll", tenantId: A.id, id: scanner.id });
      assert.deepEqual(result.body.pending, { id: eventId, code: product.code });
      assert.equal((await read(a, A.id)).body.state.rev, 1);
      assert.equal((await call(a, { type: "scanAck", tenantId: A.id, id: scanner.id, eventId })).status, 200);
      assert.equal((await call(null, scan)).status, 200);
      assert.equal((await call(a, { type: "scanPoll", tenantId: A.id, id: scanner.id })).body.pending, null);
      assert.equal((await call(a, { type: "scanStop", tenantId: A.id, id: scanner.id })).status, 200);
      assert.equal((await call(null, scan)).status, 410);
      const invite = await call(a, {
        type: "invite",
        tenantId: A.id,
        email: staff.email,
      });
      assert.equal(invite.status, 200);
      assert.equal(
        (await call(b, { type: "team", tenantId: A.id })).status,
        403,
      );
      assert.equal((await claim(staff, invite.body.invite)).status, 200);
      assert.equal((await read(staff, A.id)).body.role, "employee");
      assert.equal((await write(staff, A.id, 1, { type: "delete", code: product.code })).status, 403);
      assert.equal(
        (await write(staff, A.id, 1, { type: "name", name: "Sin permiso" }))
          .status,
        403,
      );
      assert.equal(
        (
          await call(staff, {
            type: "invite",
            tenantId: A.id,
            email: visitor.email,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call(staff, {
            type: "setActive",
            tenantId: A.id,
            active: false,
          })
        ).status,
        403,
      );
      const order = {
        type: "order",
        ref: "P1",
        channel: "Instagram",
        lines: [{ code: product.code, n: 1 }],
        link: true,
      };
      const x = await write(staff, A.id, 1, order),
        y = await write(a, A.id, 2, { ...order, ref: "P2" });
      assert.equal(x.status, 200);
      assert.equal(y.status, 200);
      const tokens = [x, y].map((r) => r.body.state.orders[0].token);
      const attempts = await Promise.all(
        tokens.map((token) =>
          call(null, { type: "confirm", token, tenantId: B.id }),
        ),
      );
      assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await read(b, B.id)).body.state.products[0].qty, 5);
      assert.equal((await read(b, B.id)).body.state.orders.length, 0);
      assert.equal(
        (
          await call(null, {
            type: "preview",
            token: tokens[0],
            tenantId: B.id,
          })
        ).body.order.name,
        "Tienda A",
      );
      const blocked = await write(a, A.id, 4, {
        type: "move",
        code: product.code,
        n: 1,
        kind: "Venta",
      });
      assert.equal(blocked.status, 409);
      assert.match(blocked.body.error, /reservada/);
      const stale = await write(a, A.id, 3, {
        type: "move",
        code: product.code,
        n: 1,
        kind: "Venta",
      });
      assert.equal(stale.status, 409);
      assert.match(stale.body.error, /reservada/);
      assert.equal(stale.body.state.rev, 4);
      assert.equal(stale.body.state.products[0].qty, 1);
      assert.equal(
        (
          await call(a, {
            type: "removeMember",
            tenantId: A.id,
            userId: staff.id,
          })
        ).status,
        200,
      );
      assert.equal((await read(staff, A.id)).status, 403);
      assert.equal(
        (
          await call(admin, {
            type: "setActive",
            tenantId: A.id,
            active: false,
          })
        ).status,
        200,
      );
      assert.equal((await read(a, A.id)).status, 403);
      assert.equal(
        (await call(null, { type: "preview", token: tokens[0] })).status,
        404,
      );
      assert.equal((await read(b, B.id)).status, 200);
      assert.equal(
        (await call(admin, { type: "setActive", tenantId: A.id, active: true }))
          .status,
        200,
      );
      assert.equal((await read(a, A.id)).body.state.products[0].qty, 1);
      assert.equal(
        (await call(a, { type: "removeMember", tenantId: A.id, userId: a.id }))
          .status,
        404,
      );
    } finally {
      await db.end();
    }
  },
);
