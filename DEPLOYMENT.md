# Deploy MT_LUXE

## Before opening the store

The code includes a local demonstration catalog. It is not a real MT_LUXE inventory. The production stack starts with **no sample products** and does not overwrite an existing database.

Prepare the store's actual products, stock, prices, photographs, contact details, business address, delivery zones/times, and return conditions. In `/admin`, publish the hero through the views under **Page d’accueil**. Under **Catégories & livraison**, use **Coordonnées** for contact details and **Conditions de vente** for French/Arabic delivery and return policies. Product photos and descriptions must correspond to what customers will receive. **TU** means taille unique, suitable for bags and accessories.

## HTTPS deployment

Requirements: a Linux server with Docker Engine and Compose, a domain pointing to its public IP, and incoming ports 80/443 open. The production stack exposes only Caddy; PostgreSQL and Gunicorn have no public host ports. Keep the Docker network private. Caddy is the trusted TLS proxy; do not expose the web container directly or place another proxy ahead of it without reviewing forwarded-header handling.

```bash
python3 scripts/configure_production.py --domain shop.your-domain.com --email you@your-domain.com
docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml up -d --build --wait
docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml exec backend python manage.py check --deploy
```

The setup script creates `.env.production` with unique secrets and owner-only file permissions; it refuses to overwrite an existing file. Save its `ADMIN_PASSWORD` securely. Sign in as `manager` at `https://YOUR_DOMAIN/admin`. Existing administrator passwords are never changed by a restart. Change passwords with `manage.py changepassword manager`. Remove the bootstrap `ADMIN_PASSWORD` line after the administrator has been created, then recreate the backend container.

Deployment checks report `security.W005` and `security.W021`: HSTS applies to the store hostname, while subdomain coverage and browser preloading are intentionally disabled. Do not extend HSTS to other hostnames or enroll in preloading until their owners confirm permanent HTTPS support. Investigate any other deployment-check finding.

Once merchant data is entered:

```bash
docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml exec backend python manage.py check_launch
```

This checks actual missing inputs and sample catalog photos; it does not certify business/legal compliance or replace a real-device acceptance check. Confirm an order, set its delivery fee in administration, and verify the final amount in customer tracking before opening orders publicly.

## Operations

- Readiness: `https://YOUR_DOMAIN/healthz/` checks the database without consuming customer rate limits.
- Logs: `docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml logs --tail=100 backend web edge`.
- Cookies: secure, HTTP-only session cookies with a 12-hour lifetime. Django redirects HTTP, with HSTS enabled on HTTPS. Session/API responses use `private, no-store`.
- Rate limiting uses a shared database cache across Gunicorn workers. Each request is attributed through the two internal proxies. This is basic abuse control, not a substitute for upstream traffic filtering at larger scale.
- Orders reserve stock transactionally. Web and native clients send an idempotency key so a lost response can be retried without duplicating an order.
- **Clients** in `/admin` provides private customer history, assessments, notes, and phone block/unblock controls. Blocking and checkout serialize on the same customer row; existing orders and completed retries remain manageable.
- Media is stored in `django-media`; PostgreSQL in `postgres-data`. **Never use `down -v` on the live stack.**
- Run `clearsessions` periodically: `docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml exec -T backend python manage.py clearsessions`.
- The service worker caches only the application shell and up to 60 static resources, not API responses, order details, or uploaded photos. Checkout and live catalog loading need the server.
- Review orders and customer data retention according to your actual operational/legal requirements. Do not retain backups indefinitely.

## Backups and updates

```bash
bash scripts/backup.sh
docker compose --env-file .env.production -p mt-luxe -f compose.production.yaml up -d --build --wait
```

Back up before every release and schedule daily backups. Copy encrypted backups off the server with access restricted to operators. Back up `.env.production` separately in your secret manager; the backup script does not copy secrets. Database and media snapshots are taken sequentially; for a consistent snapshot during active uploads, briefly pause administrative writes. Verify restoration on an isolated stack before relying on backups.

Restore **only to an isolated/empty stack** while its backend is stopped:

1. Restore `database.sql` using `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"` inside the database container.
2. Restore `media.tar.gz` into the media volume as the backend's `app` user.
3. Start the backend, apply migrations, and verify product images, orders, stock, and login.

A frontend rollback does not reverse database migrations. Use the matching code and a tested restore plan if a migration must be rolled back.

The customer-history release applies `0008_customer_history`, linking historical orders by normalized phone while preserving their details and inventory. Back up before updating. After the update, search a known customer in **Clients** and verify their order counts. All migrated customers start with an unreviewed assessment; administrators record incidents and choose any blocks manually.

Migration `0009_size_stock` adds optional quantities for each size/color combination. Existing products keep their current totals and inventory mode. In the product editor, enable **Gérer le stock par taille** and enter the actual quantities under each color; zero-stock sizes become unavailable to customers. Allocations must cover existing reservations, and sizes linked to active/delivered orders remain available for inventory processing.

## Release verification

```bash
npm ci
npm run build
npm audit
.venv/bin/python backend/manage.py test store
npm ci --prefix mobile
npm run typecheck --prefix mobile
```

Use a development/staging database with the sample catalog for `npm run test:e2e`; the browser suite creates test orders. PostgreSQL runs the concurrency tests; SQLite skips them. The native tooling dependencies have explicit patched overrides in `mobile/package.json`; re-run Android export and `npm audit --prefix mobile` when updating Expo. Do not use the local `.env.example` credentials for the public stack.

See [SECURITY.md](SECURITY.md) for the Metro compatibility patch and the outstanding Pillow `ImageMath` advisory, which has no published fix and concerns functionality this application does not use.

## Remaining deployment inputs

The repository does not include your public domain/DNS configuration, hosting account, real inventory/photos, merchant identity/contact information, or approved delivery/return policies. Those must be supplied before public launch. Website code and an Android bundle export do not constitute App Store/Play Store approval or device testing.
