# PrintWibe Website & Admin Redesign — Design Spec

**Date:** 2026-12-27  
**Project:** `Printwibe/App` (Next.js 16.1.4 App Router, MongoDB, Vercel Blob, Razorpay/COD/UPI)  
**Status:** Ready for user approval (builder check complete)

---

## 1. Intent & Why

PrintWibe is an unfinished custom-printing and personalized-gift e-commerce site serving **individuals and small businesses across India** (all-India shipping only). The existing UI is incomplete and the product schema hardcodes categories to just `"t-shirt" | "shirt" | "mug" | "bottle"`.

The goal is to replace **all** existing storefront and admin UI with a polished, industry-standard experience inspired by PrintWibe's brand assets in `Prathmesh/`, while keeping the working backend infrastructure. Most importantly, the **non-technical shop owner** must be able to run the entire store independently from the admin panel: create brand-new categories, define their attributes, add/edit/duplicate/hide products, manage homepage highlights, fulfill orders with uploaded artwork, and reply to bulk quotes — **zero code changes required**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Rebuild all storefront and admin UI from scratch in a clean, cohesive design system grounded in `Prathmesh/` brand assets and the approved `canon.png` direction.
- Upgrade categories and product attributes from hardcoded TypeScript unions to fully dynamic **Category Templates + Custom Fields** stored in MongoDB.
- Support both buying paths cleanly on one site:
  1. **Direct online checkout** (**Razorpay** — UPI, Cards, Net Banking & Wallets — and **Cash on Delivery**) for single/fixed-price orders. **No manual UPI/QR screenshot payment flow.**
  2. **Bulk / Corporate Quote requests + WhatsApp contact** for larger or custom runs (saved to an Admin Inquiries inbox).
- Support **smart hybrid customization** configured per category by the owner:
  - **Live Preview** (drag/resize/place artwork on a mockup template) for standardized flat/cylindrical printable shapes.
  - **Upload + Notes** for irregular shapes and varied sizes.
  - **Optional Upload + Notes / Buy Plain** for ready-made or simple logo-engraved items (e.g., bamboo gifts).
- Pre-seed the **7 catalogue category groups** from `Prathmesh/PRINTWIBE CATLOGUE(WIP).docx` as editable starting data (categories and natural attribute types only — not importing WIP prices or SKUs as live production claims).
- Fix known existing bugs found during recon (`admin-sidebar.tsx` logout bug, US placeholder store defaults in `app/api/settings/route.ts`, hardcoded category union in `lib/types/index.ts`).

### Non-Goals
- Rebuilding the backend stack from zero (keep Next.js 16, MongoDB native driver, Vercel Blob, Razorpay/COD/UPI, separate user/admin JWT auth).
- Local pickup / multi-branch store inventory workflows (fulfillment is **all-India shipping only**).
- Complex multi-layer Canva/Photoshop clone with custom vector drawing tools or 3D mug rendering.
- Automatic import of WIP catalogue pricing/SKUs or inventing fake reviews, customer counts, phone numbers, or addresses.

### Anti-Goals (Failure even if code works)
- Requiring a developer to add a new category, new product attribute (e.g., Phone Model, Material, GSM, Dimensions), or homepage banner.
- Overwhelming the shop owner with developer jargon (raw slugs, JSON editors, technical error dumps).
- Cluttering product pages with irrelevant attributes (e.g., asking for *GSM* on a ceramic mug or *Capacity* on a T-shirt).
- Fabricating commercial proof (fake star ratings, fake review counts, fake "10,000+ orders", fake Indian phone/address details).

---

## 3. Constraints & Existing Backend Facts

