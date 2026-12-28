# PrintWibe - Custom Print E-Commerce Platform

A full-stack e-commerce platform for custom printed merchandise built with Next.js 16 (App Router) and MongoDB.

## Features

- **Dynamic Product Catalog** - Admin-managed categories and attribute templates with variant SKU matrices
- **Hybrid Customization** - Live mockup customization and upload-based print orders powered by Vercel Blob
- **Shopping Cart & Checkout** - GST-inclusive cart with Razorpay online payments and Cash on Delivery (COD)
- **Bulk Quotes & Inquiries** - Customer bulk-quote submission and unified admin inquiries inbox
- **Customer Account** - Authentication, saved addresses, order history, cancellation, and invoice view
- **Admin Dashboard** - Overview KPIs, catalog/category builders, orders & print-sheet view, promo codes, legal pages, and tabbed settings
- **Dual Authentication** - Isolated JWT cookies and MongoDB collections for customers and admins

---

## Tech Stack

| Category       | Technology                                         |
| -------------- | -------------------------------------------------- |
| Framework      | Next.js 16 (App Router)                            |
| Database       | MongoDB (native Node.js driver)                    |
| Authentication | JWT (`auth-token` & `admin-token` HTTP-only cookies) |
| Payments       | Razorpay & Cash on Delivery (COD)                  |
| File Storage   | Vercel Blob                                        |
| Styling        | Tailwind CSS v4                                    |
| UI Components  | shadcn/ui                                          |
| Testing        | Node.js Test Runner (`tsx --test`) + `mongodb-memory-server` |

---

## Local Setup

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env.local` and fill in your credentials (MongoDB, JWT secrets, Razorpay, Vercel Blob, email, and `CRON_SECRET`).

3. **Seed initial data (loads `.env.local` automatically):**

   ```bash
   npm run seed:categories
   npm run seed:admin
   npm run seed:products
   ```

   > `seed:admin` requires `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` (min 12 chars with uppercase, lowercase, number, and symbol), and `ADMIN_SEED_NAME` in `.env.local`.

4. **Start the development server:**

   ```bash
   npm run dev
   ```

5. **Verify quality gates:**

   ```bash
   npm test
   npm run lint
   npx tsc --noEmit
   npm run build
   ```

---

## Architecture & Design

### Authentication Flow

- **Customer Authentication (`/api/auth/*`):**
  - Stored in `users` collection, signed with `JWT_SECRET`, cookie: `auth-token`
- **Admin Authentication (`/api/v1/admin/auth/*`):**
  - Stored in `admins` collection, signed with `ADMIN_JWT_SECRET`, cookie: `admin-token`
- **Route Protection (`middleware.ts`):**
  - `/profile/*` and `/checkout/*` → requires `auth-token`
  - `/v1/admin/*` → requires `admin-token` (except `/v1/admin/login`)

### Scheduled Jobs

- `GET /api/cron/cleanup-designs` (configured in `vercel.json`):
  - Protected by `Authorization: Bearer <CRON_SECRET>`
  - Cleans up expired Vercel Blob design files for orders with `orderStatus: "delivered"` (>180 days) and `orderStatus: "cancelled"` (>90 days)

### Analytics and Cookies

- The admin page `/v1/admin/analytics` loads its numbers with one request when it is opened. It has no timer or live connection, so it does not use up the hosting limits. Days follow Indian time.
- Sales come from the orders. Visitor numbers come from the `visits` collection.
- Nothing is recorded until a visitor accepts the cookie notice (`components/storefront/cookie-notice.tsx`). The same choice switches on Vercel Analytics and Google Analytics (`NEXT_PUBLIC_GA_MEASUREMENT_ID`).
- The browser collects the pages of a visit and sends them together to `/api/visit` when the visitor leaves. A visit holds no name, email, account or IP address, and is deleted after 13 months.
- New cookies must be added to `components/storefront/cookie-details.tsx`, which is shown on the privacy page.

### Database Rules

- `lib/indexes.ts` lists the unique rules (one account per email, one product per link, and so on) and the indexes. The app creates them by itself the first time it needs them.
- MongoDB refuses a unique rule while duplicate records exist. Check before you deploy (it reads only and changes nothing):

  ```bash
  npm run db:check
  ```

---

## Deployment

### Vercel

1. Push the repository to GitHub and import it in Vercel.
2. Add all environment variables from `.env.example` (including `CRON_SECRET` and `BLOB_READ_WRITE_TOKEN`).
3. Deploy — Vercel builds the App Router routes and registers the cleanup cron from `vercel.json`.

---

## Developer Documentation

- **[AI Agent Instructions](.github/copilot-instructions.md)** - Repository conventions and development guidelines

---

## License

MIT License
