export async function api(data: any, token = "") {
  // AbortController + a timer also works on older mobile browsers that do not
  // implement AbortSignal.timeout. Never retry a write automatically.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 19000);
  try {
    const res = await fetch("/api/stock", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
      cache: "no-store",
      signal: controller.signal,
    });
    const result = await res
      .json()
      .catch(() => ({ error: "Servicio no disponible. Inténtalo de nuevo." }));
    if (!res.ok && !result.state)
      throw Object.assign(
        new Error(result.error || "No se pudo completar la operación."),
        { status: res.status },
      );
    return result;
  } catch (e: any) {
    if (controller.signal.aborted) throw Object.assign(new Error("El servidor tarda en responder. Vuelve a intentarlo."), { status: 503 });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export function inviteUrl(token: string) {
  return location.origin + "/?invite=" + encodeURIComponent(token);
}
export async function copy(text: string) {
  await navigator.clipboard.writeText(text);
}