- **Stack to keep:** Next.js `16.1.4` (App Router), React `19.2`, Tailwind CSS `v4`, MongoDB native driver (`mongodb`), Vercel Blob (`@vercel/blob`), Razorpay, Nodemailer, Zod, separate JWT cookies (`auth-token` for customers, `admin-token` for admins).
- **Existing API surface to preserve/extend:**
  - Customer endpoints: `/api/auth/*`, `/api/products`, `/api/products/[slug]`, `/api/cart`, `/api/orders`, `/api/payments/razorpay`, `/api/upload`, `/api/upload-payment-screenshot`, `/api/promo-codes/validate`, `/api/settings`, `/api/payment-settings`, `/api/legal-pages`, `/api/contact`, `/api/user/*`.
  - Admin endpoints: `/api/v1/admin/auth/*`, `/api/v1/admin/products/*`, `/api/v1/admin/orders/*`, `/api/v1/admin/users/*`, `/api/v1/admin/settings`, `/api/v1/admin/payment-settings`, `/api/v1/admin/legal-pages`, `/api/v1/admin/notifications/*`, `/api/v1/admin/upload/*`, `/api/v1/admin/upload-qr`.
  - Note: Existing promo-codes admin API lives at `/api/admin/promo-codes/*` (outside `/api/v1/admin/`). Keep working or add clean `/api/v1/admin/promo-codes/*` alias so all admin calls share one consistent pattern.
- **Confirmed bugs to fix:**
  1. `components/admin/admin-sidebar.tsx` calls `/api/auth/logout` and redirects to `/login` instead of `/api/v1/admin/auth/logout` → `/v1/admin/login`.
  2. `app/api/settings/route.ts` falls back to US placeholders (`San Francisco, CA, United States`, `+1 (555) 123-4567`) while currency is `INR`.
  3. `lib/types/index.ts` restricts `Product.category` to `"t-shirt" | "shirt" | "mug" | "bottle"` and `ProductVariant` to `{ size, color, stock, sku }`.
- **Brand assets on hand (`Prathmesh/`):**
  - `Printwibe Logo-png.png` (gift-box ribbon emblem)
  - `PRINTWIBE_Logo.png` (dark-navy lockup with bilingual `print-wibe / प्रिंट-वाईब` and tagline `"Wear Ideas | Built Excellence"`)
  - `PW_T shirt Back print-01.png` (light-ground lockup)
  - `BackGround.png` and `Template/01.png`, `01A.png`, `02.png`, `02A.png`
- **Build path:** `comp` (`comp-first`) recorded in `.impeccable/config.json` for storefront landing/showcase surfaces. Admin screens are built `code-first`.

---

## 4. Approaches Considered (Categories & Attributes)

| Approach | Summary | Trade-off | Decision |
|---|---|---|---|
| **A — Category Templates + Custom Fields** | Admin manages Categories (name, photo, customization mode, optional mockup template) and defines each category's default attribute fields (marked *Variant* for stock/price or *Spec* for info/filters). Products inherit those fields automatically + allow one-off *"+ Add extra field"*. | Slightly more upfront schema & Category Builder UI, but day-to-day product entry is effortless and storefront filters stay clean and typo-free. | **CHOSEN** |
| **B — Free-form Key-Value per Product** | Categories only hold name/image. Every product requires manually typing attribute names and values from scratch. | Faster to build initially, but tedious for the owner and causes inconsistent keys (`gsm` vs `GSM`) that break filters. | Rejected |
| **C — One Global Attribute List** | Every product form shows all attributes (Size, Color, GSM, Capacity, Dimensions) at once. | Simplest code, but messy and confusing for a non-technical owner. | Rejected |

**Why Approach A is never "fixed":** The 7 categories from `PRINTWIBE CATLOGUE(WIP).docx` are simply pre-seeded MongoDB documents — fully editable, reorderable, hideable, and deletable. The owner can click **Admin → Categories → + New Category** anytime (e.g., *Phone Cases* or *Gift Hampers*), define its custom fields and customization mode, and immediately add products under it with zero code changes.

---

## 5. Approved Visual Direction & Design System

