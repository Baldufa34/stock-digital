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
} from "lucide-react";
import {
  apply,
  available,
  reserved,
  demo,
  empty,
  find,
  status,
} from "./stock.js";
import "./stock.css";
const sheet = "/assets/demo.webp";
const names = ["Inventario", "Pedidos", "Movimientos", "Alertas"];
const icons = [Boxes, ShoppingBag, History, Bell];
const key = "sd-demo-v1";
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
const label = (p: any) => [p.name, p.color, p.size].join(" · ");
const wa = (t: string) => "https://wa.me/?text=" + encodeURIComponent(t);
function Brand() {
  return (
    <div className="brand">
      <span>
        <Layers size={23} strokeWidth={2.25} />
      </span>
      Stock Digital
    </div>
  );
}
function Photo({ p }: any) {
  return (
    <div
      className="photo"
      style={
        p.photo != null
          ? {
              backgroundImage: "url(" + sheet + ")",
              backgroundSize: "310% 310%",
              backgroundPosition:
                [1, 50, 99][p.photo % 3] +
                "% " +
                [1, 50, 99][Math.floor(p.photo / 3)] +
                "%",
            }
          : {}
      }
    >
      {p.photo == null && <Package />}
    </div>
  );
}
async function api(data: any, secret = "") {
  const r = await fetch("/api/stock", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(secret ? { Authorization: "Bearer " + secret } : {}),
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(16000),
  });
  const v = await r.json();
  if (v.error && !v.state) throw Error(v.error);
  return v;
}
function Scanner({ onCode }: any) {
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
          Buscar producto <ArrowRight />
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
                </strong>
                {!l.ok && order.status === "Enlace" && (
                  <small>Sin disponibilidad</small>
                )}
              </div>
            ))}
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
function local() {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : demo();
}
function Panel() {
  const [s, set] = useState<any>(empty()),
    [mode, modeSet] = useState("loading"),
    [pass, pw] = useState(""),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [toast, tell] = useState(""),
    [offline, down] = useState(false);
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
  const isDemo = mode === "demo";
  const cloud = mode === "cloud";
  const update = (v: any) => set((prev: any) => (v.rev >= prev.rev ? v : prev));
  const popup = (m = "") => {
    show(m);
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
    const a =
      find(s, x) ||
      (/^0\d{12}$/.test(x) && find(s, x.slice(1))) ||
      (/^\d{12}$/.test(x) && find(s, "0" + x));
    if (a) detail(a.code);
    else {
      select(x);
      popup("Nuevo producto");
    }
  };
  async function login(k: string) {
    wait(true);
    try {
      const v = await api({ type: "read" }, k);
      if (!v.state) throw Error("No hay una tienda conectada.");
      sessionStorage.setItem("sd-key", k);
      set(v.state);
      modeSet("cloud");
      pw("");
      err("");
    } catch (e: any) {
      err(e.message);
      modeSet("login");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    (async () => {
      try {
        const config = (window as any).stockCloud
          ? await api({ type: "mode" })
          : { mode: "demo" };
        if (config.mode === "demo") {
          set(local());
          modeSet("demo");
        } else {
          const k = sessionStorage.getItem("sd-key");
          if (k) await login(k);
          else modeSet("login");
        }
      } catch (e: any) {
        err(e.message);
        modeSet("error");
      }
    })();
  }, []);
  useEffect(() => {
    if (!cloud && !isDemo) return;
    let alive = true;
    const refresh = async () => {
      try {
        const v = isDemo
          ? { state: local() }
          : await api(
              { type: "read", rev: s.rev },
              sessionStorage.getItem("sd-key") || "",
            );
        if (alive) {
          if (v.state) update(v.state);
          down(false);
        }
      } catch {
        if (alive) down(true);
      }
    };
    const id = setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [mode, s.rev]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => tell(""), 3100);
    return () => clearTimeout(id);
  }, [toast]);
  async function save(action: any) {
    if (busy) return;
    wait(true);
    err("");
    try {
      let next;
      if (isDemo) {
        const old = local();
        if (old.rev !== s.rev) {
          set(old);
          throw Error(
            "Otra pestaña ha cambiado el inventario. Vuelve a revisar la operación.",
          );
        }
        next = apply(s, action);
        localStorage.setItem(key, JSON.stringify(next));
      } else {
        const r = await api(
          { type: "write", action, rev: s.rev },
          sessionStorage.getItem("sd-key") || "",
        );
        if (r.state) update(r.state);
        if (r.error) throw Error(r.error);
        if (!r.state) throw Error("No se pudo guardar. Comprueba la conexión.");
        next = r.state;
      }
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
      if (action.type === "create") navigate(0);
      tell(
        action.type === "order"
          ? action.link
            ? "Enlace creado"
            : "Reserva registrada"
          : "Cambios guardados",
      );
    } catch (e: any) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  if (!cloud && !isDemo)
    return (
      <div className="sd center">
        <section className="card">
          <Brand />
          {mode === "loading" ? (
            <p>Abriendo inventario…</p>
          ) : mode === "error" ? (
            <button onClick={() => location.reload()}>Volver a conectar</button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                login(pass);
              }}
            >
              <h2>Acceso a la tienda</h2>
              <label>
                Clave privada
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={pass}
                  onChange={(e) => pw(e.target.value)}
                />
              </label>
              <button disabled={busy} className="primary">
                <LockKeyhole />
                Entrar
              </button>
            </form>
          )}
          {error && <p className="error">{error}</p>}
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
                  (l: any) => label(find(s, l.code)) + " " + l.code,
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
                label(find(s, l.code)),
            ).includes(norm(q)),
          )
        : (tab === 3 ? low : rows).filter(
            (p: any) =>
              have(p, q) &&
              (!category || category === p.category) &&
              (filter === "Todos" ||
                (filter === "Con unidades" && p.free > 0) ||
                options[badge(p)] === filter),
          );
  const current = items.slice(page * 10, page * 10 + 10);
  const p = rows.find((p: any) => p.code === code),
    o = s.orders.find((x: any) => x.id === orderId);
  const linkTo = (item: any) => {
    setUrl(location.origin + "/#pedido/" + item.token);
    popup("Compartir enlace");
  };
  const showOrder = (item: any) => {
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
            <Store />
          </span>
          <span>
            <b>{s.name}</b>
            <small>{isDemo ? "Demostración" : "Tienda conectada"}</small>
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
              {offline ? "Sin conexión" : isDemo ? "Modo demo" : "Sincronizado"}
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
            <div className="buttons">
              <button
                className="outline"
                onClick={() => popup("Escanear código")}
              >
                <ScanBarcode />
                Escanear
              </button>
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
                      ? [...options, "Con unidades"]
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
                  <span className="num">
                    <small>Reservado</small>
                    {r.held}
                  </span>
                  <strong className="num">
                    <small>Disponible</small>
                    {r.free}
                  </strong>
                  <span className={"tag t" + badge(r)}>
                    {options[badge(r)]}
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
                      .map((l: any) => l.n + " × " + label(find(s, l.code)))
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
                    {label(find(s, l.code))}
                    <small>{l.ref}</small>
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
            if (!busy) popup();
          }}
        >
          {modal === "Escanear código" && <Scanner onCode={scan} />}
          {["Nuevo producto", "Editar producto"].includes(modal) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.currentTarget));
                save({
                  ...f,
                  type: modal === "Editar producto" ? "edit" : "create",
                  min: Number(f.min),
                  qty: Number(f.qty || 0),
                });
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
                {kind !== "Entrada" && n > p.free && (
                  <p className="error">
                    No hay suficientes unidades libres. Las reservas se entregan
                    desde Pedidos.
                  </p>
                )}
                <button
                  disabled={busy || !n || (kind !== "Entrada" && n > p.free)}
                  className="primary"
                >
                  Registrar {kind.toLowerCase()} ·{" "}
                  {kind === "Entrada" ? "+" : "−"}
                  {n}
                </button>
              </form>
              <div className="buttons">
                <button
                  className="outline"
                  onClick={() => popup("Editar producto")}
                >
                  Editar producto
                </button>
                <button
                  className="outline"
                  disabled={!p.free}
                  onClick={() => order(code)}
                >
                  Reservar
                </button>
              </div>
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
                        <small>{r.free} disponibles</small>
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
                    {label(find(s, l.code))}
                    <small>{available(s, find(s, l.code))} disponibles</small>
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
              {cloud ? (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={link}
                    onChange={(e) => share(e.target.checked)}
                  />
                  Crear enlace de confirmación
                </label>
              ) : (
                <p>
                  En la demo puedes reservar manualmente. Para enviar enlaces a
                  clientes, conecta la tienda.
                </p>
              )}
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
              <h3>
                {o.ref} · {o.channel}
              </h3>
              <p>
                {status(o)} · {fmt(o.date)}
              </p>
              {o.lines.map((l: any) => (
                <div className="line" key={l.code}>
                  <span>{label(find(s, l.code))}</span>
                  <b>× {l.n}</b>
                </div>
              ))}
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
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save({
                    type: "name",
                    name: new FormData(e.currentTarget).get("name"),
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
                <button className="primary" disabled={busy}>
                  Guardar cambios
                </button>
              </form>
              {isDemo ? (
                <>
                  <p>
                    Demostración local con datos ficticios. Los cambios solo se
                    guardan en este navegador. Configura la base de datos y la
                    clave privada antes de utilizar información real.
                  </p>
                  <button
                    className="outline"
                    onClick={() => popup("Restablecer demo")}
                  >
                    Restablecer demo
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Inventario compartido. Se actualiza cada cinco segundos.
                  </p>
                  <button
                    className="outline"
                    onClick={() => {
                      sessionStorage.removeItem("sd-key");
                      location.reload();
                    }}
                  >
                    <LogOut />
                    Cerrar sesión
                  </button>
                </>
              )}
            </>
          )}
          {modal === "Restablecer demo" && (
            <>
              <p>Se borrarán todos los cambios de la demo en este navegador.</p>
              <button
                className="primary"
                onClick={() => {
                  localStorage.removeItem(key);
                  location.reload();
                }}
              >
                Borrar cambios de prueba
              </button>
            </>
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
                Venta y retirada solo descuentan unidades libres.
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
  ) : (
    <Panel />
  );
};
