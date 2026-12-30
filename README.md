# MT_LUXE — Accessories & Bags

A complete Algerian French/Arabic storefront, with MT_LUXE branding, a plum-and-ivory mobile-first design, and prices in Algerian dinars (DZD / DA / د.ج).

**Stack:** Django REST Framework · PostgreSQL · Vite · React · TypeScript · React Native Web · Expo / React Native · Docker Compose.

## Run locally with Docker

For public HTTPS deployment, unique credentials, backups, and launch checks, see [DEPLOYMENT.md](DEPLOYMENT.md). The stack below is for local development.

```bash
cp .env.example .env
docker compose up --build -d
```

| Service | URL |
| --- | --- |
| Storefront / installable PWA | http://localhost:8080 |
| Searchable shop | http://localhost:8080/boutique |
| Shareable product example | http://localhost:8080/produit/1/le-t-shirt-essentiel |
| Store management dashboard | http://localhost:8080/admin |
| Django administration | http://localhost:8080/django-admin/ |
| Product API | http://localhost:8080/api/products/ |

The example environment creates the local administrator **`admin` / `EpureLocal2026!`**. Administrator credentials are read from `.env`; existing passwords are never overwritten on restart.

Compose starts PostgreSQL, runs migrations and the initial catalog seed, collects Django static assets, and serves the Vite production build with Nginx. Database and Django static files use named volumes. The database is not exposed on a host port.

```bash
docker compose logs -f backend
docker compose exec backend python manage.py changepassword admin
docker compose down
```

`WEB_PORT` changes the published port. Add the corresponding origin to `CSRF_TRUSTED_ORIGINS`.

## Local development

Requirements: Node.js 22+, Python 3.12+.

```bash
npm ci
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
python backend/manage.py migrate
python backend/manage.py seed
python backend/manage.py createsuperuser
python backend/manage.py runserver 0.0.0.0:8001
```

In another terminal:

```bash
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` to Django on **8001**. Local development uses SQLite; Docker uses PostgreSQL. Django settings read the process environment; `.env` is loaded by Docker Compose.

## Native iOS / Android application

`mobile/` is an Expo/React Native application. It shares the catalog types, brand, and landing defaults with the website and connects to the same Django API. Neither client falls back to demonstration products when the API is unavailable.

```bash
cd mobile
cp .env.example .env
npm ci
npm start
```

Open it in Expo Go, or use `npm run android` / `npm run ios` with a configured emulator or simulator. Set `EXPO_PUBLIC_API_URL` in `mobile/.env`:

- iOS simulator: `http://localhost:8001/api`
- Android emulator: `http://10.0.2.2:8001/api`
- Physical phone: `http://YOUR_COMPUTER_LAN_IP:8001/api`
- Docker backend: `http://YOUR_COMPUTER_LAN_IP:8080/api`

For a physical device, add the computer's LAN IP to Django's `ALLOWED_HOSTS`. The phone and computer must be on the same network.

The native app includes French/Arabic switching, RTL, catalog search, category/size/color/price filters, favorites, persistent cart, product selection, cash-on-delivery checkout, confirmation, and order tracking. Store administration is available through the web dashboard. `mobile/eas.json` includes development, APK preview, and production build profiles; set your app identifiers and API URL before creating store builds.

```bash
npx eas-cli build --profile preview --platform android
```

## Features

### Customer experience

- Instant French/Arabic switch, persisted language preference, and fully mirrored RTL layouts.
- Responsive storefront, searchable catalog, category/size/color/price filters, and price/newness sorting.
- Product details, color/size selection (including **TU**, taille unique), inventory-aware quantity controls, and mobile sticky add-to-cart. Product-specific measurements and care instructions belong in the merchant's description.
- Persistent cart and favorites.
- Checkout collects first name, last name, telephone, and delivery address.
- Cash on delivery in Algerian dinars. Cart and checkout show only the product subtotal, excluding delivery. Set each order’s delivery fee in administration; tracking then shows products + delivery = final payment. Currency and locale settings are in `shared/market.json`.
- Dedicated `/boutique` page with visible instant search, filters, sorting, and detailed/compact grids. Search and filter state live in the URL and survive refresh and browser navigation.
- Shareable `/produit/{id}/{slug}` product pages with native sharing, copy-link actions, canonical URLs, related products, and real links that open in new tabs.
- Algerian phone normalization: `06…`, `+213…`, and `00213…` identify the same order when tracking; Arabic-Indic digits are supported.
- Server-calculated prices/totals, transactional stock reservation, and aggregate stock validation across cart variants.
- Persistent checkout retry keys prevent duplicate orders and reservations after a lost response.
- Confirmation with a copyable reference, plus tracking by reference **and phone number**.
- Order tracking responses do not expose delivery addresses, surnames, or telephone numbers.
- PWA manifest, raster/maskable icons, and a production service worker. Previously visited app assets can be used offline. Checkout, administration, and live order status require the API.
- Keyboard-accessible dialogs, focus containment/restoration, reduced-motion support, and responsive mobile navigation.

### Administration

