# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Individuals across India** buying personalized gifts, custom T-shirts, mugs, sipper bottles, photoframes, pillows, pouches, magnets, and ready eco-friendly bamboo gifts.
- **Small businesses across India** ordering branded apparel, corporate/client gifts, and bulk custom prints for teams, promotions, or events.
- **Shop owner (non-technical admin)** managing categories, products, pricing, variants, stock, orders, payments, store settings, and bulk quote inquiries without editing code or contacting a developer.

## Product Purpose
PrintWibe is an unfinished custom-printing e-commerce site being rebuilt with a brand-new storefront and admin UI while keeping its working backend (Next.js 16 App Router, MongoDB, Vercel Blob, Razorpay/COD/UPI, separate admin JWT auth). Success means:
- Customers anywhere in India can buy single items directly online (**Razorpay** — UPI, cards, net banking, wallets — and **Cash on Delivery**; **no manual UPI/QR screenshot flow**) **and** request bulk quotes / reach PrintWibe on WhatsApp. All listed INR prices are **GST-inclusive**.
- The shop owner can add, edit, hide, or remove any category, product, and attribute on their own — starting from the 7 catalogue category groups as seed data, with full freedom to create brand-new categories later.

## Positioning
A single custom-printing and personalized gifting destination serving both one-off personal orders and small-business bulk needs across India — powered by a category-template admin system where standardized flat/cylindrical items offer live mockup preview, while irregular or ready-made items use simple upload-and-notes or plain purchase.

## Operating Context
- **Fulfillment:** All-India shipping only (no local store pickup workflow required).
- **Orders:** Direct online checkout (**Razorpay** and **Cash on Delivery** — no manual UPI/QR screenshot flow; server-side price/discount/signature verification required) for fixed-price items, plus bulk inquiry / quote requests and WhatsApp contact for larger/custom runs. Prices are **GST-inclusive**.
- **Customization modes (configured per category by the owner):**
  - **Live preview** (drag/resize/place) for standardized shapes: T-Shirts/Polos/Hoodies/Zippers, standard 11oz Mugs, straight Sipper Bottles (500/750ml), Mouse Pads, Magic Pillows, Tote Bags, and Photoframes.
  - **Upload + notes** for irregular/varied items: Pouches, Fridge Magnets, Beer/Travel Mugs, Glass Jarmets.
  - **Optional upload + notes or buy plain** for Bamboo Eco-Friendly Gifts & Lampshades.
- **Admin model (Approach A — Category Templates + Custom Fields):** Owner creates/edits categories with their own default attribute fields (variant fields that control stock/price, and spec fields for display/filtering) and can still add one-off custom fields on any individual product.

## Capabilities and Constraints
- **Keep existing backend stack:** Next.js 16.1.4 (App Router), MongoDB native driver, Vercel Blob uploads, Razorpay + COD + manual UPI/QR, separate user (`auth-token`) and admin (`admin-token`) JWT authentication, promo codes, notifications, legal pages.
- **Replace all existing UI:** Do not reuse existing storefront or admin visual layouts/components as the design target.
- **Fix known codebase issues during build:**
  - `lib/types/index.ts` currently hardcodes `category` to `"t-shirt" | "shirt" | "mug" | "bottle"` and limits variants to `size`, `color`, `stock`, `sku`.
  - `components/admin/admin-sidebar.tsx` calls `/api/auth/logout` instead of `/api/v1/admin/auth/logout` and redirects to `/login`.
  - `app/api/settings/route.ts` falls back to US placeholder contact details (San Francisco, `+1 (555)...`) despite INR currency.
- **Category scope from catalogue:** Focus on the 7 category groups only (not importing WIP prices or SKUs as final production claims):
  1. Custom T-Shirts & Hoodies (Round Neck, Polo, Hoodie, Zipper)
  2. Drinkware Mugs & Glassware
  3. Sipper Bottles
  4. Photoframes
  5. Sublimation Pouches, Tote Bags & Mouse Pads
  6. Sublimation Pillows & Fridge Magnets
  7. Bamboo Eco-Friendly Gifts & Lampshades
- **Open/undecided details:** Final store contact phone, WhatsApp number, email, physical business address, shipping fee rules, and live production prices/photos must be editable from Admin Settings / Products and not fabricated as permanent facts.

## Brand Commitments
- **Name:** PrintWibe (`print-wibe` / `प्रिंट-वाईब`)
- **Tagline:** *"Wear Ideas | Built Excellence"*
- **Descriptor:** *"A Destination for Customize T-Shirt Print & Personalized Gift Studio"*
- **Confirmed source assets in `Prathmesh/`:**
  - `Prathmesh/Printwibe Logo-png.png` (gift-box emblem icon)
  - `Prathmesh/PRINTWIBE_Logo.png` (full dark-navy logo lockup with bilingual wordmark and tagline)
  - `Prathmesh/PRINTWIBE_logo final-01.jpg`
  - `Prathmesh/PW_T shirt Back print-01.png` (light-ground lockup)
  - `Prathmesh/BackGround.png`
  - `Prathmesh/Template/01.png`, `01A.png`, `02.png`, `02A.png` (promotional posters)
- **Constraint:** Visual design takes inspiration from the existing `Prathmesh/` brand assets (deep navy, cyan, white, gift-box emblem, bilingual `print-wibe / प्रिंट-वाईब` wordmark).
- **Standing direction commitment:** The user intentionally chose the **category standard** (`.impeccable/mocks/decision/canon.png`) — a clean, familiar, high-craft e-commerce storefront with announcement strip, search header, split hero banner, 7-category thumbnail row, and 4-column product grid in PrintWibe navy and cyan. Execute conventions cleanly at high craft rather than forcing novelty.

## Evidence on Hand
- **Assets:** Brand logos and promotional templates listed above under `Prathmesh/`.
- **Catalogue:** `Prathmesh/PRINTWIBE CATLOGUE(WIP).docx` (31 pages defining the 7 category groups and example attributes like GSM, fabric, label color, capacity in OZ/ML, dimensions).
- **Material note:** `Prathmesh/Template/Material.docx`.
- **Absences (must not be fabricated as real claims):** Customer testimonials/reviews, real order counts, client logos, real shipping SLA guarantees, physical shop street address, real WhatsApp/phone number, final production prices, and real studio product photography.

## Product Principles
1. **Non-technical owner first:** Every category, product, attribute, image, banner, and policy change must work through plain-English forms with zero code edits.
2. **One site, two buying paths:** Single-item online checkout and small-business bulk quote/WhatsApp requests live cleanly side by side without confusing either buyer.
3. **Flexible by default:** Nothing about categories or attributes is hardcoded — the 7 catalogue groups are editable starting data.
4. **Honest print studio:** Real customization clarity (live preview only where the shape fits; upload + notes everywhere else) beats fragile gimmicks.
5. **All-India trust:** Clear INR pricing, Razorpay/COD/UPI transparency, print file guidance, and clean Indian store details everywhere.
