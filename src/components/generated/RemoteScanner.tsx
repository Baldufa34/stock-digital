import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, ScanBarcode, Smartphone, Check, RefreshCw } from "lucide-react";
import { api } from "../../lib-api";
import { Brand } from "../../Account";

export function PairingQR({ url }: { url: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let alive = true;
    fail(false);
    import("@zxing/browser").then(({ BrowserQRCodeSvgWriter }) => {
      if (!alive || !box.current) return;
      const svg = new BrowserQRCodeSvgWriter().write(url, 208, 208);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Código QR para conectar el móvil");
      box.current.replaceChildren(svg);
    }).catch(() => { if (alive) fail(true); });
    return () => { alive = false; };
  }, [url]);
  return <div className="remote-qr" ref={box}>{failed ? "Abre el enlace de conexión en el móvil." : null}</div>;
}

export function RemoteMobile({ token, Scanner }: { token: string; Scanner: any }) {
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [pending, setPending] = useState<{code: string; id: string} | null>(null);
  const sending = useRef(false);
  async function connect() {
    setBusy(true); setError("");
    try {
      await api({ type: "scanConnect", token });
      setConnected(true);
    } catch (e: any) {
      setError(e.message);
      if (e.status === 410) setExpired(true);
    } finally { setBusy(false); }
  }
  async function transmit(event: {code: string; id: string}) {
    if (sending.current) return;
    sending.current = true;
    setCamera(false); setPending(event); setBusy(true); setError(""); setMessage("");
    try {
      await api({ type: "scanSend", token, code: event.code, eventId: event.id });
      setPending(null); setMessage(event.code);
    } catch (e: any) {
      setError(e.message);
      if (e.status === 410) setExpired(true);
    } finally { setBusy(false); sending.current = false; }
  }
  return <div className="sd center"><section className="card remote-mobile">
    <Brand />
    <div className="remote-mobile-title"><Smartphone /><h2>Escáner móvil</h2></div>
    {!connected ? <p>Conecta este móvil con el ordenador para enviar códigos de barras. No necesitas instalar una aplicación.</p> : <p className="remote-status"><Check /> Conectado · Envía códigos al ordenador</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {expired ? <p>Genera un nuevo QR en el ordenador para volver a conectar.</p> : !connected ?
      <button className="primary" disabled={busy} onClick={connect}>Conectar con el ordenador <ArrowRight /></button> :
      camera ? <><Scanner onCode={(code: string) => transmit({code: code.trim(), id: crypto.randomUUID()})} submitLabel="Enviar código al ordenador" /><button className="outline" onClick={() => setCamera(false)}>Cerrar cámara</button></> :
      pending ? <><div className="remote-code"><ScanBarcode /><strong>{pending.code}</strong></div><button className="primary" disabled={busy} onClick={() => transmit(pending)}><RefreshCw /> {busy ? "Enviando…" : "Reintentar envío"}</button><button className="outline" disabled={busy} onClick={() => {setPending(null); setError(""); setCamera(true);}}>Escanear otro código</button></> :
      <>{message && <div className="remote-success" role="status"><Check /><div><b>Código enviado</b><small>{message} · Revisa el producto o la venta en el ordenador.</small></div></div>}<button className="primary" onClick={() => {setMessage(""); setCamera(true);}}><ScanBarcode /> {message ? "Escanear otro producto" : "Activar cámara"}</button></>}
    <small>Este enlace solo permite enviar códigos de barras. El stock se modifica desde el ordenador.</small>
  </section></div>;
}