- Session-based staff authentication with CSRF protection.
- Create/edit/delete bilingual products; upload JPEG, PNG or WebP photos (up to 5 MB), preview images, or use an image URL.
- Add, rename, and remove bilingual categories. Categories in use must be reassigned before deletion.
- Filter orders by status, date range, reference, customer, or phone. Edit customer details, address, tracking number, status, and delivery fee.
- **Physical stock** decreases only when an order is marked **delivered** (received by the customer). **Returned** restores delivered quantities exactly once.
- Pending, preparing, and shipped orders **reserve** units. Customer availability is physical stock minus reservations, preventing overselling. Cancelling releases the reservation; an undelivered shipment returned by the carrier releases its reservation without adding extra stock.
- Repeated delivery/return updates do not double-count stock. Returned and cancelled orders are terminal; an administrator can mark an active order delivered directly.
- New orders wait for a manually confirmed delivery fee. In the order editor, enter a fee (0 for free delivery) and save to publish the final payment in customer tracking. Updating customer details or status alone does not confirm a fee. **Catégories & livraison** stores an optional reference tariff that the administrator can explicitly select for an order; it is never applied automatically.
- Product deletion preserves order snapshots and is blocked while active or delivered orders still need that product for inventory/returns.
- Inventory, order, and delivered-sales overview.
- **Page d’accueil**: edit the hero with French/Arabic text, photo uploads or URLs, optional mobile photos, separate desktop/mobile cropping, button labels/internal links, and optional photo captions. Desktop/mobile previews support both languages. Changes are drafts until **Publier la page d’accueil**; **Annuler les modifications** restores the last publication.
- **Catégories & livraison → Informations de la boutique**: publish legal name, address, email, phone, and actual French/Arabic delivery and return policies. Customer pages display the published policies rather than fixed template promises.
- Uploaded photos are restricted to JPEG, PNG and WebP, capped at 25 megapixels, oriented, stripped of metadata, and resized to a maximum 2400px edge.

### Color quantities and dimensions

In a product's editor:

- **Gérer le stock par couleur** enables a physical quantity for each color. Enter **0** to make that color unavailable. Reservations reduce the quantity customers can select; delivery deducts the ordered color, cancellation releases its reservation, and a delivered return restores it once. The total is calculated from the color quantities.
- New products use color stock by default. Existing products retain their shared total until you enable color stock and allocate quantities. The editor shows the previous total and existing color reservations. A color tied to an active or delivered order cannot be removed while its inventory may still need updating.
- **Type de taille** switches between standard sizes (`TU`, `XS`, `S`, `M`, `L`, `XL`, `XXL`) and **Dimensions / texte libre**. Enter one option per line, for example `24 * 46 cm` or `30 × 50 × 12 cm` (up to 20 options, 80 characters each).
- Dimension labels appear in product selection, filters, cart, checkout, administration and tracking. Existing order labels remain unchanged if the product is edited later.

Color quantities are shared across that color's size/dimension options; this is not separate stock for every color-and-size combination.

Migration `0002_inventory_categories` preserves existing orders and converts old checkout deductions for pending/preparing/shipped orders into reservations. Already delivered orders stay deducted. Uploaded images persist in the `django-media` Docker volume, served by Nginx; local development uses `backend/media/`.

Migration `0003_manual_delivery_confirmation` preserves existing order prices as confirmed quotes. New orders have `shipping_confirmed: false` until an administrator saves their delivery fee.

Landing content is stored in the database (`StoreSetting`, key `landing`), with initial defaults from `shared/landing.json`. Publishing survives restarts and supplies the native app’s hero text and photo too. Uploaded landing photos use `/media/landing/` in the persistent media volume.

The former editorial section below the products and its navigation link have been removed. Legacy `editorial` data remains in the API document for compatibility, but is no longer rendered or exposed by the editor. Migration `0004_mt_luxe_brand` hides the former section and updates untouched hero defaults, preserving custom copy and uploaded photos.

Migration `0005_checkout_attempt` adds transactional checkout deduplication. Migration `0006_landing_copy` replaces only untouched default hero copy; customized merchant content is preserved.

Migration `0007_color_stock_dimensions` adds the product inventory/sizing modes and expands order size labels. It preserves existing stock totals, reservations, colors and order history.

