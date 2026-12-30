export async function api(data: any, token = "") {
  const res = await fetch("/api/stock", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(18000),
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
}
export function inviteUrl(token: string) {
  return location.origin + "/?invite=" + encodeURIComponent(token);
}
export async function copy(text: string) {
  await navigator.clipboard.writeText(text);
}
