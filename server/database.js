import postgres from "postgres";

// Private schema: browser users have no direct access, even if the schema is accidentally exposed.
// The server checks authenticated membership on every operation.
export async function connectDatabase(url, { requestScoped = false } = {}) {
  // For the Supabase pooler, use the fixed CA obtained from official Supabase
  // documentation and configured in Vercel. No runtime certificate downloads.
  const endpoint = new URL(url);
  const productionPooler = process.env.STOCK_DB_MIGRATED === "true" &&
    endpoint.hostname.endsWith(".pooler.supabase.com");
  let ssl;
  if (productionPooler) {
    const ca = process.env.SUPABASE_CA_CERT;
    if (!ca || !ca.includes("-----BEGIN CERTIFICATE-----")) {
      throw new Error("Missing Supabase CA certificate");
    }
    endpoint.searchParams.delete("sslmode");
    ssl = { ca, rejectUnauthorized: true, servername: endpoint.hostname };
  }
  const sql = postgres(productionPooler ? endpoint.toString() : url, {
    ...(ssl ? { ssl } : {}),
    // Supavisor transaction mode cannot safely pipeline concurrent queries.
    // The production API owns one connection per request and awaits every query.
    max: requestScoped ? 1 : 2,
    prepare: false,
    ...(requestScoped ? { fetch_types: false } : {}),
    idle_timeout: requestScoped ? 2 : 15,
    connect_timeout: 5,
  });
  try {
    // Production is provisioned by migrations. Use a limited DML-only role.
    if (process.env.STOCK_DB_MIGRATED === "true") {
      if (!requestScoped) await validateDatabase(sql);
      return sql;
    }
    await sql.begin(async (db) => {
      await db`select pg_advisory_xact_lock(5627119)`;
      await db`create schema if not exists stock_private`;
      await db`revoke all on schema stock_private from public`;
      await db`create table if not exists stock_private.tenants (
        id uuid primary key, data jsonb not null, active boolean not null default true,
        owner_email text not null, created_at timestamptz not null default now()
      )`;
      await db`create table if not exists stock_private.members (
        tenant_id uuid not null references stock_private.tenants(id), user_id uuid not null,
        email text not null, role text not null check(role in ('owner','employee')),
        primary key(tenant_id,user_id)
      )`;
      await db`create index if not exists stock_members_user on stock_private.members(user_id)`;
      await db`create table if not exists stock_private.invites (
        token uuid primary key, tenant_id uuid not null references stock_private.tenants(id),
        email text not null, role text not null check(role in ('owner','employee')),
        expires_at timestamptz not null default(now() + interval '7 days'),
        unique(tenant_id,email)
      )`;
      await db`create table if not exists stock_private.order_links (
        token uuid primary key, tenant_id uuid not null references stock_private.tenants(id)
      )`;
      await db`create table if not exists stock_private.scanner_sessions (
  id uuid primary key,
  tenant_id uuid not null,
  user_id uuid not null,
  token_hash text not null unique check (length(token_hash)=64),
  expires_at timestamptz not null default (now()+interval '20 minutes'),
  connected_at timestamptz,
  event_id uuid,
  pending_code text check (pending_code is null or char_length(pending_code) between 1 and 64),
  unique (tenant_id,user_id),
  foreign key (tenant_id,user_id) references stock_private.members(tenant_id,user_id) on delete cascade
)`;
      for (const table of ["tenants", "members", "invites", "order_links", "scanner_sessions"]) {
        await db`alter table stock_private.${db(table)} enable row level security`;
        await db`revoke all on table stock_private.${db(table)} from public`;
      }
      // These roles exist on Supabase; plain PostgreSQL is supported for tests.
      for (const role of ["anon", "authenticated"]) {
        const [exists] = await db`select 1 from pg_roles where rolname=${role}`;
        if (exists) {
          await db`revoke all on schema stock_private from ${db(role)}`;
          await db`revoke all on all tables in schema stock_private from ${db(role)}`;
        }
      }
    });
    return sql;
  } catch (e) {
    await sql.end();
    throw e;
  }
}

export async function validateDatabase(sql) {
  // Check readiness without retrieving any business data.
  for (const table of ["tenants", "members", "invites", "order_links", "platform_admin", "scanner_sessions"]) {
    await sql`select 1 from stock_private.${sql(table)} limit 0`;
  }
}

// A hung connection must never be reused by an unrelated request. A bounded
// request also prevents abandoned browser polls from filling the server queue.
export async function withDatabase(url, operation, timeoutMs = 10000) {
  const sql = await connectDatabase(url, { requestScoped: true });
  let timer, timedOut = false;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        reject(Object.assign(new Error("Database deadline exceeded"), {code:"DB_TIMEOUT"}));
      }, timeoutMs);
    });
    return await Promise.race([Promise.resolve().then(() => operation(sql)), deadline]);
  } finally {
    clearTimeout(timer);
    await sql.end({ timeout: timedOut ? 0 : 1 }).catch(() => {});
  }
}