## API

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/products/` | Public |
| GET | `/api/products/{id}/` | Public |
| POST / PUT / PATCH / DELETE | `/api/products/…` | Staff + CSRF |
| GET | `/api/categories/` | Public |
| POST / PUT / PATCH / DELETE | `/api/categories/…` | Staff + CSRF |
| POST (multipart `image`) | `/api/admin/images/` | Staff + CSRF |
| GET / PATCH | `/api/settings/delivery/` | Public read / Staff + CSRF write |
| GET / PUT | `/api/settings/landing/` | Public read / Staff + CSRF write |
| GET / PUT | `/api/settings/profile/` | Public read / Staff + CSRF write |
| GET | `/healthz/` | Database readiness, independent of API throttles |
| GET | `/api/auth/session/` | Session state and CSRF token |
| POST | `/api/auth/login/` | CSRF token required |
| POST | `/api/auth/logout/` | Staff + CSRF |
| POST | `/api/orders/` | Customer checkout |
| POST | `/api/orders/track/` | Reference + phone |
| GET | `/api/admin/orders/` | Staff |
| GET | `/api/admin/orders/{id}/` | Staff |
| PATCH | `/api/admin/orders/{id}/status/` | Staff + CSRF |
| PATCH | `/api/admin/orders/{id}/` | Staff + CSRF |

Order listing accepts `status`, `search`, `from`, and `to` query parameters (dates: `YYYY-MM-DD`, Algeria timezone). Product responses include `stock` (physical), `reserved`, and `available_stock`.

Landing PUT replaces the complete `hero` and `editorial` document returned by GET. Both languages require a title; optional text may be blank. Image positions are percentages (0–100). Button links must target `/`, `/boutique` (including filters), or a `/produit/{id}/…` page. Image uploads accept the optional multipart field `purpose=landing` (default: `products`).

Checkout example:

Send an optional UUID `Idempotency-Key` header. Reuse it with the same payload after a network failure: the API returns the existing order without reserving stock again. A different payload with the same key returns HTTP 409. Both supplied clients send this header.

```json
{
  "first_name": "Sara",
  "last_name": "Amrani",
  "phone": "0612345678",
  "address": "12 Rue des Fleurs, Alger 16000",
  "items": [
    { "product_id": 1, "size": "M", "color_hex": "#f2f0e8", "quantity": 1 }
  ]
}
```

## Verification

```bash
npm run build
.venv/bin/python backend/manage.py test store
npm run typecheck --prefix mobile
```

For browser integration tests, start the local frontend/API, create an administrator matching the test environment, and install Chromium:

```bash
npx playwright install chromium
E2E_ADMIN_USER=admin E2E_ADMIN_PASSWORD='EpureLocal2026!' npm run test:e2e
```

Against Docker:

```bash
E2E_BASE_URL=http://localhost:8080 npm run test:e2e
```

The browser suite covers catalog search/filtering, favorites, French/Arabic switching, mobile cart persistence, real checkout, tracking, product CRUD, inventory edits, order status updates, shareable product URLs, copied links, refresh/back/forward navigation, URL-based shop filters, grid layouts, empty states, and mobile RTL product pages. It creates clearly named `E2E` test orders.

The backend suite covers manual delivery confirmation, order editing/filtering, image validation/uploads, category management, reservations, overselling, delivery/return idempotency, migration of existing inventory, phone normalization, privacy, authentication, and CSRF. PostgreSQL also runs concurrent checkout and repeated delivery/return tests. Landing tests cover staff-only publication, CSRF, bilingual persistence, invalid content rejection, uploads, draft isolation/undo, responsive previews, and the rendered storefront branding audit.

The current build passed **49 PostgreSQL tests** and **16 deployed browser tests**, including per-color stock, custom dimensions, concurrent checkout, delivery/returns, lost-response retries, policy publication, unavailable photos/APIs, and service-worker privacy. Web/mobile type checks and the Android bundle export passed. An isolated production stack was checked with local HTTPS for secure cookies, CSRF, redirects, readiness and an empty initial catalog. Public-domain certificate issuance and native device/store acceptance still depend on the deployment environment.

## Project layout

```text
src/                    Vite storefront, admin UI, shared types
src/components/         Product, cart, checkout, admin, native-web primitives
backend/config/         Django configuration
backend/store/          Models, API, seed command, migrations, tests
shared/catalog.json     Initial bilingual demonstration catalog
shared/market.json      Algerian currency and locale configuration
shared/landing.json     Default bilingual landing-page content
shared/profile.json     Empty merchant information defaults
mobile/                 Expo / React Native iOS and Android app
public/                 PWA assets and service worker
docker/                 Nginx reverse-proxy configuration
tests/                  Playwright integration tests
compose.yaml            Web + Django + PostgreSQL
compose.production.yaml HTTPS production stack with Caddy
```

## Configuration

Brand artwork is derived from the supplied MT_LUXE logo. `public/brand/` contains the cropped artwork; `shared/brand.ts` and `src/brand.css` define the palette. `scripts/prepare_brand_assets.py /path/to/original.jpeg` regenerates the logo and installable app icons using Pillow. Local development seeds demonstration products from `shared/catalog.json`; production explicitly disables sample seeding. Restarting does not reset inventory, delete existing samples, or restore deleted products. Replace demonstration products and Unsplash imagery with real inventory before launch. The website uses Google Fonts with local system-font fallbacks. Publish real contact information through the administration's business settings; it is stored in the database.

Use the separate production stack and instructions in [DEPLOYMENT.md](DEPLOYMENT.md). PWA installation requires HTTPS or localhost. Cash on delivery is implemented; no online payment processor, SMS provider, or carrier API is configured. Tracking numbers and delivery statuses are managed in the dashboard. Dependency audit details and the Expo compatibility patch are documented in [SECURITY.md](SECURITY.md).
