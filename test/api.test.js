import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/stock.js";

async function request(body, headers = {}) {
  const response = {
    code: 200,
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(value) {
      return { code: this.code, value };
    },
  };
  return handler(
    {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
    },
    response,
  );
}
test("solo ofrece demo sin configuración y rechaza accesos sin clave", async () => {
  delete process.env.DATABASE_URL;
  delete process.env.STOCK_KEY;
  assert.deepEqual((await request({ type: "mode" })).value, { mode: "demo" });
  process.env.DATABASE_URL = "postgres://localhost:5000/test";
  assert.equal((await request({ type: "mode" })).code, 503);
  process.env.STOCK_KEY = "x".repeat(32);
  assert.equal((await request({ type: "mode" })).value.mode, "cloud");
  for (const type of ["read", "write", "other"])
    assert.equal((await request({ type })).code, 401);
  assert.equal((await request({ type: "confirm", token: "" })).code, 400);
});
