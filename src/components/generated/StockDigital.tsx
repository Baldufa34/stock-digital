import React, { useEffect, useRef, useState } from "react";
import {
  Package,
  Layers,
  Boxes,
  ShoppingBag,
  History,
  Settings,
  ScanBarcode,
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Search,
  SlidersHorizontal,
  Bell,
  Check,
  TriangleAlert,
  Store,
  ArrowUpRight,
  ArrowDownLeft,
  Barcode,
  Ellipsis,
  Menu,
  X,
  Minus,
  HelpCircle,
  ClipboardCheck,
  Link2,
  Copy,
  LogOut,
  Download,
  RefreshCw,
  Camera,
  Trash2,
  ArrowRight,
  Box,
  Send,
  LockKeyhole,
  Clock3,
  Smartphone,
  ShoppingCart,
} from "lucide-react";
import {
  available,
  reserved,
  empty,
  find,
  status,
  saleProtection,
  deletionBlock,
  parsePrice,
  hasPrice,
  lookupBarcode,
  saleQuote,
  orderTotal,
} from "./stock.js";
import "./stock.css";
import { Account, Team, Brand } from "../../Account";
import { api } from "../../lib-api";
import { createInventoryReader, checkInventory } from "../../inventory-sync.js";
import { PairingQR, RemoteMobile } from "./RemoteScanner";
import { SaleCart, money } from "./SaleCart";
import { makeLogo } from "../../logo";
const names = ["Inventario", "Pedidos", "Movimientos", "Alertas"];
const icons = [Boxes, ShoppingBag, History, Bell];
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const fmt = (n: number) =>
  new Date(n).toLocaleString("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  });
const label = (p: any) => p ? [p.name, p.color, p.size].filter(Boolean).join(" · ") : "Producto eliminado";
const wa = (t: string) => "https://wa.me/?text=" + encodeURIComponent(t);
function Photo({ p }: any) {
  return (
    <div className="photo">
      <Package />
    </div>
  );
}
function Scanner({ onCode, submitLabel = "Buscar producto" }: any) {
  const v = useRef<HTMLVideoElement>(null),
    [msg, set] = useState("Iniciando la cámara…");
  useEffect(() => {
    let stream: any,
      control: any,
      timer: any,
      stop = false;
    const got = (x: string) => {
      if (!stop && x) {
        stop = true;
        onCode(x);
      }
    };
    async function start() {
      try {
        const video = v.current!;
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
          },
          audio: false,
        });
        if (stop) {
          stream.getTracks().forEach((t: any) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (stop) return;
        set("Centra las barras en el recuadro y mantén el móvil quieto.");
        if ((window as any).stockReader) {
          control = await (window as any).stockReader(video, got);
          if (stop) control.stop();
        } else {
          const det = new (window as any).BarcodeDetector();
          const read = async () => {
            if (stop) return;
            try {
              const [r] = await det.detect(video);
              if (r) got(r.rawValue);
            } catch {}
            if (!stop) timer = setTimeout(read, 250);
          };
          read();
        }
      } catch {
        if (!stop)
          set(
            "Cámara no disponible. Revisa los permisos y la conexión HTTPS o introduce el código a mano.",
          );
      }
    }
    start();
    return () => {
      stop = true;
      clearTimeout(timer);
      control?.stop();
      stream?.getTracks().forEach((t: any) => t.stop());
    };
  }, []);
  return (
    <>
      <div className="camera">
        <video ref={v} muted playsInline />
        <i />
      </div>
      <p>{msg}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const x = String(new FormData(e.currentTarget).get("code")).trim();
          if (x) onCode(x);
        }}
      >
        <label>
          Código de barras
          <input
            name="code"
            placeholder="Escanea o escribe el código"
            maxLength={64}
            required
          />
        </label>
        <button className="primary">
          {submitLabel} <ArrowRight />
        </button>
      </form>
    </>
  );
}
function ConfirmLink({ token }: any) {
  const [order, set] = useState<any>(),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  async function send(type: string) {
    wait(true);
    error("");
    try {
      const r = await api({ type, token });
      if (!r.order) throw Error("Enlace no disponible.");
      set(r.order);
    } catch (e: any) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    send("preview");
  }, []);
  return (
    <div className="sd center">
      <section className="card">
        <Brand />
        {order && (
          <>
            <h2>{order.name}</h2>
            <p>Tu selección</p>
            {order.lines.map((l: any, i: number) => (
              <div className="line" key={i}>
                <strong>
                  {l.n} × {label(l)}
                  {hasPrice(l.unitPriceCents) && <small>{money(l.unitPriceCents)} / ud.</small>}
                </strong>
                {!l.ok && order.status === "Enlace" && (
                  <small>Sin disponibilidad</small>
                )}
              </div>
            ))}
            {order.totalCents != null && <div className="sale-inline-total"><span>Total del pedido</span><strong>{money(order.totalCents)}</strong></div>}
            {order.status === "Enlace" ? (
              <>
                <p>
                  Disponible para confirmar hasta el {fmt(order.until)}. Al
                  confirmar, la tienda apartará las prendas. No se realizará
                  ningún cobro.
                </p>
                <button
                  className="primary"
                  disabled={busy || order.lines.some((l: any) => !l.ok)}
                  onClick={() => send("confirm")}
                >
                  Confirmar reserva
                </button>
              </>
            ) : (
              <h3>
                {order.status === "Reservado"
                  ? "Reserva confirmada. Coordina la entrega con la tienda."
                  : "Estado del pedido · " + order.status}
              </h3>
            )}
          </>
        )}
        {busy && <p>Consultando…</p>}
        {err && <p className="error">{err}</p>}
      </section>
    </div>
  );
}
function Dialog({ title, close, children }: any) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modalhead">
        <h2>{title}</h2>
        <button className="icon" aria-label="Cerrar" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function ReservationAlert({ protection, onOrder }: any) {
  if (!protection.held) return null;
  return (
    <section
      className={
        "reservation-alert " + (protection.blocked ? "reservation-blocked" : "")
      }
      aria-label="Aviso de reserva"
    >
      <div
        className="reservation-heading"
        role={protection.blocked ? "alert" : "status"}
      >
        <span className="reservation-icon" aria-hidden="true">
          {protection.blocked ? <LockKeyhole /> : <TriangleAlert />}
        </span>
        <div>
          <strong>{protection.title}</strong>
          <p>{protection.description}</p>
        </div>
      </div>
      <div className="reservation-orders">
        <small>Pedidos con unidades apartadas</small>
        <div className="reservation-list">
          {protection.orders.map((order: any) => (
            <button
              type="button"
              className="reservation-order"
              key={order.id}
              onClick={() => onOrder(order)}
              aria-label={`Ver pedido ${order.ref} de ${order.channel}, ${order.n} unidades reservadas`}
            >
              <span>
                <b>{order.ref}</b>
                <small>{order.channel}</small>
              </span>
              <span className="reservation-count">{order.n} ud.</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
export function Panel({ shop, access, exit, logout }: any) {
  const tenantId = shop.id;
  const [s, set] = useState<any>(),
    [mode, modeSet] = useState("loading"),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [toast, tell] = useState(""),
    [offline, down] = useState(false);
  const [checkingStock, setCheckingStock] = useState(false),
    [stockCheckError, setStockCheckError] = useState(""),
    [stockCheckAttempt, retryStockCheck] = useState(0),
    [fromReservation, setFromReservation] = useState(false);
  const [logo, logoSet] = useState(""),
    [logoLoading, logoWait] = useState(false);
  const [role, setRole] = useState(shop.role);
  const send = (data: any) => access({ ...data, tenantId });
  // All scans, periodic refreshes and detail checks share one pending read.
  const accessRef = useRef(access);
  accessRef.current = access;
  const readerRef = useRef<any>(null);
  if (!readerRef.current) readerRef.current = createInventoryReader((data: any) => accessRef.current({...data, tenantId}));
  const readInventory = readerRef.current;
  const [pair, setPair] = useState<any>(null);
  const [paired, setPaired] = useState(false);
  const [pendingScan, setPendingScan] = useState<any>(null);
  const [pairBusy, setPairBusy] = useState(false);
  const [pairError, setPairError] = useState("");
  const handledScan = useRef("");
  const scanLock = useRef(false);
  const [saleLines, setSaleLines] = useState<any[]>([]);
  const saleDraft = useRef<any[]>([]);
  const saleId = useRef(crypto.randomUUID());
  const [saleMessage, setSaleMessage] = useState<any>(null);
  const [returnToSale, setReturnToSale] = useState(false);
  const replaceSale = (items: any[]) => { saleDraft.current = items; setSaleLines(items); };
  const clearSale = () => { replaceSale([]); saleId.current = crypto.randomUUID(); setSaleMessage(null); };
  function addSaleCode(raw: string, inventory = s) {
    const item = lookupBarcode(inventory, raw);
    if (!item) { setSaleMessage({ ok: false, text: "Código no registrado: " + raw + ". Da de alta el producto desde Inventario." }); return false; }
    const current = saleDraft.current;
    const existing = current.find(l => l.code === item.code);
    const count = (existing?.n || 0) + 1;
    const protection = saleProtection(inventory, item, count);
    if (protection.blocked || count > 999999 || (!existing && current.length >= 50)) {
      setSaleMessage({ ok: false, text: protection.held ? protection.description : "No puedes añadir más unidades de " + item.name + " o has alcanzado el límite de variantes." });
      return false;
    }
    replaceSale(existing ? current.map(l => l.code === item.code ? {...l, n: count} : l) : [...current, {code:item.code, n:1}]);
    setSaleMessage({ok: true, text: item.name + " añadido · " + money(item.priceCents)});
    return true;
  }
  const changeSaleQuantity = (c: string, n: number) => {
    replaceSale(n ? saleDraft.current.map(l => l.code === c ? {...l, n} : l) : saleDraft.current.filter(l => l.code !== c));
    setSaleMessage(null);
  };
  const openSale = () => { setReturnToSale(false); popup("Nueva venta"); };
  const pairUrl = pair ? location.origin + "/#escaner/" + pair.token : "";
  const [tab, go] = useState(0),
    [menu, nav] = useState(false),
    [q, search] = useState(""),
    [filter, filterBy] = useState("Todos"),
    [category, cat] = useState(""),
    [page, pg] = useState(0),
    [modal, show] = useState(""),
    [code, select] = useState(""),
    [kind, move] = useState("Venta"),
    [n, qty] = useState(1),
    [lines, cart] = useState<any[]>([]),
    [link, share] = useState(false),
    [url, setUrl] = useState(""),
    [channel, via] = useState("Instagram"),
    [orderId, view] = useState(""),
    [productQuery, psearch] = useState("");
  const update = (v: any) =>
    set((prev: any) => (!prev || v.rev >= prev.rev ? v : prev));
  const popup = (m = "") => {
    show(m);
    if (m === "Ajustes") logoSet(s?.logo || "");
    err("");
    nav(false);
  };
  const navigate = (t: number) => {
    go(t);
    search("");
    filterBy("Todos");
    cat("");
    pg(0);
    popup();
    window.scrollTo(0, 0);
  };
  const detail = (c: string, k = "Venta") => {
    setCheckingStock(true);
    setStockCheckError("");
    retryStockCheck((attempt) => attempt + 1);
    select(c);
    qty(1);
    move(k);
    popup("Ajustar stock");
  };
  const order = (c = "") => {
    cart(c ? [{ code: c, n: 1 }] : []);
    psearch("");
    via("Instagram");
    share(false);
    popup("Nuevo pedido");
  };
  const scan = (x: string) => {
    const a = lookupBarcode(s, x);
    if (a) detail(a.code);
    else {
      select(x);
      popup("Nuevo producto");
    }
  };
  async function startPair() {
    if (pairBusy) return;
    setPairBusy(true); setPairError("");
    try {
      const session = await send({ type: "scanStart" });
      handledScan.current = "";
      setPair(session); setPaired(false); setPendingScan(null);
    } catch (e: any) { setPairError(e.message); }
    finally { setPairBusy(false); }
  }
  async function stopPair() {
    if (!pair || pairBusy) return;
    setPairBusy(true); setPairError("");
    try {
      await send({ type: "scanStop", id: pair.id });
      setPair(null); setPaired(false); setPendingScan(null);
    } catch (e: any) { setPairError(e.message); }
    finally { setPairBusy(false); }
  }
  async function openScan(forSale = false) {
    if (!pair || !pendingScan || busy || pairBusy || scanLock.current) return;
    scanLock.current = true;
    const event = pendingScan;
    setPairBusy(true); setPairError("");
    try {
      const fresh = await checkInventory(readInventory);
      if (!fresh?.state) throw Error("No se pudo verificar el inventario.");
      update(fresh.state);
      await send({ type: "scanAck", id: pair.id, eventId: event.id });
      handledScan.current = event.id;
      setPendingScan(prev => prev?.id === event.id ? null : prev);
      const x = event.code, inventory = fresh.state;
      if (forSale) addSaleCode(x, inventory);
      else {
        const item = lookupBarcode(inventory, x);
        if (item) detail(item.code);
        else { select(x); popup("Nuevo producto"); }
      }
    } catch (e: any) { setPairError(e.message); if (forSale) setSaleMessage({ok:false, text:e.message}); }
    finally { setPairBusy(false); scanLock.current = false; }
  }
  useEffect(() => {
    if (modal === "Nueva venta" && pendingScan && !busy && !pairBusy && !pairError && handledScan.current !== pendingScan.id)
      void openScan(true);
  }, [modal, pendingScan?.id, busy, pairBusy, pairError]);
  useEffect(() => {
    if (!pair?.id) return;
    let alive = true, polling = false;
    const poll = async () => {
      if (polling || !alive) return;
      polling = true;
      try {
        const response = await send({ type: "scanPoll", id: pair.id });
        if (!alive) return;
        setPaired(response.connected);
        setPairError(prev => prev === "No se pudo comprobar la conexión. Reintentando…" ? "" : prev);
        if (response.pending && response.pending.id !== handledScan.current) setPendingScan(response.pending);
      } catch (e: any) {
        if (!alive) return;
        if ([401,403,410].includes(e.status)) {
          setPair(null); setPaired(false); setPendingScan(null);
          setPairError(e.message);
        } else setPairError("No se pudo comprobar la conexión. Reintentando…");
      } finally { polling = false; }
    };
    void poll();
    const timer = setInterval(poll, 1800);
    return () => {
      alive = false; clearInterval(timer);
      // Closing/switching workspaces revokes the private link when possible.
      void send({ type: "scanStop", id: pair.id }).catch(() => {});
    };
  }, [pair?.id, tenantId]);
  useEffect(() => {
    let alive = true;
    async function initial() {
      try {
        const v = await checkInventory(readInventory, {alive: () => alive});
        if (!v) return;
        if (alive) {
          set(v.state);
          setRole(v.role);
          logoSet(v.state.logo || "");
          modeSet("cloud");
        }
      } catch (e: any) {
        if (alive) {
          err(e.message);
          modeSet("error");
        }
      }
    }
    initial();
    return () => {
      alive = false;
    };
  }, [tenantId]);
  useEffect(() => {
    if (mode !== "cloud" || !s) return;
    let alive = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const v = await readInventory();
        if (alive) {
          update(v.state);
          down(false);
          setStockCheckError("");
        }
      } catch (e: any) {
        if (alive) {
          if (e.status === 401 || e.status === 403) {
            exit(e.message);
            return;
          }
          down(true);
        }
      } finally { refreshing = false; }
    };
    const id = setInterval(refresh, 7000);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [mode, tenantId]);
  useEffect(() => {
    if (modal !== "Ajustar stock" || !code) return;
    let alive = true;
    setCheckingStock(true);
    setStockCheckError("");
    (async () => {
      try {
        const response = await checkInventory(readInventory, {alive: () => alive});
        if (alive && response) {
          update(response.state);
          setStockCheckError("");
          down(false);
        }
      } catch (e: any) {
        if (alive) {
          if (e.status === 401 || e.status === 403) {
            exit(e.message);
            return;
          }
          setStockCheckError(
            "La conexión con el inventario no responde. Se volverá a comprobar automáticamente; también puedes pulsar Comprobar de nuevo.",
          );
          down(true);
        }
      } finally {
        if (alive) setCheckingStock(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [modal, code, stockCheckAttempt, tenantId]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => tell(""), 3100);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!busy && s?.log?.some((l: any) => l.saleId === saleId.current)) {
      const total = s.log.filter((l: any) => l.saleId === saleId.current).reduce((sum: number, l: any) => sum + l.totalCents, 0);
      clearSale();
      if (modal === "Nueva venta") popup();
      tell("Venta registrada · " + money(total));
    }
  }, [s?.rev, busy]);
  async function save(action: any) {
    if (busy) return;
    wait(true);
    err("");
    try {
      const r = await send({ type: "write", action, rev: s.rev });
      if (r.state) update(r.state);
      if (r.error) throw Error(r.error);
      if (!r.state) throw Error("No se pudo guardar. Comprueba la conexión.");
      const next = r.state;
      update(next);
      down(false);
      popup();
      if (action.type === "order") {
        navigate(1);
        if (action.link) {
          setUrl(location.origin + "/#pedido/" + next.orders[0].token);
          popup("Compartir enlace");
        }
      }
      if (action.type === "create" || action.type === "delete") navigate(0);
      if (action.type === "sale") {
        const total = next.log.filter((l: any) => l.saleId === action.saleId).reduce((sum: number, l: any) => sum + l.totalCents, 0);
        clearSale();
        tell("Venta registrada · " + money(total));
        return;
      }
      tell(
        action.type === "order"
          ? action.link
            ? "Enlace creado"
            : "Reserva registrada"
          : action.type === "delete" ? "Producto eliminado" : "Cambios guardados",
      );
    } catch (e: any) {
      if (e.status === 401 || e.status === 403) {
        exit(e.message);
        return;
      }
      err(e.message);
    } finally {
      wait(false);
    }
  }
  if (mode !== "cloud" || !s)
    return (
      <div className="sd center">
        <section className="card">
          <Brand />
          <h2>
            {mode === "loading"
              ? "Abriendo inventario…"
              : "No se pudo abrir la tienda"}
          </h2>
          {error && <p className="error">{error}</p>}
          <button className="outline" onClick={() => exit()}>
            Volver a mis espacios
          </button>
        </section>
      </div>
    );
  const rows = s.products.map((p: any) => ({
    ...p,
    free: available(s, p),
    held: reserved(s, p.code),
  }));
  const low = rows.filter((p: any) => p.free <= p.min),
    out = rows.filter((p: any) => !p.free);
  const metrics = [
    ["Stock físico", rows.reduce((v: number, p: any) => v + p.qty, 0), Package],
    [
      "Disponibles",
      rows.reduce((v: number, p: any) => v + p.free, 0),
      ClipboardCheck,
    ],
    [
      "Reservadas",
      rows.reduce((v: number, p: any) => v + p.held, 0),
      ShoppingBag,
    ],
    ["Por reponer", low.length, TriangleAlert],
  ];
  const options = ["Todos", "Disponible", "Stock bajo", "Agotado"];
  const badge = (p: any) => (!p.free ? 3 : p.free <= p.min ? 2 : 1);
  const have = (p: any, x: string) =>
    norm(label(p) + " " + p.code + " " + p.category).includes(norm(x.trim()));
  const active = s.orders.filter((o: any) => status(o) === "Reservado");
  const items =
    tab === 1
      ? s.orders.filter(
          (o: any) =>
            (filter === "Todos" || status(o) === filter) &&
            norm(
              [
                o.ref,
                o.channel,
                ...o.lines.map(
                  (l: any) => label(l.product || find(s, l.code)) + " " + l.code,
                ),
              ].join(" "),
            ).includes(norm(q)),
        )
      : tab === 2
        ? s.log.filter((l: any) =>
            norm(
              l.action +
                " " +
                l.ref +
                " " +
                l.code +
                " " +
                label(l.product || find(s, l.code)),
            ).includes(norm(q)),
          )
        : (tab === 3 ? low : rows).filter(
            (p: any) =>
              have(p, q) &&
              (!category || category === p.category) &&
              (filter === "Todos" ||
                (filter === "Con unidades" && p.free > 0) ||
                (filter === "Con reservas" && p.held > 0) ||
                options[badge(p)] === filter),
          );
  const current = items.slice(page * 10, page * 10 + 10);
  const p = rows.find((p: any) => p.code === code),
    o = s.orders.find((x: any) => x.id === orderId);
  const protection = p ? saleProtection(s, p, n, kind) : null;
  const canMove =
    !!p &&
    !busy &&
    !checkingStock &&
    !stockCheckError &&
    !offline &&
    Number.isSafeInteger(n) &&
    n >= 1 &&
    n <= 999999 &&
    !protection?.blocked;
  const linkTo = (item: any) => {
    setUrl(location.origin + "/#pedido/" + item.token);
    popup("Compartir enlace");
  };
  const showOrder = (item: any, viaReservation = false) => {
    setFromReservation(viaReservation);
    view(item.id);
    popup("Detalle del pedido");
  };
  const csv = () => {
    const values = [
      [
        "Producto",
        "Código",
        "Color",
        "Talla",
        "Categoría",
        "Precio (EUR)",
        "Físico",
        "Reservado",
        "Disponible",
      ],
      ...rows.map((p: any) => [
        p.name,
        p.code,
        p.color,
        p.size,
        p.category,
        hasPrice(p.priceCents) ? (p.priceCents / 100).toFixed(2) : "",
        p.qty,
        p.held,
        p.free,
      ]),
    ];
    const blob = new Blob(
      [
        "\ufeff" +
          values
            .map((row) =>
              row
                .map(
                  (v: any) =>
                    '"' +
                    String(v)
                      .replace(/^[=+@\-\t\r]/, "'$&")
                      .replace(/"/g, '""') +
                    '"',
                )
                .join(";"),
            )
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "inventario.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const inv = tab === 0 || tab === 3;
  return (
    <div className="sd">
      {menu && (
        <button
          className="veil"
          aria-label="Cerrar navegación"
          onClick={() => nav(false)}
        />
      )}
      <aside className={menu ? "visible" : ""}>
        <Brand />
        <button className="workspace" onClick={() => popup("Ajustes")}>
          <span className="store">
            {s.logo ? <img src={s.logo} alt="" /> : <Store />}
          </span>
          <span>
            <b>{s.name}</b>
            <small>{role === "owner" ? "Propietario" : "Empleado"}</small>
          </span>
          <ChevronDown />
        </button>
        <nav>
          {names.map((title, i) => {
            const I = icons[i];
            return (
              <button
                key={title}
                className={tab === i ? "selected" : ""}
                onClick={() => navigate(i)}
              >
                <I />
                {title}
                {i === 1 && active.length > 0 && <em>{active.length}</em>}
                {i === 3 && low.length > 0 && (
                  <em className="amber">{low.length}</em>
                )}
              </button>
            );
          })}
        </nav>
        <div className="bottom">
          <button onClick={() => popup("Cómo funciona")}>
            <HelpCircle />
            Ayuda
          </button>
          <button onClick={() => popup("Ajustes")}>
            <Settings />
            Ajustes
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="icon mobile"
            aria-label="Menú"
            onClick={() => nav(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <Store /> {s.name} <ChevronRight />
            <b>{names[tab]}</b>
          </div>
          <div className="right">
            <button className="sync" onClick={() => popup("Ajustes")}>
              <i className={offline ? "off" : ""} />
              {offline ? "Sin conexión" : "Sincronizado"}
            </button>
            <button
              className="icon bell"
              aria-label="Alertas"
              onClick={() => navigate(3)}
            >
              <Bell />
              {low.length > 0 && <i />}
            </button>
            <button
              className="avatar"
              aria-label="Ajustes de tienda"
              onClick={() => popup("Ajustes")}
            >
              {s.name
                .split(" ")
                .map((v: string) => v[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </button>
          </div>
        </header>
        <section className="content">
          <div className="heading">
            <h1>{names[tab]}</h1>
            <div className="buttons heading-actions">
              <button className={"outline" + (paired ? " remote-connected" : "")} onClick={() => popup("Conectar móvil")}>
                <Smartphone /> {paired ? "Móvil conectado" : "Conectar móvil"}
              </button>
              <button
                className="outline"
                onClick={() => popup("Escanear código")}
              >
                <ScanBarcode />
                Escanear
              </button>
              <button className="outline sale-action" onClick={openSale}><ShoppingCart /> <span>{saleLines.length ? "Venta (" + saleLines.reduce((sum,l) => sum + l.n,0) + ")" : "Nueva venta"}</span></button>
              {tab === 0 ? (
                <button
                  className="primary"
                  onClick={() => {
                    select("");
                    popup("Nuevo producto");
                  }}
                >
                  <Plus />
                  Nuevo producto
                </button>
              ) : (
                <button className="primary" onClick={() => order()}>
                  <Plus />
                  Nuevo pedido
                </button>
              )}
            </div>
          </div>
          {pendingScan && (
            <div className="remote-banner" role="status">
              <div><ScanBarcode /><span><b>Código recibido desde el móvil</b><small>{pendingScan.code}</small></span></div>
              <button className="primary" disabled={busy || pairBusy || !!modal && modal !== "Conectar móvil"} onClick={() => openScan(false)}>Abrir producto <ArrowRight /></button>
              {pairError && <p className="error">{pairError}</p>}
            </div>
          )}
          {tab === 0 && (
            <div className="metrics">
              {metrics.map(([title, val, I]: any, i) => (
                <button
                  key={title}
                  className={"metric m" + i}
                  onClick={() => {
                    navigate([0, 0, 1, 3][i]);
                    if (i === 2) filterBy("Reservado");
                    if (i === 1) filterBy("Con unidades");
                  }}
                >
                  <span>
                    <span>{title}</span>
                    <strong>{val}</strong>
                  </span>
                  <span className="tint">
                    <I />
                  </span>
                </button>
              ))}
            </div>
          )}
          {tab === 3 && (
            <p className="info">
              Variantes con unidades disponibles iguales o inferiores a su
              mínimo de reposición.
            </p>
          )}
          <section className="panel">
            <div className="paneltop">
              <h2>
                {
                  [
                    "Productos",
                    "Pedidos de la tienda",
                    "Historial",
                    "Para reponer",
                  ][tab]
                }{" "}
                <small>{items.length}</small>
              </h2>
              <button className={inv ? "plain" : "plain hide"} onClick={csv}>
                <Download />
                Exportar
              </button>
            </div>
            <div className="tools">
              <div className="search">
                <Search />
                <input
                  placeholder={
                    inv
                      ? "Buscar producto o código de barras…"
                      : tab === 1
                        ? "Buscar pedido, producto o canal…"
                        : "Buscar movimiento…"
                  }
                  aria-label="Buscar"
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    pg(0);
                  }}
                />
                {q && (
                  <button
                    aria-label="Borrar búsqueda"
                    className="icon"
                    onClick={() => search("")}
                  >
                    <X />
                  </button>
                )}
              </div>
              {inv && (
                <label className="select">
                  <SlidersHorizontal />
                  <select
                    aria-label="Categoría"
                    value={category}
                    onChange={(e) => {
                      cat(e.target.value);
                      pg(0);
                    }}
                  >
                    <option value="">Categoría</option>
                    {Array.from(
                      new Set<string>(rows.map((p: any) => p.category)),
                    ).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              )}
              {tab !== 2 && (
                <label className="select">
                  <select
                    aria-label="Estado"
                    value={filter}
                    onChange={(e) => {
                      filterBy(e.target.value);
                      pg(0);
                    }}
                  >
                    {(inv
                      ? [...options, "Con unidades", "Con reservas"]
                      : [
                          "Todos",
                          "Reservado",
                          "Enlace",
                          "Entregado",
                          "Cancelado",
                          "Caducado",
                        ]
                    ).map((f) => (
                      <option key={f} value={f}>
                        {f === "Todos" ? "Estado" : f}
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              )}
            </div>
            {inv && (
              <div className="grid th">
                <span>Producto</span>
                <span>Variante</span>
                <span>Físico</span>
                <span>Reservado</span>
                <span>Disponible</span>
                <span>Estado</span>
                <span />
              </div>
            )}
            {inv &&
              current.map((r: any) => (
                <div className="grid tr" key={r.code}>
                  <button className="product" onClick={() => detail(r.code)}>
                    <Photo p={r} />
                    <span>
                      <b>{r.name}</b>
                      <small>{r.code}</small>
                      <small className="inventory-price">{money(r.priceCents)}</small>
                      <small className="mobile">
                        {r.color} · {r.size}
                      </small>
                    </span>
                  </button>
                  <span className="variant">
                    {r.color} <small>Talla {r.size}</small>
                  </span>
                  <span className="num">
                    <small>Físico</small>
                    {r.qty}
                  </span>
                  <span className={"num" + (r.held ? " held-stock" : "")}>
                    <small>Reservado</small>
                    {r.held}
                  </span>
                  <strong className="num">
                    <small>Disponible</small>
                    {r.free}
                  </strong>
                  <span
                    className={"tag t" + (!r.free && r.held ? 4 : badge(r))}
                  >
                    {!r.free && r.held ? "Reservado" : options[badge(r)]}
                  </span>
                  <button
                    className="icon more"
                    aria-label={"Gestionar " + label(r)}
                    onClick={() => detail(r.code)}
                  >
                    <Ellipsis />
                  </button>
                </div>
              ))}
            {tab === 1 &&
              current.map((r: any) => (
                <button
                  className="orderRow"
                  key={r.id}
                  onClick={() => showOrder(r)}
                >
                  <span>
                    <b>{r.ref}</b>
                    <small>
                      {r.channel} · {fmt(r.date)}
                    </small>
                  </span>
                  <span>
                    {r.lines
                      .map((l: any) => l.n + " × " + label(l.product || find(s, l.code)))
                      .join(", ")}
                  </span>
                  <span
                    className={
                      "tag " +
                      (status(r) === "Reservado"
                        ? "t4"
                        : status(r) === "Enlace"
                          ? "t2"
                          : "")
                    }
                  >
                    {status(r)}
                  </span>
                  <ChevronRight />
                </button>
              ))}
            {tab === 2 &&
              current.map((l: any, i: number) => (
                <div className="orderRow" key={i}>
                  <span>
                    <b>{l.action}</b>
                    <small>{fmt(l.date)}</small>
                  </span>
                  <span>
                    {label(l.product || find(s, l.code))}
                    <small>{l.ref}</small>
                    {Number.isSafeInteger(l.totalCents) && <small className="inventory-price">{money(l.totalCents)}</small>}
                    {l.actor && <small>{l.actor}</small>}
                  </span>
                  <strong>
                    {l.n > 0 ? "+" : ""}
                    {l.n} ud.
                  </strong>
                </div>
              ))}
            {!current.length && (
              <div className="blank">
                <Box />
                <h3>
                  {s.products.length
                    ? "Sin resultados"
                    : "Empieza con el recuento físico"}
                </h3>
                <p>
                  {s.products.length
                    ? "Revisa los filtros o registra una nueva operación."
                    : "Escanea una etiqueta para dar de alta tu primera variante."}
                </p>
                {(q || filter !== "Todos" || category || page > 0) && (
                  <button className="outline" onClick={() => navigate(tab)}>
                    Limpiar filtros
                  </button>
                )}
              </div>
            )}
            <div className="foot">
              <span>
                {items.length ? page * 10 + 1 : 0}–
                {Math.min(page * 10 + 10, items.length)} de {items.length}
              </span>
              <div className="buttons">
                <button
                  className="icon"
                  aria-label="Anterior"
                  disabled={!page}
                  onClick={() => pg(page - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="icon"
                  aria-label="Siguiente"
                  disabled={page * 10 + 10 >= items.length}
                  onClick={() => pg(page + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          </section>
        </section>
      </main>
      {toast && !modal && (
        <div className="toast" role="status">
          <Check />
          {toast}
        </div>
      )}
      {modal && (
        <Dialog
          key={modal}
          title={modal}
          close={() => {
            if (!busy && !pairBusy) {
              if (modal === "Conectar móvil" && returnToSale) openSale();
              else popup();
            }
          }}
        >
          {modal === "Nueva venta" && <>
            <SaleCart state={s} lines={saleLines} onAdd={addSaleCode} onChange={changeSaleQuantity} onClear={clearSale}
              onConfirm={() => { if (saleQuote(s, saleDraft.current).valid && !offline && !pairBusy && !pendingScan) save({ type:"sale", saleId:saleId.current, lines:saleDraft.current }); }}
              Scanner={Scanner} busy={busy} offline={offline} paired={paired} pairBusy={pairBusy || !!pendingScan}
              connect={() => { setReturnToSale(true); popup("Conectar móvil"); }} message={saleMessage} />
            {pairError && pendingScan && <button className="outline" disabled={pairBusy || busy} onClick={() => openScan(true)}><RefreshCw /> Reintentar código del móvil</button>}
          </>}
          {modal === "Escanear código" && <>
            <button className="outline" onClick={openSale}><ShoppingCart /> Escanear varios para una venta</button>
            <button className="outline" onClick={() => popup("Conectar móvil")}><Smartphone /> Escanear con el móvil</button>
            <Scanner onCode={scan} />
          </>}
          {modal === "Conectar móvil" && <>
            {returnToSale && !pair && <button className="outline" disabled={pairBusy} onClick={openSale}><ChevronLeft /> Volver a la venta</button>}
            <p>Usa la cámara de tu móvil como escáner de códigos de barras para este ordenador.</p>
            {pairError && <p className="error" role="alert">{pairError}</p>}
            {!pair ? <button className="primary" disabled={pairBusy} onClick={startPair}><Smartphone /> {pairBusy ? "Generando…" : "Generar QR de conexión"}</button> :
              <>
                <div className={"remote-status" + (paired ? " remote-online" : "")}>{paired ? <Check /> : <Clock3 />} {paired ? "Móvil conectado" : "Esperando conexión del móvil"}</div>
                {!paired && <><PairingQR url={pairUrl} /><p>1. Abre la cámara del móvil y escanea el QR. 2. Abre el enlace y pulsa Conectar.</p></>}
                <label>Enlace privado de conexión<input readOnly value={pairUrl} onFocus={(e) => e.currentTarget.select()} /></label>
                <button className="outline" onClick={async () => { try { await navigator.clipboard.writeText(pairUrl); setPairError(""); tell("Enlace copiado"); } catch { setPairError("Selecciona y copia el enlace manualmente."); } }}><Copy /> Copiar enlace</button>
                <small>Caduca a las {new Date(pair.expiresAt).toLocaleTimeString("es-ES", {hour: "2-digit", minute:"2-digit"})}. No compartas este enlace.</small>
                {pendingScan && <div className="remote-code"><ScanBarcode /><strong>{pendingScan.code}</strong></div>}
                {pendingScan && <button className="primary" disabled={pairBusy} onClick={() => { if (returnToSale) openSale(); else openScan(false); }}>{returnToSale ? "Añadir a la venta" : "Abrir producto"} <ArrowRight /></button>}
                {returnToSale && <button className="primary" onClick={openSale} disabled={pairBusy}>Volver a la venta <ArrowRight /></button>}
                <button className="outline" disabled={pairBusy} onClick={stopPair}><X /> Desconectar móvil</button>
              </>}
          </>}
          {modal === "Eliminar producto" && p && role === "owner" && <>
            <div className="product large"><Photo p={p} /><span><b>{label(p)}</b><small>{p.code} · {p.qty} unidades físicas</small></span></div>
            <p>Se eliminará este producto del inventario y se retirarán sus unidades. Los movimientos y pedidos históricos se conservarán. Esta acción no se puede deshacer.</p>
            {deletionBlock(s, code) && <p className="error">No puedes eliminar un producto con reservas o enlaces activos. Resuelve primero sus pedidos.</p>}
            <button className="primary delete-confirm" disabled={busy || offline || !!deletionBlock(s, code)} onClick={() => save({ type: "delete", code })}><Trash2 /> Eliminar definitivamente</button>
            <button className="outline" disabled={busy} onClick={() => detail(code)}>Cancelar</button>
          </>}
          {["Nuevo producto", "Editar producto"].includes(modal) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.currentTarget));
                try {
                  const priceCents = parsePrice(f.price);
                  delete f.price;
                  save({
                    ...f,
                    priceCents,
                    type: modal === "Editar producto" ? "edit" : "create",
                    min: Number(f.min),
                    qty: Number(f.qty || 0),
                  });
                } catch (e: any) { err(e.message); }
              }}
            >
              {code && !p && (
                <p>
                  Este código aún no está registrado. Añade los datos de la
                  etiqueta.
                </p>
              )}
              <label>
                Código de barras
                <input
                  name="code"
                  defaultValue={code}
                  readOnly={!!code}
                  maxLength={64}
                  required
                />
              </label>
              <label>
                Nombre del producto
                <input
                  name="name"
                  defaultValue={p?.name}
                  required
                  maxLength={80}
                  placeholder="Ej. Camisa de lino"
                />
              </label>
              <div className="pair">
                <label>
                  Color
                  <input
                    name="color"
                    defaultValue={p?.color}
                    maxLength={35}
                    required
                  />
                </label>
                <label>
                  Talla
                  <input
                    name="size"
                    defaultValue={p?.size}
                    maxLength={24}
                    placeholder="M, 38, Única…"
                    required
                  />
                </label>
              </div>
              <label>
                Categoría
                <input
                  name="category"
                  list="categorias"
                  defaultValue={p?.category}
                  required
                  maxLength={40}
                />
                <datalist id="categorias">
                  {Array.from(
                    new Set<string>(rows.map((r: any) => r.category)),
                  ).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
              </label>
              <label>Precio de venta (€)
                <input name="price" inputMode="decimal" defaultValue={hasPrice(p?.priceCents) ? (p.priceCents / 100).toFixed(2).replace(".", ",") : ""} placeholder="Ej. 19,95" maxLength={9} />
                <small>Opcional. Puedes añadirlo o cambiarlo después.</small>
              </label>
              <div className="pair">
                {!p && (
                  <label>
                    Stock físico
                    <input
                      type="number"
                      name="qty"
                      defaultValue="1"
                      min="0"
                      required
                    />
                  </label>
                )}
                <label>
                  Mínimo de reposición
                  <input
                    type="number"
                    name="min"
                    defaultValue={p?.min ?? 2}
                    min="0"
                    required
                  />
                </label>
              </div>
              <button disabled={busy} className="primary">
                Guardar producto
              </button>
            </form>
          )}
          {modal === "Ajustar stock" && p && (
            <>
              <div className="product large">
                <Photo p={p} />
                <span>
                  <b>{label(p)}</b>
                  <small>{p.code}</small>
                  <small className="inventory-price">{money(p.priceCents)} / ud.</small>
                </span>
              </div>
              <div className="stats">
                <span>
                  Físico<b>{p.qty}</b>
                </span>
                <span>
                  Reservado<b>{p.held}</b>
                </span>
                <span>
                  Disponible<b>{p.free}</b>
                </span>
              </div>
              {checkingStock && (
                <p className="stock-check" role="status">
                  <RefreshCw size={16} aria-hidden="true" /> Comprobando
                  disponibilidad y reservas…
                </p>
              )}
              {!checkingStock && (stockCheckError || offline) && (
                <div className="stock-check-error" role="alert">
                  <p>
                    {stockCheckError ||
                      "Sin conexión. No se puede verificar el stock actual."}
                  </p>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => retryStockCheck((attempt) => attempt + 1)}
                  >
                    <RefreshCw /> Comprobar de nuevo
                  </button>
                </div>
              )}
              <ReservationAlert
                protection={protection}
                onOrder={(item: any) => showOrder(item, true)}
              />
              <div className="switch">
                {["Venta", "Entrada", "Retirada"].map((v) => (
                  <button
                    key={v}
                    className={kind === v ? "on" : ""}
                    onClick={() => {
                      move(v);
                      qty(1);
                      err("");
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!canMove) return;
                  save({
                    type: "move",
                    code,
                    kind,
                    n,
                    note: new FormData(e.currentTarget).get("note"),
                  });
                }}
              >
                <div className="step">
                  <button
                    type="button"
                    aria-label="Restar"
                    onClick={() => qty(Math.max(1, n - 1))}
                  >
                    <Minus />
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="999999"
                    step="1"
                    required
                    aria-label="Cantidad"
                    value={n || ""}
                    onChange={(e) => qty(+e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label="Sumar"
                    onClick={() => qty(n + 1)}
                  >
                    <Plus />
                  </button>
                </div>
                <input
                  name="note"
                  aria-label="Nota"
                  placeholder="Nota opcional"
                  maxLength={100}
                />
                {protection.blocked && !protection.held && (
                  <p className="error">
                    No hay suficientes unidades libres para esta operación.
                  </p>
                )}
                <button
                  disabled={!canMove}
                  className={
                    "primary" +
                    (protection.blocked && protection.held
                      ? " sale-blocked"
                      : "")
                  }
                >
                  {checkingStock ? (
                    "Comprobando stock…"
                  ) : protection.blocked && protection.held ? (
                    <>
                      <LockKeyhole />{" "}
                      {kind === "Venta"
                        ? "Venta bloqueada"
                        : "Retirada bloqueada"}
                    </>
                  ) : (
                    <>
                      Registrar {kind.toLowerCase()} ·{" "}
                      {kind === "Entrada" ? "+" : "−"}
                      {n}
                    </>
                  )}
                </button>
              </form>
              {kind === "Venta" && hasPrice(p.priceCents) && Number.isSafeInteger(n) && n > 0 && <div className="sale-inline-total"><span>Total de la venta</span><strong>{money(p.priceCents * n)}</strong></div>}
              <button className="outline" disabled={checkingStock || offline || !!stockCheckError || !p.free} onClick={() => { addSaleCode(p.code); openSale(); }}><ShoppingCart /> Añadir a venta múltiple</button>
              <div className="buttons">
                <button
                  className="outline"
                  onClick={() => popup("Editar producto")}
                >
                  Editar producto
                </button>
                <button
                  className="outline"
                  disabled={
                    !p.free || checkingStock || !!stockCheckError || offline
                  }
                  onClick={() => order(code)}
                >
                  Reservar
                </button>
              </div>
              {role === "owner" && <button className="outline danger" disabled={busy || checkingStock || offline || !!stockCheckError} onClick={() => popup("Eliminar producto")}><Trash2 /> Eliminar producto</button>}
            </>
          )}
          {modal === "Nuevo pedido" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save({
                  type: "order",
                  ref: new FormData(e.currentTarget).get("ref"),
                  channel,
                  lines,
                  link,
                });
              }}
            >
              <div className="pair">
                <label>
                  Canal
                  <select value={channel} onChange={(e) => via(e.target.value)}>
                    {["Instagram", "WhatsApp", "Tienda"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Referencia
                  <input
                    name="ref"
                    required
                    placeholder="Ej. Pedido 125"
                    maxLength={60}
                  />
                </label>
              </div>
              <label>
                Añadir prendas
                <input
                  type="search"
                  value={productQuery}
                  onChange={(e) => psearch(e.target.value)}
                  placeholder="Buscar por producto o código…"
                />
              </label>
              <div className="choices">
                {rows
                  .filter(
                    (r: any) =>
                      have(r, productQuery) &&
                      !lines.some((l) => l.code === r.code),
                  )
                  .map((r: any) => (
                    <button
                      type="button"
                      key={r.code}
                      disabled={!r.free}
                      onClick={() => {
                        cart([...lines, { code: r.code, n: 1 }]);
                        psearch("");
                      }}
                    >
                      <Photo p={r} />
                      <span>
                        {label(r)}
                        <small>{r.free} disponibles · {money(r.priceCents)}</small>
                      </span>
                      <Plus />
                    </button>
                  ))}
                {!rows.some(
                  (r: any) =>
                    have(r, productQuery) &&
                    !lines.some((l) => l.code === r.code),
                ) && <p>Sin más coincidencias</p>}
              </div>
              {lines.map((l) => (
                <div className="line" key={l.code}>
                  <span>
                    {label(l.product || find(s, l.code))}
                    <small>{available(s, find(s, l.code))} disponibles · {money(find(s, l.code)?.priceCents)} / ud.</small>
                  </span>
                  <input
                    type="number"
                    aria-label="Unidades"
                    min={1}
                    required
                    max={available(s, find(s, l.code))}
                    value={l.n || ""}
                    onChange={(e) =>
                      cart(
                        lines.map((x) =>
                          x === l ? { ...l, n: +e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    aria-label="Quitar"
                    className="icon"
                    onClick={() => cart(lines.filter((x) => x !== l))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {!!lines.length && <div className="sale-inline-total"><span>Total del pedido</span><strong>{saleQuote(s, lines).total === null ? "Pendiente" : money(saleQuote(s, lines).total)}</strong></div>}
              <label className="check">
                <input
                  type="checkbox"
                  checked={link}
                  onChange={(e) => share(e.target.checked)}
                />
                Crear enlace de confirmación
              </label>
              <p>
                {link
                  ? "La clienta tendrá 24 h para confirmar. Hasta entonces las prendas siguen disponibles."
                  : "Las unidades se apartarán ahora y se descontarán del stock físico al entregar."}
              </p>
              <button className="primary" disabled={!lines.length || busy}>
                {link ? "Generar enlace" : "Reservar prendas"}
              </button>
            </form>
          )}
          {modal === "Detalle del pedido" && o && (
            <>
              {fromReservation && p && (
                <button
                  className="outline"
                  onClick={() => detail(p.code, kind)}
                >
                  <ChevronLeft /> Volver al producto
                </button>
              )}
              <h3>
                {o.ref} · {o.channel}
              </h3>
              <p>
                {status(o)} · {fmt(o.date)}
              </p>
              {o.lines.map((l: any) => (
                <div className="line" key={l.code}>
                  <span>{label(l.product || find(s, l.code))}{hasPrice(l.unitPriceCents) && <small>{money(l.unitPriceCents)} / ud.</small>}</span>
                  <b>× {l.n}</b>
                </div>
              ))}
              {orderTotal(o.lines) !== null && <div className="sale-inline-total"><span>Total del pedido</span><strong>{money(orderTotal(o.lines))}</strong></div>}
              {status(o) === "Enlace" && (
                <>
                  <p>Sin reservar. Caduca el {fmt(o.until)}.</p>
                  <button className="primary" onClick={() => linkTo(o)}>
                    Compartir enlace
                  </button>
                </>
              )}
              {o.status === "Reservado" && (
                <button
                  className="primary"
                  onClick={() => popup("Confirmar entrega")}
                >
                  Entregar pedido
                </button>
              )}
              {["Reservado", "Enlace"].includes(status(o)) && (
                <button
                  className="outline danger"
                  onClick={() => popup("Cancelar pedido")}
                >
                  Cancelar pedido
                </button>
              )}
            </>
          )}
          {["Confirmar entrega", "Cancelar pedido"].includes(modal) && o && (
            <>
              <p>
                {modal === "Confirmar entrega"
                  ? "Se descontarán del stock físico las unidades reservadas de " +
                    o.ref +
                    "."
                  : "Se anulará el pedido " +
                    o.ref +
                    " y se liberarán las unidades reservadas."}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  save({
                    type: modal === "Confirmar entrega" ? "finish" : "cancel",
                    id: o.id,
                  })
                }
              >
                {modal}
              </button>
            </>
          )}
          {modal === "Compartir enlace" && (
            <>
              <p>
                Envíalo por privado. Cualquiera que tenga este enlace puede
                confirmar esta selección una vez en las próximas 24 horas.
              </p>
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    popup();
                    tell("Enlace copiado");
                  } catch {
                    err("Selecciona el enlace y cópialo manualmente.");
                  }
                }}
              >
                <Copy /> Copiar para Instagram
              </button>
              <a
                className="outline"
                href={wa(
                  "Confirma aquí tu selección de " + s.name + ": " + url,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                Compartir por WhatsApp <Send />
              </a>
            </>
          )}
          {modal === "Ajustes" && (
            <>
              {role === "owner" && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      save({
                        type: "branding",
                        name: new FormData(e.currentTarget).get("name"),
                        logo,
                      });
                    }}
                  >
                    <label>
                      Nombre de la tienda
                      <input
                        name="name"
                        required
                        maxLength={45}
                        defaultValue={s.name}
                      />
                    </label>
                    <label>
                      Logotipo (opcional)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={logoLoading}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          logoWait(true);
                          err("");
                          try {
                            logoSet(await makeLogo(f));
                          } catch (e: any) {
                            err(e.message);
                          } finally {
                            logoWait(false);
                          }
                        }}
                      />
                    </label>
                    {logo && (
                      <div className="logoedit">
                        <img src={logo} alt="Logotipo de la tienda" />
                        <button
                          className="outline"
                          type="button"
                          onClick={() => logoSet("")}
                        >
                          Quitar logotipo
                        </button>
                      </div>
                    )}
                    <button className="primary" disabled={busy || logoLoading}>
                      Guardar cambios
                    </button>
                  </form>
                  <button className="outline" onClick={() => popup("Equipo")}>
                    Gestionar empleados
                  </button>
                </>
              )}
              <p>
                Los cambios se sincronizan entre dispositivos. Cada tienda tiene
                su propio inventario.
              </p>
              <button className="outline" onClick={() => exit()}>
                Cambiar de negocio
              </button>
              <button className="outline" onClick={async () => { if (pair) await send({type: "scanStop", id: pair.id}).catch(() => {}); logout(); }}>
                <LogOut />
                Cerrar sesión
              </button>
            </>
          )}
          {modal === "Equipo" && role === "owner" && (
            <Team access={access} tenantId={tenantId} />
          )}
          {modal === "Cómo funciona" && (
            <>
              <h3>1. Cuenta la mercancía</h3>
              <p>
                Escanea cada código distinto. Asigna nombre, talla y color la
                primera vez. Si dos variantes comparten etiqueta, utiliza
                códigos internos diferentes.
              </p>
              <h3>2. Registra cada venta</h3>
              <p>
                Escanea una prenda o pulsa su nombre. Entrada suma unidades.
                Venta y retirada solo descuentan unidades libres. Al escanear
                una variante con reservas verás el aviso y los pedidos que
                tienen unidades apartadas. Si no quedan unidades libres, la
                venta se bloquea.
              </p>
              <h3>3. Aparta pedidos por mensaje</h3>
              <p>
                En Pedidos crea una reserva o comparte un enlace privado para
                que la clienta confirme. Una consulta no aparta stock. La tienda
                registra el pedido manualmente, sin leer tus chats.
              </p>
              <h3>4. Cierra la reserva</h3>
              <p>
                Entrega el pedido desde Pedidos, sin registrar otra venta. Si se
                cancela, las prendas se liberan. Las reservas confirmadas se
                conservan hasta que las cierres.
              </p>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </div>
  );
}
export const StockDigital = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const change = () => setHash(location.hash);
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return hash.startsWith("#pedido/") ? (
    <ConfirmLink key={hash} token={hash.slice(8)} />
  ) : hash.startsWith("#escaner/") ? (
    <RemoteMobile key={hash} token={hash.slice(9)} Scanner={Scanner} />
  ) : (
    <Account Panel={Panel} />
  );
};
