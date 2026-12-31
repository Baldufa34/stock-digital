import React, { useState } from "react";
import { ScanBarcode, Plus, Minus, Trash2, ShoppingCart, Smartphone, X, Search } from "lucide-react";
import { saleQuote, hasPrice, available } from "./stock.js";

const currency = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
export const money = (cents: number | null | undefined) => Number.isSafeInteger(cents) ? currency.format(Number(cents) / 100) : "Sin precio";
const label = (p: any) => p ? [p.name, p.color, p.size].filter(Boolean).join(" · ") : "Producto eliminado";
const normalize = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function SaleCart({ state, lines, onAdd, onChange, onClear, onConfirm, Scanner, busy, offline, paired, pairBusy, connect, message }: any) {
  const [camera, setCamera] = useState(false);
  const [query, setQuery] = useState("");
  const [barcode, setBarcode] = useState("");
  const quote = saleQuote(state, lines);
  const disabled = busy || pairBusy;
  function add(code: string) {
    if (disabled) return;
    if (onAdd(code)) { setBarcode(""); setQuery(""); }
    setCamera(false);
  }
  return <div className="sale-cart">
    <div className="sale-top">
      <div><small>Total de la venta</small><strong>{quote.total === null ? "Pendiente" : money(quote.total)}</strong></div>
      <span>{lines.reduce((sum: number, l: any) => sum + l.n, 0)} ud.</span>
    </div>
    {paired ? <p className="remote-status remote-online"><Smartphone /> Móvil conectado. Escanea las etiquetas para añadirlas automáticamente.</p> :
      <button className="outline" type="button" disabled={disabled} onClick={connect}><Smartphone /> Conectar móvil como escáner</button>}
    {camera ? <div className="sale-camera">
      <Scanner onCode={add} submitLabel="Añadir a la venta" />
      <button className="outline" disabled={disabled} onClick={() => setCamera(false)}><X /> Cerrar cámara</button>
    </div> : <button className="outline" disabled={disabled} onClick={() => setCamera(true)}><ScanBarcode /> Escanear {lines.length ? "otro producto" : "producto"}</button>}
    <form className="sale-code" onSubmit={(e) => {e.preventDefault(); if (barcode.trim()) add(barcode.trim());}}>
      <label>Código de barras<input value={barcode} onChange={(e) => setBarcode(e.target.value)} maxLength={64} placeholder="Escribe o pega el código" disabled={disabled} required /></label>
      <button type="submit" className="outline" disabled={disabled || !barcode.trim()}><Plus /> Añadir</button>
    </form>
    <label>Buscar producto<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre, variante o código" disabled={disabled} /></label>
    {query.trim() && <div className="choices sale-choices">
      {state.products.filter((p: any) => normalize(label(p) + " " + p.code).includes(normalize(query.trim()))).slice(0, 12).map((p: any) =>
        <button key={p.code} type="button" disabled={disabled || available(state, p) <= (lines.find((l: any) => l.code === p.code)?.n || 0)} onClick={() => add(p.code)}>
          <span>{label(p)}<small>{money(p.priceCents)} · {available(state, p)} disponibles</small></span><Plus />
        </button>
      )}
      {!state.products.some((p: any) => normalize(label(p) + " " + p.code).includes(normalize(query.trim()))) && <p>Sin coincidencias.</p>}
    </div>}
    {message && <p className={message.ok ? "sale-feedback" : "error"} role="status">{message.text}</p>}
    {!lines.length && <div className="sale-empty"><ShoppingCart /><b>Tu venta está vacía</b><p>Escanea una etiqueta o busca un producto para empezar.</p></div>}
    {quote.items.map((l: any) => <div className="sale-item" key={l.code}>
      <div className="sale-item-head"><div><b>{label(l.product)}</b><small>{l.code} · {money(l.product?.priceCents)} / ud.</small></div><b>{l.subtotal === null ? "—" : money(l.subtotal)}</b></div>
      <div className="sale-item-actions">
        <div className="sale-qty">
          <button type="button" className="icon" aria-label="Restar unidad" disabled={disabled || l.n <= 1} onClick={() => onChange(l.code, l.n - 1)}><Minus /></button>
          <strong aria-label="Unidades">{l.n}</strong>
          <button type="button" className="icon" aria-label="Sumar unidad" disabled={disabled || l.n >= l.free || l.n >= 999999} onClick={() => onChange(l.code, l.n + 1)}><Plus /></button>
        </div>
        <small>{l.free} disponibles{l.held ? " · " + l.held + " reservadas" : ""}</small>
        <button className="icon danger" aria-label="Quitar producto" disabled={disabled} onClick={() => onChange(l.code, 0)}><Trash2 /></button>
      </div>
      {l.n > l.free && <p className="error">No hay suficientes unidades libres. Reduce la cantidad.</p>}
      {!hasPrice(l.product?.priceCents) && <p className="error">Asigna el precio en la ficha del producto antes de confirmar.</p>}
    </div>)}
    {offline && <p className="error">Sin conexión. No puedes confirmar la venta.</p>}
    <div className="sale-footer">
      <div><b>Total</b><strong>{quote.total === null ? "Pendiente" : money(quote.total)}</strong></div>
      <button className="primary" disabled={!quote.valid || offline || disabled} onClick={onConfirm}><ShoppingCart /> {busy ? "Registrando venta…" : "Confirmar venta"}</button>
      {!!lines.length && <button className="outline" disabled={disabled} onClick={onClear}><Trash2 /> Vaciar carrito</button>}
      <small>El stock se descuenta solo al confirmar. No se realiza ningún cobro electrónico.</small>
    </div>
  </div>;
}