- **Chosen direction:** **The category standard** ([canon.png](file:///c:/Users/Prathmesh/Desktop/printwibe/.impeccable/mocks/decision/canon.png)) — chosen directly on the Impeccable direction decision page (`seed:a2084ca97803b833`, `kind: canon`).
- **Quality benchmark (builder's call — user had no specific preferences):** **VistaPrint India** and **Printo** — clean, fast, commercially trustworthy Indian custom-printing storefronts with effortless mobile browsing and clear action hierarchy.
- **Core palette (grounded in `Prathmesh/` brand assets & `canon.png`):**
  - Primary Brand Navy: `#0f2744` (headings, top announcement bar, primary text accents, footer)
  - Brand Action Cyan: `#009fe3` (primary CTAs, active highlights, cyan accents; use darker `#0369a1` for text-on-white links/prices to meet WCAG AA 4.5:1)
  - Canvas White: `#ffffff` (page ground, cards, header)
  - Soft Surface Gray: `#f1f5f9` (search bar, hero tint, thumbnail frames, admin workspace background)
  - Border Hairline: `#e2e8f0`
  - Body Ink: `#0f172a` / Muted Ink: `#475569` (all text meeting WCAG AA contrast)
- **Typography:** Clean modern geometric sans-serif (`Plus Jakarta Sans` or `DM Sans` — builder picks final Google Font pairing during build, with `Noto Sans Devanagari` loaded for `प्रिंट-वाईब` and tabular numerals for INR pricing, GSM, OZ/ML, quantities, and orders). Minimum `11px` for badges/labels, `14px–16px` for body text.
- **Elevation & shape:** Crisp flat architectural borders (`1px solid #e2e8f0`) with subtle neutral shadows on hover/modals — zero neon glows, zero glassmorphism. Consistent rounded corners (`8px`–`12px`).
- **Logo usage:** Copy optimized brand marks from `Prathmesh/` into `public/brand/` (never fabricate/redraw the PrintWibe gift-box emblem when the real PNG exists). Use clean text lockup paired with the real emblem on small sizes so the tagline stays razor-sharp (fixing the tiny soft subtitle noted in `canon.png`).
- **Comp-first step for storefront:** Because `.impeccable/config.json` records `"buildPath": "comp"`, before building the homepage code, run the Impeccable comp round keeping `canon.png` as compositional option 1 and producing 2 refined compositional variations for user approval (using clean `public/brand/` emblem lockup). Admin screens remain `code-first`.

---

## 6. Starting Categories & Customization Modes (Seed Data)

Seeded into MongoDB `categories` collection (all editable/deletable by the owner):

| # | Category Name | Customization Mode | Default Variant Fields | Default Spec Fields |
|---|---|---|---|---|
| 1 | **T-Shirts & Hoodies** | `live_preview` (Front / Back) | Style (`Round Neck`, `Polo`, `Hoodie`, `Zipper`), Size (`XS`–`XXL`), Color | Fabric, GSM, Label Color |
| 2 | **Mugs & Glassware** | `live_preview` (Front / Wrap) *(overridable per product for Beer/Travel/Jar)* | Capacity (`11oz`, `14oz`, `17oz`), Color / Finish | Material, Print Type, Dishwasher Safe |
| 3 | **Sipper Bottles** | `live_preview` (Front) | Capacity (`500ml`, `750ml`), Color | Material, Cap Style |
| 4 | **Photoframes** | `live_preview` (Framed Zone) | Size (`6x6`, `8.5x4.5`, etc.) | Material, Finish, Orientation |
| 5 | **Pouches, Tote Bags & Mouse Pads** | `live_preview` *(flat items; pouches overridable to `upload_notes`)* | Size, Color | Material, Dimensions |
| 6 | **Pillows & Fridge Magnets** | `upload_notes` *(Magic Pillow overridable to `live_preview`)* | Size, Finish | Material, Shape |
| 7 | **Bamboo Gifts & Lampshades** | `upload_notes` (optional / Buy Plain allowed) | Size / Variant | Material, Dimensions, Use Case |

> **Per-product override:** Even when a category defaults to `live_preview`, the owner can switch any individual product inside it to `upload_notes` or `none` (Buy Plain) with one dropdown.

---

## 7. Storefront UX & Pages

1. **Global Shell:**
   - Slim top navy announcement bar (editable in Admin → Storefront Controls; e.g., `"All-India Shipping · Razorpay & COD Available · Single & Bulk Orders"`).
   - Clean white sticky header: PrintWibe emblem + wordmark, wide central search bar (live/submit product search), `Bulk Quote`, `Account`, `Cart` (with badge count). Secondary clean category strip on desktop; slide-out menu on mobile.
   - Floating **WhatsApp** button (visible only when owner configures a WhatsApp number in Admin Settings — no fake number hardcoded!).
   - Clean footer: categories, quick links, contact info from Admin Settings (hidden/placeholder-prompted until set), legal pages (Privacy, Terms, Shipping & Return Policy for custom prints), payment badges (Razorpay, UPI, COD).

2. **Homepage (`/`):**
   - Split hero banner (headline, short subcopy, `Shop Products` cyan button + `Request Bulk Quote` outline button, studio collage visual — editable from Admin Storefront Controls).
   - **7-Category horizontal strip** (dynamic from MongoDB `categories` where `isActive` & ordered by `sortOrder` — adapts cleanly if owner adds/hides categories).
   - **Featured Products 4-column grid** (badge showing `Live Preview`, `Upload & Notes`, or `Ready to Ship`; INR pricing; quick customize/view CTA).
   - **How It Works** 3-step strip (*Pick Your Product → Customize or Upload → Printed & Shipped Across India*).
   - **Small Business & Bulk Orders band** (clean CTA linking to `/bulk-quote` and WhatsApp if configured).
   - **Print Guidelines & FAQ accordion** (file formats PNG/JPG/SVG/PDF, recommended DPI, dispatch note, custom-print return policy).
   - *No fabricated reviews, ratings, client logos, or order counters.*

3. **Catalog & Category Pages (`/products`, `/products?category=...`):**
   - Dynamic filter sidebar (mobile drawer) generated automatically from the active category's `attributes` marked `filterable: true` (e.g., GSM, Style, Size, Color for T-Shirts; Capacity for Mugs) + Price range + Customization mode toggle + Search & Sort.

4. **Product Detail & Customization (`/products/[slug]` & `/products/[slug]/customize`):**
   - Image gallery with clean studio framing.
   - Dynamic attribute selector (shows Variant fields as clickable swatches/pills updating stock & optional price override; shows Spec fields in a crisp fixed-slot specification table).
   - Clear **Single Order** vs **Need Bulk Pricing?** block (clicking Bulk opens pre-filled `/bulk-quote?product=...`!).
   - Customization flow driven by resolved mode (`product.customizationModeOverride ?? category.customizationMode`):
     - **`live_preview`:** Clean, mobile-friendly mockup canvas (Front/Back/Single view from category's `previewTemplates`), drag/resize/rotate uploaded image, optional text note, add-to-cart saves preview + original high-res upload.
     - **`upload_notes`:** Simple file dropzone (PNG/JPG/JPEG/SVG/PDF), placement dropdown (Front / Back / Wrap / Custom), instruction note box, and optional *"Buy plain (no print)"* checkbox when `customizationOptional` is enabled.
     - **`none`:** Standard variant picker + quantity + Add to Cart.

5. **Bulk Quote / Corporate Order Page (`/bulk-quote`):**
   - Simple plain-English form: Name, Phone/WhatsApp, Email, Business/Event Name (optional), Category/Product picker (pre-filled if coming from a product page), Approximate Quantity, Preferred Date (optional), Design File Upload (optional), Notes.
   - Saves to MongoDB `bulkInquiries`, shows clear confirmation, and offers one-click *"Also message on WhatsApp"* (when WhatsApp number is configured).

6. **Cart, Checkout, Account & Info Pages:**
   - `/cart`: Quantity controls, variant & custom-design thumbnail preview, promo code input, clear INR subtotal/shipping/discount/total breakdown.
   - `/checkout`: Shipping address form (All-India state/PIN), payment selector honoring Admin Payment Settings (**Razorpay** [UPI/Cards/Net Banking/Wallets] and **Cash on Delivery** — no manual UPI/QR screenshot option). Prices shown are **GST-inclusive**; no extra tax line is added at checkout.
   - `/order-success`, `/profile/*` (orders, order detail, invoice, addresses, settings), `/login`, `/register`, `/contact`, `/privacy`, `/terms`.
   - Clean, consistent rebuild in the new design system (preserving existing backend flows).

---

## 8. Admin Panel UX & Pages (`/v1/admin/*`)

**Design principle (Operate mode):** Calm, ultra-clear, plain-English dashboard built for a **non-technical shop owner** — no developer jargon, auto-generated slugs hidden behind an optional "Advanced" toggle, large readable touch targets, clear save confirmations, inline validation, and responsive sidebar/mobile drawer.

1. **Overview (`/v1/admin`):**
   - Action-focused summary cards: *New Orders*, *Pending Bulk Inquiries*, *Low-Stock Variants*, *Active Products*.
   - Recent Orders & Recent Inquiries quick tables + direct shortcuts (`+ Add Product`, `+ New Category`, `Edit Storefront`).
   - Fix logout button to call `/api/v1/admin/auth/logout` and redirect to `/v1/admin/login`.

2. **Categories (`/v1/admin/categories`):**
   - List of all categories with thumbnail, product count, customization mode badge, active toggle, drag/button reorder (`↑`/`↓`), Edit, Delete (blocks delete or warns cleanly if products still exist inside it).
   - **Category Builder form (New / Edit):**
     - Name, short description, cover image upload, Active / Show on Homepage toggles.
     - **Customization settings:** Mode (`Buy Plain` / `Upload & Notes` / `Live Preview`), *"Allow buying plain?"* toggle, *"Extra customization fee (₹)"* default.
     - **Live Preview Template setup** (shown only when `Live Preview` is picked): upload base mockup image(s) (e.g., Front / Back) and draw/adjust a simple printable area box (visual % sliders + live box preview — zero manual coordinates math!).
     - **Field Template Builder:** Add/edit/reorder/remove fields for this category:
       - Field label (e.g., `GSM`, `Size`, `Capacity`, `Phone Model`)
       - Field type (`Short text`, `Number`, `Dropdown options`, `Color swatches`)
       - Options list (for dropdown/color — simple chip input)
       - **Role toggle:** *Spec (info on product page)* vs *Variant (changes stock / price)*
       - **Show in storefront filters?** checkbox
       - **Required?** checkbox

3. **Products (`/v1/admin/products`, `/new`, `/[id]/edit`):**
   - Table with thumbnail, name, category, base price, total stock (amber badge on low stock), active toggle, customization mode badge, search & category filter.
   - Actions: **Edit**, **Duplicate** (copies product as a draft — massive time saver for similar mugs/tees!), **Hide/Show**, **Delete**.
   - **Add/Edit Product form:**
     - **Step 1 — Pick Category:** Exact fields from that category's template appear instantly!
     - **Step 2 — Basic Details:** Product name, images upload (drag/drop multi-upload via existing Vercel Blob endpoint + reorder), short description, base price (₹), optional compare-at price, active & featured toggles.
     - **Step 3 — Specifications:** Fill the category's *Spec* fields + **"+ Add extra field"** for one-off details on just this product.
     - **Step 4 — Variants & Stock:** Grid built from the category's *Variant* fields (e.g., Size + Color) with quick **"Generate combinations"** helper, per-variant Stock, optional Price Override, and auto/editable SKU.
     - **Step 5 — Customization:** Inherits category default cleanly, with one-click override (*Use category default / Live Preview / Upload & Notes / Buy Plain*) and optional custom fee override.
     - Slug auto-generates silently from name (editable only under collapsed *Advanced* section).

4. **Orders (`/v1/admin/orders`, `/[orderId]`):**
   - Clean filters by status (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`) and payment status.
   - **Order Print-Sheet View:** Prominent side-by-side display of each item's variant details, customer's **original uploaded high-res design file** with one-click **Download**, mockup preview (when Live Preview was used), and printing notes — printable cleanly with browser print CSS.
   - Easy status dropdowns, invoice link, and read-only display for any historical legacy `manual_upi`/`manual_qr` orders if present.

5. **Inquiries (`/v1/admin/inquiries`):**
   - Unified inbox with two tabs: **Bulk Quotes** (`bulkInquiries` from `/bulk-quote`, triggering admin notifications) and **Contact Messages** (`contacts` from `/contact`). Status pills (`New`, `Contacted`, `Quoted`, `Closed`), attached artwork download, internal owner note field, and one-click **Reply on WhatsApp** button (when phone provided).

6. **Storefront Controls (`/v1/admin/storefront`):**
   - No-code controls for homepage:
     - Announcement bar text + on/off toggle.
     - Hero headline, subcopy, primary CTA text, hero banner image upload.
     - Select/reorder Featured Categories & Featured Products.
     - Manage FAQ items (add/edit/reorder/remove).

7. **Customers (`/v1/admin/customers`), Promo Codes (`/v1/admin/promo-codes`), & Tabbed Settings (`/v1/admin/settings`):**
   - Keep Customers list/detail and Promo Codes manager cleaned up in the new UI.
   - Consolidate Store Info (name, logo, phone, WhatsApp number, email, address, city/state/PIN, business hours, All-India flat/free-above shipping rules), Payment Methods (Razorpay & COD toggles via `payment-settings`), and Legal Pages (`legalPages` supporting `"terms" | "privacy" | "shipping" | "returns"`) into one clean tabbed **Settings** area (keeping existing `/v1/admin/payments` and `/v1/admin/legal-pages` routes redirecting cleanly or rendering the matching tab so nothing breaks).

---

## 9. MongoDB Data Model Upgrade

### New collection: `categories`
```ts
interface CategoryAttributeDef {
  key: string; // auto-slugified from label, immutable-ish once used
  label: string;
  type: "text" | "number" | "select" | "color";
  options?: string[]; // for "select" / "color" (label or "Name:#hex")
  role: "spec" | "variant";
  filterable: boolean;
  required: boolean;
  unit?: string; // e.g. "GSM", "ml", "oz", "inch"
}

interface PreviewTemplate {
  id: string; // e.g. "front", "back"
  label: string;
  mockupUrl: string;
  printArea: { x: number; y: number; width: number; height: number }; // percentages 0-100
}

interface Category {
  _id?: ObjectId;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  customizationMode: "none" | "upload_notes" | "live_preview";
  customizationOptional: boolean;
  defaultCustomizationPrice: number;
  previewTemplates?: PreviewTemplate[];
  attributes: CategoryAttributeDef[];
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

### Upgraded collection: `products`
- Backward-compatible reads: keep `slug`, `name`, `description`, `images`, `basePrice`, `customizationPrice`, `allowCustomization`, `isActive`, `createdAt`, `updatedAt`.
- Add:
  - `categoryId: ObjectId` (primary link to `categories`) + `category: string` (category slug kept in sync for URL readability & backward compatibility!)
  - `attributes: Record<string, string | number>` (values matching category `spec` fields)
  - `customFields: Array<{ label: string; value: string }>` (one-off product-specific fields)
  - `customizationModeOverride?: "none" | "upload_notes" | "live_preview" | null`
  - `isFeatured?: boolean`
  - `compareAtPrice?: number`
- Upgrade `ProductVariant`:
  ```ts
  interface ProductVariant {
    attributes: Record<string, string>; // e.g. { style: "Polo", size: "L", color: "Navy" }
    size?: string; // kept populated when present for legacy order compatibility
    color?: string;
    priceOverride?: number; // optional variant-level price
    stock: number;
    sku: string;
  }
  ```

### New collection: `bulkInquiries`
```ts
interface BulkInquiry {
  _id?: ObjectId;
  name: string;
  phone: string;
  email?: string;
  companyName?: string;
  productId?: ObjectId;
  productName?: string;
  categoryName?: string;
  quantity: number;
  neededBy?: string;
  designFileUrl?: string;
  notes?: string;
  status: "new" | "contacted" | "quoted" | "closed";
  ownerNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### Upgraded collection: `settings`
- Replace US placeholder defaults in `app/api/settings/route.ts` with clean Indian defaults (`country: "India"`, `currency: "INR"`, empty phone/WhatsApp/address until owner enters real values).
- Add:
  - `whatsappNumber?: string`
  - `freeShippingThreshold?: number`
  - `announcementBar?: { enabled: boolean; text: string }`
  - `hero?: { headline: string; subcopy: string; primaryCta: string; secondaryCta: string; imageUrl?: string }`
  - `faqs?: Array<{ question: string; answer: string }>`
  - `lowStockThreshold?: number` (default `5`)

---

## 10. What's Left to the Builder

- Exact Google Font pairing (`Plus Jakarta Sans` or `DM Sans` + `Noto Sans Devanagari`) verified for crisp readability & Devanagari glyph alignment.
- Copying & optimizing brand marks from `Prathmesh/` into `public/brand/`.
- Generating the 2 extra Impeccable homepage comp variations alongside `canon.png` (and getting user approval on the final homepage comp before coding the storefront).
- Idempotent seed script (`scripts/seed-categories.ts`) creating the 7 starting categories cleanly without duplicating on re-run, plus a safe helper to map any legacy products (`t-shirt`, `shirt`, `mug`, `bottle`) to their new `categoryId`.
- Choosing clean accessible mockup placeholders (white neutral shirt/mug/bottle/frame/tote/pad base images) for `live_preview` templates until the owner uploads real product blanks.
- Checking `/api/admin/promo-codes` vs `/api/v1/admin/promo-codes` auth checks and reusing the existing `verifyAdminToken` helper everywhere.
- Full verification pass: `next build` / TypeScript check, mobile + desktop responsive visual checks on storefront & admin, end-to-end checks for adding a brand-new category + product + checkout + bulk inquiry + admin logout.
- Adding `.superpowers/` to `.gitignore`.

---

## 11. Resolved Builder Check Decisions

### User-confirmed decisions
1. **GST / Tax pricing:** Listed INR prices are **GST-inclusive** — customers pay the exact price shown, with no extra tax added at checkout. (Ignore/deprecate unused `taxRate` field in checkout totals.)
2. **Manual UPI/QR removed:** PrintWibe will use **Razorpay** (which natively covers UPI, cards, net banking & wallets) and **Cash on Delivery (COD)** only. Manual UPI/QR screenshot checkout and QR upload UI are removed from active flows (historical DB records remain readable).
3. **Checkout security hardening is IN scope:**
   - `/api/cart`, `/api/payments/razorpay`, and `/api/orders` must compute item prices, variant `priceOverride`, customization fees, promo discounts, and shipping **server-side** from MongoDB — never trusting browser-sent prices, discounts, or Razorpay amounts.
   - `/api/orders` must verify the Razorpay HMAC signature (`razorpay_order_id | razorpay_payment_id` with `RAZORPAY_KEY_SECRET`) before marking an order `"paid"`.
   - Promo code `usedCount` must be incremented atomically when an order is created with a valid promo code.

### Builder calls (reviewable before approval)
1. **Canonical variant identity:** Every variant gets a unique, auto-generated `sku` (editable by owner). Cart deduplication, order stock deduction (`$inc`), and cancel/restore match by `sku` (falling back to legacy `{ size, color }` only for historical items without `sku`).
2. **Uploads & PDF handling:** Allow `PDF` (plus PNG/JPG/JPEG/SVG) for `upload_notes` and `/bulk-quote` with file-icon preview; keep `live_preview` to image formats (PNG/JPG/JPEG/SVG — no client-side PDF rasterization). Upload customization files directly to Vercel Blob on selection instead of storing base64 inside MongoDB `carts` (prevents hitting the 16MB document limit). Add a rate-limited public upload endpoint for `/bulk-quote` so guests don't need an account to request a quote.
3. **`freeShippingThreshold` rule:** Evaluated on the **post-discount subtotal including customization fees**.
4. **Customization fee & legacy flag:** `customizationPrice` applies whenever `resolvedMode !== "none"` and the customer did not select *"Buy plain"*; `allowCustomization` is derived from `resolvedMode !== "none"`.
5. **Category edit/delete safety:** Hard-block deleting a category that still contains products (prompt the owner to hide it or reassign products first). Keep `category.slug` immutable after creation so URLs never break. When an attribute is removed from a category template, preserve existing values in each product's `customFields` so zero data is lost.
6. **Settings & Legal single source of truth:** Make `phone`, `whatsappNumber`, `address`, `city`, `state`, and `postalCode` optional in `PUT /api/v1/admin/settings` so the owner can save partial updates. Extend `legalPages.type` to `"terms" | "privacy" | "shipping" | "returns"`. Standardize Admin Settings UI on `payment-settings` + `legalPages` (removing duplicate writes into `settings.policies` / `settings.paymentMethods` while keeping safe reads for fallback).
7. **Unified Inquiries inbox:** Display both `/bulk-quote` (`bulkInquiries`) and `/contact` (`contacts`) inside **Admin → Inquiries** as tabs, and trigger admin notifications for new bulk quotes.
