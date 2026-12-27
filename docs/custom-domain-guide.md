# Custom domain guide (P8 day 02-Apr)

Every project can be opened on its **own address**:

| Kind | Example | Who sets it up | https |
|---|---|---|---|
| Project address (subdomain) | `magnolia.onyxrenders.com` | Onyx, in Admin → Website → **Domains & intro** | automatic (wildcard certificate) |
| Client's own domain | `www.magnoliahomes.pk` | the client adds **one DNS record**, Onyx adds the domain in the admin panel | automatic, once DNS is correct |

## For the client (send this)

1. Log in where you bought the domain (GoDaddy, Namecheap, PKNIC reseller, Cloudflare …) → **DNS settings**.
2. Add a record:

   | Type | Name / Host | Value / Points to | TTL |
   |---|---|---|---|
   | CNAME | `www` | `sites.onyxrenders.com` | Automatic / 1 hour |

3. Save. Tell Onyx when it's done.
4. It can take from a few minutes up to 24 hours before the world sees the new record.

**Domain without www** (`magnoliahomes.pk`): most companies don't allow CNAME on the root. Use their **ALIAS / ANAME /
CNAME-flattening** record pointing to `sites.onyxrenders.com`, or simply forward `magnoliahomes.pk` → `https://www.magnoliahomes.pk`.

**Cloudflare**: set the record to *DNS only* (grey cloud) so our server can issue the https certificate.

## For the Onyx team

1. Admin → Website → **Domains & intro** → pick the project.
2. *Client's own domain* → type `www.magnoliahomes.pk` → **Add**. The DNS is checked at once:
   - **Working** (green) — done.
   - **Waiting for DNS** / **DNS not correct** — the card shows exactly what's wrong ("points to … — change it to …").
     Press **Check now** later.
3. The project must be **published** (Project settings → Publish); drafts show "Coming soon".

## How it works (developers)

- `web/src/middleware.ts` reads the `Host` header. If it isn't one of the platform's own hosts (`APP_HOSTS`, the root
  domain, `*.vercel.app`) it asks the API `GET /api/sites/resolve?host=` (cached 30 s) and rewrites every path to
  `/site/<slug>`. Unknown subdomains of the root show "Coming soon".
- A custom domain only resolves when its status is **active** (DNS checked: CNAME → `CNAME_TARGET`, or the same A record).
- `GET /api/sites/tls-check?domain=` answers 200 only for addresses we serve → use it as the *ask* URL of on-demand TLS
  (Caddy `on_demand_tls { ask … }`) so certificates are only issued for real project domains.
- Hosting options for automatic SSL:
  - **Vercel**: add `*.onyxrenders.com` (wildcard, needs Vercel nameservers) and each client domain in the project's
    Domains settings (or via the Vercel API when a domain is added). Certificates are automatic.
  - **Own server**: Caddy in front of Next.js with on-demand TLS + the `tls-check` URL above.
- The API allows CORS from active project addresses automatically (`siteOriginChecker`).
- Each project: one subdomain, up to 5 custom domains; a host can belong to one project only (unique in the database).

## Try it on your own computer

`*.localhost` works without DNS:

1. Domains & intro → Project address `magnolia` → Save → open **http://magnolia.localhost:3000**
2. Client's own domain → `magnolia-homes.localhost` → Add (shows *Working* at once, local only) →
   open **http://magnolia-homes.localhost:3000**

Settings: `SITE_ROOT_DOMAIN`, `CNAME_TARGET`, `WEB_PORT` (backend `.env`), `SITE_ROOT_DOMAIN`, `APP_HOSTS` (web `.env`).
