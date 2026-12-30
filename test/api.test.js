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
test("no hay modo demo; la API exige configuración y autenticación", async () => {
  delete process.env.DATABASE_URL;
  assert.equal((await request({ type: "config" })).code, 503);
  Object.assign(process.env, {
    DATABASE_URL: "postgres://localhost:5000/test",
    SUPABASE_URL: "https://test.example.com",
    SUPABASE_PUBLIC_KEY: "sb_publishable_test",
    PLATFORM_ADMIN_ID: "11111111-1111-4111-8111-111111111111",
  });
  const config = await request({ type: "config" });
  assert.equal(config.value.key, "sb_publishable_test");
  assert.equal(config.value.DATABASE_URL, undefined);
  assert.equal(config.value.PLATFORM_ADMIN_ID, undefined);
  for (const type of [
    "read",
    "write",
    "workspaces",
    "admin",
    "createTenant",
    "claim",
  ])
    assert.equal((await request({ type })).code, 401);
  process.env.SUPABASE_PUBLIC_KEY = "sb_secret_test";
  assert.equal((await request({ type: "config" })).code, 503);
});
