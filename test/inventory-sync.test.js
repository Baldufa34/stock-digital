import test from "node:test";
import assert from "node:assert/strict";
import { createInventoryReader, checkInventory } from "../src/inventory-sync.js";
import { operate } from "../server/operations.js";
const state = {rev: 1, products:[], orders:[], log:[]};
test("comprobación de escaneo y sondeo comparten solo una consulta en curso", async () => {
  let calls = 0, release;
  const read = createInventoryReader(async data => {
    assert.deepEqual(data,{type:"read"});
    calls++;
    return new Promise(resolve => { release = resolve; });
  });
  const a = read(), b = read();
  assert.equal(a,b);
  await Promise.resolve();
  assert.equal(calls,1);
  release({state});
  assert.equal((await a).state,state);
  const c = read();
  assert.notEqual(c,a);
  await Promise.resolve();
  assert.equal(calls,2);
  release({state:{...state,rev:2}});
  assert.equal((await c).state.rev,2);
});
test("el escaneo reintenta un fallo temporal y solo habilita una consulta válida", async () => {
  let calls=0;
  const read = createInventoryReader(async () => {if (++calls === 1) throw Object.assign(Error("sin respuesta"),{status:503}); return {state};});
  const result = await checkInventory(read,{delay:async()=>{}});
  assert.equal(calls,2);
  assert.equal(result.state.rev,1);
  await assert.rejects(() => checkInventory(createInventoryReader(async()=>({same:true})),{delay:async()=>{}}),/incompleta/);
});
test("un fallo permanente no simula disponibilidad y una sesión no válida no se reintenta", async () => {
  let calls=0;
  const reader = createInventoryReader(async()=>{calls++; throw Object.assign(Error("sin permiso"),{status:403});});
  await assert.rejects(()=>checkInventory(reader,{delay:async()=>{}}),/sin permiso/);
  assert.equal(calls,1);
  calls=0;
  const failed = createInventoryReader(async()=>{calls++;throw Error("sin conexión");});
  await assert.rejects(()=>checkInventory(failed,{delay:async()=>{}}),/sin conexión/);
  assert.equal(calls,2);
});
test("lectura de inventario usa pertenencia y tienda activa sin adquirir bloqueo de escritura", async () => {
  const tenantId = crypto.randomUUID(), user = {id:crypto.randomUUID()};
  let rows = [{data:state,role:"owner"}];
  const sql = async (strings,...values) => {
    assert.match(strings.join("?"), /join stock_private.members/);
    assert.match(strings.join("?"), /t.active=true/);
    assert.doesNotMatch(strings.join("?"),/for update/i);
    assert.deepEqual(values,[tenantId,user.id]);
    return rows;
  };
  sql.begin = () => { throw Error("No debe iniciar transacción de escritura"); };
  assert.deepEqual((await operate(sql,{type:"read",tenantId},user,null)).body,{state,role:"owner"});
  assert.deepEqual((await operate(sql,{type:"read",tenantId,rev:1},user,null)).body,{same:true});
  rows = [];
  assert.equal((await operate(sql,{type:"read",tenantId},user,null)).status,403);
  assert.equal((await operate(sql,{type:"read",tenantId},null,null)).status,401);
});
