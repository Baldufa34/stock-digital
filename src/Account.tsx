import React, { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Layers,
  Store,
  ArrowRight,
  Plus,
  Users,
  Building2,
  ShieldCheck,
  Copy,
  LogOut,
  ChevronLeft,
  LockKeyhole,
  Mail,
  Package,
} from "lucide-react";
import { api, inviteUrl, copy } from "./lib-api";
import "./account.css";
const invitation = () =>
  new URLSearchParams(location.search).get("invite") || "";
function clearInvite() {
  const url = new URL(location.href);
  url.searchParams.delete("invite");
  history.replaceState(null, "", url);
}
export function Brand() {
  return (
    <div className="brand">
      <span>
        <Layers size={23} strokeWidth={2.25} />
      </span>
      Stock Digital <small className="by">por Voxflows</small>
    </div>
  );
}
function Notice({ msg, error = false }: any) {
  return msg ? (
    <p
      className={error ? "error notice" : "notice"}
      role={error ? "alert" : "status"}
    >
      {msg}
    </p>
  ) : null;
}
function ShareInvite({ token }: any) {
  const [msg, set] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    set("");
    box.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [token]);
  const url = inviteUrl(token);
  return (
    <div ref={box} className="invitebox">
      <label>
        Enlace privado
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
      </label>
      <button
        className="outline"
        type="button"
        onClick={async () => {
          try {
            await copy(url);
            set("Enlace copiado.");
          } catch {
            set("Selecciona y copia el enlace.");
          }
        }}
      >
        <Copy />
        Copiar enlace
      </button>
      <Notice msg={msg} />
    </div>
  );
}
function Login({ client, recovery, done }: any) {
  const [mode, setMode] = useState("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [msg, setMsg] = useState("");
  const view = recovery ? "recovery" : mode;
  const change = (x: string) => {
    setMode(x);
    setError("");
    setMsg("");
  };
  async function submit(e: any) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    const f = new FormData(e.currentTarget),
      email = String(f.get("email") || "").trim(),
      password = String(f.get("password") || "");
    const redirect =
      location.origin +
      "/" +
      (invitation() ? "?invite=" + encodeURIComponent(invitation()) : "");
    try {
      if (view === "recovery") {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        done();
        return;
      }
      if (view === "login") {
        const { error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error)
          throw Error(
            "Correo o contraseña incorrectos, o correo sin confirmar.",
          );
      } else if (view === "register") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirect },
        });
        if (error) throw error;
        if (!data.session) {
          change("login");
          setMsg(
            "Consulta tu correo para confirmar tu cuenta y después inicia sesión.",
          );
        }
      } else {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: redirect,
        });
        if (error) throw error;
        setMsg(
          "Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña.",
        );
      }
    } catch (e: any) {
      setError(e.message || "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sd authpage">
      <div className="authside">
        <Brand />
        <div className="authfeature">
          <div className="featureicon">
            <Package size={32} />
          </div>
          <h1>
            Tu tienda,
            <br />
            siempre al día.
          </h1>
          <p>
            Inventario, ventas y reservas en un solo lugar. Accede desde
            cualquier dispositivo.
          </p>
          <div className="featureline">
            <ShieldCheck /> Inventario privado por negocio
          </div>
          <div className="featureline">
            <Store /> Stock físico y disponible
          </div>
        </div>
        <small>Stock Digital · Voxflows</small>
      </div>
      <div className="authmain">
        <section className="card">
          <div className="authbrand">
            <Brand />
          </div>
          <div>
            <h1>
              {view === "register"
                ? "Crea tu cuenta"
                : view === "forgot"
                  ? "Recupera tu contraseña"
                  : view === "recovery"
                    ? "Nueva contraseña"
                    : "Bienvenido de nuevo"}
            </h1>
            <p>
              {view === "register"
                ? "Utiliza el mismo correo de tu invitación."
                : view === "forgot"
                  ? "Te enviaremos un enlace a tu correo."
                  : view === "recovery"
                    ? "Elige una contraseña segura."
                    : "Accede al espacio de trabajo de tu negocio."}
            </p>
          </div>
          {invitation() && view !== "recovery" && (
            <p className="invite-notice">
              <Mail size={16} /> Tienes una invitación a una tienda.
            </p>
          )}
          <form onSubmit={submit}>
            {view !== "recovery" && (
              <label>
                Correo electrónico
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="tu@negocio.es"
                />
              </label>
            )}
            {view !== "forgot" && (
              <label>
                Contraseña
                <input
                  name="password"
                  type="password"
                  required
                  minLength={view === "login" ? 1 : 12}
                  autoComplete={
                    view === "login" ? "current-password" : "new-password"
                  }
                  placeholder={
                    view === "login"
                      ? "Tu contraseña"
                      : "Al menos 12 caracteres"
                  }
                />
              </label>
            )}
            {view === "login" && (
              <button
                type="button"
                className="textlink"
                onClick={() => change("forgot")}
              >
                ¿Has olvidado tu contraseña?
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Un momento…"
                : view === "login"
                  ? "Iniciar sesión"
                  : view === "register"
                    ? "Crear cuenta"
                    : view === "forgot"
                      ? "Enviar enlace"
                      : "Guardar contraseña"}
              <ArrowRight />
            </button>
          </form>
          <Notice msg={msg} />
          <Notice msg={error} error />
          {view !== "recovery" && (
            <button
              className="textlink"
              onClick={() => change(view === "login" ? "register" : "login")}
            >
              {view === "login"
                ? "Crear una cuenta"
                : "Volver a iniciar sesión"}
            </button>
          )}
          <p className="footnote">
            Las cuentas necesitan una invitación de una tienda para acceder al
            inventario.
          </p>
        </section>
      </div>
    </div>
  );
}
function Admin({ access, back }: any) {
  const [shops, set] = useState<any[]>([]),
    [busy, wait] = useState(false),
    [loading, load] = useState(true),
    [error, err] = useState(""),
    [notice, tell] = useState(""),
    [token, share] = useState(""),
    [search, query] = useState("");
  async function refresh() {
    const r = await access({ type: "admin" });
    set(r.shops);
  }
  useEffect(() => {
    refresh()
      .catch((e) => err(e.message))
      .finally(() => load(false));
  }, []);
  async function act(data: any) {
    wait(true);
    err("");
    tell("");
    try {
      const r = await access(data);
      if (r.invite) share(r.invite);
      await refresh();
      tell(
        data.type === "createTenant"
          ? "Negocio creado. Copia su enlace de invitación."
          : "Cambios guardados.",
      );
      return true;
    } catch (e: any) {
      err(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  return (
    <div className="sd account">
      <header className="accountnav">
        <Brand />
        <button className="outline" onClick={back}>
          <ChevronLeft /> Mis espacios
        </button>
      </header>
      <main className="accountmain">
        <div className="accountheading">
          <div>
            <p className="overline">
              <ShieldCheck size={16} /> Administración de Voxflows
            </p>
            <h1>Negocios</h1>
            <p>Administra el acceso de tus clientes.</p>
          </div>
          <span className="pill">Administrador</span>
        </div>
        <div className="adminstats">
          <div>
            <small>Negocios</small>
            <strong>{shops.length}</strong>
          </div>
          <div>
            <small>Activos</small>
            <strong>{shops.filter((s) => s.active).length}</strong>
          </div>
          <div>
            <small>Suspendidos</small>
            <strong>{shops.filter((s) => !s.active).length}</strong>
          </div>
        </div>
        <section className="accountpanel">
          <h2>
            <Building2 size={20} /> Nuevo negocio
          </h2>
          <form
            className="create-shop"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              if (
                await act({
                  type: "createTenant",
                  name: f.get("name"),
                  email: f.get("email"),
                })
              )
                form.reset();
            }}
          >
            <label>
              Nombre del negocio
              <input
                name="name"
                required
                maxLength={45}
                placeholder="Nombre comercial"
              />
            </label>
            <label>
              Correo del propietario
              <input
                name="email"
                type="email"
                required
                placeholder="propietario@negocio.es"
              />
            </label>
            <button className="primary" disabled={busy}>
              <Plus /> Crear negocio
            </button>
          </form>
          {token && <ShareInvite token={token} />}
          <Notice msg={notice} />
          <Notice msg={error} error />
        </section>
        <section className="accountpanel">
          <div className="accountsectionhead">
            <h2>Todos los negocios</h2>
            <input
              aria-label="Buscar negocio"
              type="search"
              placeholder="Buscar por nombre o correo"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </div>
          {loading ? (
            <p>Cargando negocios…</p>
          ) : !shops.length ? (
            <div className="emptyshop">
              <Store />
              <h3>Aún no hay negocios</h3>
              <p>Da de alta a tu primer cliente.</p>
            </div>
          ) : (
            shops
              .filter((s) =>
                (s.name + " " + s.owner_email)
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
              .map((s) => (
                <article className="adminrow" key={s.id}>
                  <div>
                    <strong>{s.name}</strong>
                    <small>{s.owner_email}</small>
                    <small>
                      {s.members} {s.members === 1 ? "miembro" : "miembros"}
                    </small>
                  </div>
                  <span className={"pill " + (!s.active ? "inactive" : "")}>
                    {s.active ? "Activo" : "Suspendido"}
                  </span>
                  <div className="adminactions">
                    {s.invite ? (
                      <button
                        className="outline"
                        onClick={() => share(s.invite)}
                      >
                        <Copy /> Ver invitación
                      </button>
                    ) : (
                      s.members === 0 && (
                        <button
                          className="outline"
                          disabled={busy}
                          onClick={() =>
                            act({ type: "renewOwner", tenantId: s.id })
                          }
                        >
                          Renovar invitación
                        </button>
                      )
                    )}
                    <button
                      className="outline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          s.active &&
                          !confirm(
                            "¿Suspender el acceso y las reservas de " +
                              s.name +
                              "?",
                          )
                        )
                          return;
                        act({
                          type: "setActive",
                          tenantId: s.id,
                          active: !s.active,
                        });
                      }}
                    >
                      {s.active ? "Suspender" : "Reactivar"}
                    </button>
                  </div>
                </article>
              ))
          )}
        </section>
      </main>
    </div>
  );
}
export function Team({ access, tenantId }: any) {
  const [data, set] = useState<any>(),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [token, share] = useState("");
  const refresh = async () => set(await access({ type: "team", tenantId }));
  useEffect(() => {
    refresh().catch((e) => error(e.message));
  }, []);
  async function act(body: any) {
    wait(true);
    error("");
    try {
      const r = await access({ ...body, tenantId });
      if (r.invite) share(r.invite);
      await refresh();
      return true;
    } catch (e: any) {
      error(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  return (
    <div className="team">
      <p>
        Invita empleados mediante su correo. Podrán gestionar el inventario y
        los pedidos de esta tienda.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          if (await act({ type: "invite", email: f.get("email") }))
            form.reset();
        }}
      >
        <label>
          Correo del empleado
          <input name="email" type="email" required />
        </label>
        <button className="primary" disabled={busy}>
          <Plus /> Crear invitación
        </button>
      </form>
      {token && <ShareInvite token={token} />}
      <Notice msg={err} error />
      {!data && !err && <p>Cargando equipo…</p>}
      {data && (
        <>
          <h3>Miembros</h3>
          {data.members.map((m: any) => (
            <div className="teamrow" key={m.user_id}>
              <span>
                <strong>{m.email}</strong>
                <small>{m.role === "owner" ? "Propietario" : "Empleado"}</small>
              </span>
              {m.role === "employee" && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("¿Retirar el acceso de este empleado?"))
                      act({ type: "removeMember", userId: m.user_id });
                  }}
                >
                  Retirar
                </button>
              )}
            </div>
          ))}
          {!!data.invites.length && <h3>Invitaciones pendientes</h3>}
          {data.invites.map((i: any) => (
            <div className="teamrow" key={i.token}>
              <span>
                <strong>{i.email}</strong>
                <small>
                  {new Date(i.expires_at) < new Date()
                    ? "Caducada"
                    : "Pendiente"}
                </small>
              </span>
              <div>
                <button className="outline" onClick={() => share(i.token)}>
                  Enlace
                </button>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => act({ type: "revokeInvite", token: i.token })}
                >
                  Anular
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function Account({ Panel }: any) {
  const [client, setClient] = useState<any>(),
    [session, setSession] = useState<any>(),
    [ready, setReady] = useState(false),
    [recovery, setRecovery] = useState(false),
    [work, setWork] = useState<any>(),
    [shop, setShop] = useState<any>(),
    [admin, setAdmin] = useState(false),
    [error, err] = useState(""),
    [loading, load] = useState(false),
    [inv, invSet] = useState(invitation());
  const identityRef = useRef<string | null>(null);
  useEffect(() => {
    let alive = true,
      sub: any;
    (async () => {
      try {
        const c = await api({ type: "config" });
        if (!alive) return;
        const instance = createClient(c.url, c.key);
        setClient(instance);
        const { data } = instance.auth.onAuthStateChange((event, current) => {
          if (!alive) return;
          const id = current?.user?.id || null;
          if (id !== identityRef.current) {
            identityRef.current = id;
            setShop(null);
            setAdmin(false);
            setWork(undefined);
            err("");
          }
          setSession(current);
          setReady(true);
          if (event === "PASSWORD_RECOVERY") setRecovery(true);
          if (event === "SIGNED_OUT") setRecovery(false);
        });
        sub = data.subscription;
      } catch (e: any) {
        if (alive) {
          err(e.message);
          setReady(true);
        }
      }
    })();
    return () => {
      alive = false;
      sub?.unsubscribe();
    };
  }, []);
  const access = async (data: any) => {
    if (!client) throw Error("No hay sesión.");
    const {
      data: { session: current },
    } = await client.auth.getSession();
    if (!current?.access_token)
      throw Object.assign(Error("Inicia sesión."), { status: 401 });
    return api(data, current.access_token);
  };
  const reload = async () => {
    const id = identityRef.current;
    const current = await access({ type: "workspaces" });
    if (id === identityRef.current) setWork(current);
  };
  // Keep invitation in URL until the verified account actually claims it.
  useEffect(() => {
    if (!session?.user?.id || recovery || !client) return;
    let alive = true;
    load(true);
    err("");
    (async () => {
      let claimed = "";
      if (inv) {
        try {
          const r = await access({ type: "claim", token: inv });
          claimed = r.id;
          clearInvite();
          if (alive) invSet("");
        } catch (e: any) {
          if (alive) err(e.message);
        }
      }
      try {
        const r = await access({ type: "workspaces" });
        if (alive) {
          setWork(r);
          if (claimed)
            setShop(
              r.shops.find((s: any) => s.id === claimed && s.active) || null,
            );
        }
      } catch (e: any) {
        if (alive) err(e.message);
      } finally {
        if (alive) load(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [session?.user?.id, recovery, client]);
  async function logout() {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) {
      err("No se pudo cerrar la sesión. Inténtalo de nuevo.");
      setShop(null);
      setAdmin(false);
    }
  }
  if (!ready || !client)
    return (
      <div className="sd center">
        <section className="card">
          <Brand />
          <h2>{ready ? "Plataforma en configuración" : "Conectando…"}</h2>
          <Notice msg={error} error />
          {ready && (
            <button className="outline" onClick={() => location.reload()}>
              Volver a intentar
            </button>
          )}
        </section>
      </div>
    );
  if (!session || recovery)
    return (
      <Login
        client={client}
        recovery={recovery}
        done={() => setRecovery(false)}
      />
    );
  if (shop)
    return (
      <Panel
        key={shop.id}
        shop={shop}
        access={access}
        exit={async (msg?: string) => {
          setShop(null);
          if (msg) err(msg);
          try {
            await reload();
          } catch (e: any) {
            err(e.message);
          }
        }}
        logout={logout}
      />
    );
  if (admin && work?.admin)
    return (
      <Admin
        access={access}
        back={() => {
          setAdmin(false);
          reload().catch((e) => err(e.message));
        }}
      />
    );
  return (
    <div className="sd account">
      <header className="accountnav">
        <Brand />
        <div className="accountuser">
          <span>{session.user.email}</span>
          <button className="outline" onClick={logout}>
            <LogOut /> Salir
          </button>
        </div>
      </header>
      <main className="accountmain">
        <div className="accountheading">
          <div>
            <h1>Mis espacios de trabajo</h1>
            <p>Selecciona el negocio que quieres gestionar.</p>
          </div>
          {work?.admin && (
            <button className="primary" onClick={() => setAdmin(true)}>
              <ShieldCheck /> Administrar negocios
            </button>
          )}
        </div>
        <Notice msg={error} error />
        {inv && (
          <div className="invitebox">
            <p>
              La invitación está pendiente. Comprueba que has accedido con el
              correo correcto.
            </p>
            <button
              className="outline"
              onClick={() => {
                clearInvite();
                invSet("");
                err("");
              }}
            >
              Descartar invitación
            </button>
          </div>
        )}
        {loading ? (
          <p>Cargando tus negocios…</p>
        ) : work?.shops?.length ? (
          <div className="shopgrid">
            {work.shops.map((s: any) => (
              <button
                className="shopcard"
                disabled={!s.active}
                key={s.id}
                onClick={() => setShop(s)}
              >
                <span className="shopicon">
                  {s.logo ? <img src={s.logo} alt="" /> : <Store />}
                </span>
                <strong>{s.name}</strong>
                <small>
                  {s.active
                    ? s.role === "owner"
                      ? "Propietario"
                      : "Empleado"
                    : "Acceso suspendido"}
                </small>
                <ArrowRight />
              </button>
            ))}
          </div>
        ) : (
          <section className="accountpanel emptyshop">
            <Store />
            <h2>Aún no tienes una tienda asignada</h2>
            <p>
              {work?.admin
                ? "Crea un negocio desde Administración."
                : "Solicita a Voxflows o al propietario de la tienda un enlace privado de invitación."}
            </p>
            <button
              className="outline"
              onClick={() => reload().catch((e) => err(e.message))}
            >
              Actualizar acceso
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
