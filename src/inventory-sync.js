// Shares only in-flight reads. No stale cache or fabricated availability.
export function createInventoryReader(send) {
  let pending;
  return function read() {
    if (!pending) {
      pending = Promise.resolve().then(() => send({type:"read"})).then(result => {
        if (!result?.state || !Array.isArray(result.state.products) || !Array.isArray(result.state.orders) || !Number.isSafeInteger(result.state.rev))
          throw Error("Respuesta de inventario incompleta.");
        return result;
      }).finally(() => { pending = undefined; });
    }
    return pending;
  };
}

export async function checkInventory(read, {alive = () => true, delay = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  let error;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!alive()) return null;
    try {
      return await read();
    } catch (e) {
      if (e?.status === 401 || e?.status === 403 || (e?.status >= 400 && e?.status < 500 && e.status !== 429)) throw e;
      error = e;
      if (!attempt) await delay(500);
    }
  }
  if (!alive()) return null;
  throw error;
}
