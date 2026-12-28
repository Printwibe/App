import type { Db, ObjectId } from "mongodb";
import { getDatabase } from "./mongodb";
import type { Category, CategoryAttributeDef, PreviewTemplate } from "./types";

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "category";
}

export async function generateUniqueCategorySlug(db: Db, name: string): Promise<string> {
  const base = slugify(name);
  let candidate = base;
  let suffix = 2;

  while (await db.collection("categories").findOne({ slug: candidate }, { projection: { _id: 1 } })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

export function normalizeCategoryAttributes(
  attrs: Array<Omit<CategoryAttributeDef, "key"> & { key?: string }>
): CategoryAttributeDef[] {
  const used = new Set<string>();

  return attrs.map((attr) => {
    const rawKey = attr.key && attr.key.trim().length > 0 ? slugify(attr.key) : slugify(attr.label);
    let key = rawKey;
    let suffix = 2;
    while (used.has(key)) {
      key = `${rawKey}-${suffix}`;
      suffix += 1;
    }
    used.add(key);

    const normalized: CategoryAttributeDef = {
      key,
      label: attr.label.trim(),
      type: attr.type,
      role: attr.role,
      filterable: Boolean(attr.filterable),
      required: Boolean(attr.required),
    };

    if ((attr.type === "select" || attr.type === "color") && attr.options) {
      normalized.options = attr.options.map((opt) => opt.trim()).filter(Boolean);
    }

    if (attr.unit && attr.unit.trim().length > 0) {
      normalized.unit = attr.unit.trim();
    }

    return normalized;
  });
}

export function normalizePreviewTemplates(templates?: PreviewTemplate[]): PreviewTemplate[] {
  if (!templates || templates.length === 0) return [];
  const used = new Set<string>();

  return templates.map((tpl, idx) => {
    const rawId = tpl.id && tpl.id.trim().length > 0 ? slugify(tpl.id) : slugify(tpl.label || `view-${idx + 1}`);
    let id = rawId;
    let suffix = 2;
    while (used.has(id)) {
      id = `${rawId}-${suffix}`;
      suffix += 1;
    }
    used.add(id);

    return {
      id,
      label: tpl.label.trim() || `View ${idx + 1}`,
      mockupUrl: (tpl.mockupUrl ?? "").trim(),
      printArea: {
        x: Math.max(0, Math.min(100, tpl.printArea.x)),
        y: Math.max(0, Math.min(100, tpl.printArea.y)),
        width: Math.max(1, Math.min(100, tpl.printArea.width)),
        height: Math.max(1, Math.min(100, tpl.printArea.height)),
      },
    };
  });
}

export async function countProductsInCategory(
  db: Db,
  categoryId: ObjectId,
  categorySlug: string,
  onlyActive = false
): Promise<number> {
  const filter: Record<string, unknown> = {
    $or: [{ categoryId }, { category: categorySlug }],
  };
  if (onlyActive) {
    filter.isActive = true;
  }
  return db.collection("products").countDocuments(filter);
}

/** Product counts for many categories with one database query, by category slug. */
export async function countProductsByCategory(
  db: Db,
  categories: Pick<Category, "_id" | "slug">[],
  onlyActive = false
): Promise<Map<string, number>> {
  const groups = await db
    .collection("products")
    .aggregate<{ _id: { id?: ObjectId; slug?: string }; count: number }>([
      { $match: onlyActive ? { isActive: true } : {} },
      { $group: { _id: { id: "$categoryId", slug: "$category" }, count: { $sum: 1 } } },
    ])
    .toArray();
  return new Map(
    categories.map(({ _id, slug }) => [
      slug,
      groups
        .filter(({ _id: group }) => group.slug === slug || (_id && group.id?.toString() === _id.toString()))
        .reduce((total, { count }) => total + count, 0),
    ])
  );
}

/**
 * When attribute definitions are removed from a category template,
 * preserve any existing values stored on products in that category by
 * moving them into each product's `customFields` array so zero data is lost.
 */
export async function preserveRemovedAttributes(
  db: Db,
  categoryId: ObjectId,
  categorySlug: string,
  previousAttrs: CategoryAttributeDef[],
  nextAttrs: CategoryAttributeDef[]
): Promise<number> {
  const nextKeys = new Set(nextAttrs.map((a) => a.key));
  const removedDefs = previousAttrs.filter((a) => !nextKeys.has(a.key));
  if (removedDefs.length === 0) return 0;

  const productsCol = db.collection("products");
  const products = await productsCol
    .find({
      $or: [{ categoryId }, { category: categorySlug }],
    })
    .toArray();

  let updatedCount = 0;

  for (const product of products) {
    const attrs = (product.attributes ?? {}) as Record<string, unknown>;
    const existingCustomFields = Array.isArray(product.customFields)
      ? ([...product.customFields] as Array<{ label: string; value: string }>)
      : [];

    const unsetFields: Record<string, ""> = {};
    let modified = false;

    for (const def of removedDefs) {
      if (!(def.key in attrs)) continue;
      const rawValue = attrs[def.key];
      unsetFields[`attributes.${def.key}`] = "";
      modified = true;

      if (rawValue !== undefined && rawValue !== null && String(rawValue).trim() !== "") {
        const formattedValue = def.unit
          ? `${String(rawValue).trim()} ${def.unit}`
          : String(rawValue).trim();

        const alreadyExists = existingCustomFields.some(
          (f) => f.label.toLowerCase() === def.label.toLowerCase() && f.value === formattedValue
        );
        if (!alreadyExists) {
          existingCustomFields.push({ label: def.label, value: formattedValue });
        }
      }
    }

    if (modified) {
      await productsCol.updateOne(
        { _id: product._id },
        {
          $set: { customFields: existingCustomFields, updatedAt: new Date() },
          $unset: unsetFields,
        }
      );
      updatedCount += 1;
    }
  }

  return updatedCount;
}

export const DEFAULT_CATEGORIES: Array<Omit<Category, "_id" | "createdAt" | "updatedAt">> = [
  {
    name: "T-Shirts & Hoodies",
    slug: "t-shirts-hoodies",
    description: "Custom printed tees, polos, hoodies, and zippers for individuals, teams, and brands.",
    imageUrl: "",
    customizationMode: "live_preview",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [
      { id: "front", label: "Front", mockupUrl: "", printArea: { x: 28, y: 22, width: 44, height: 50 } },
      { id: "back", label: "Back", mockupUrl: "", printArea: { x: 28, y: 22, width: 44, height: 50 } },
    ],
    attributes: [
      {
        key: "style",
        label: "Style",
        type: "select",
        options: ["Round Neck", "Polo", "Hoodie", "Zipper"],
        role: "variant",
        filterable: true,
        required: true,
      },
      {
        key: "size",
        label: "Size",
        type: "select",
        options: ["XS", "S", "M", "L", "XL", "XXL"],
        role: "variant",
        filterable: true,
        required: true,
      },
      {
        key: "color",
        label: "Color",
        type: "color",
        options: ["White:#FFFFFF", "Black:#111827", "Navy:#0F2744", "Grey:#9CA3AF", "Red:#DC2626"],
        role: "variant",
        filterable: true,
        required: true,
      },
      { key: "fabric", label: "Fabric", type: "text", role: "spec", filterable: true, required: false },
      { key: "gsm", label: "GSM", type: "number", role: "spec", filterable: true, required: false, unit: "GSM" },
      { key: "label-color", label: "Label Color", type: "text", role: "spec", filterable: false, required: false },
    ],
    sortOrder: 0,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Mugs & Glassware",
    slug: "mugs-glassware",
    description: "Personalized ceramic mugs, magic mugs, travel tumblers, beer mugs, and jars.",
    imageUrl: "",
    customizationMode: "live_preview",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [
      { id: "front", label: "Front", mockupUrl: "", printArea: { x: 26, y: 28, width: 48, height: 48 } },
      { id: "wrap", label: "Wrap", mockupUrl: "", printArea: { x: 18, y: 28, width: 64, height: 48 } },
    ],
    attributes: [
      {
        key: "capacity",
        label: "Capacity",
        type: "select",
        options: ["11oz", "14oz", "17oz"],
        role: "variant",
        filterable: true,
        required: true,
      },
      {
        key: "color-finish",
        label: "Color / Finish",
        type: "color",
        options: ["White:#FFFFFF", "Black:#111827", "Navy:#0F2744", "Red:#DC2626", "Frosted:#E2E8F0"],
        role: "variant",
        filterable: true,
        required: false,
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "print-type", label: "Print Type", type: "text", role: "spec", filterable: false, required: false },
      {
        key: "dishwasher-safe",
        label: "Dishwasher Safe",
        type: "select",
        options: ["Yes", "No"],
        role: "spec",
        filterable: true,
        required: false,
      },
    ],
    sortOrder: 1,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Sipper Bottles",
    slug: "sipper-bottles",
    description: "Durable custom-printed sipper bottles for everyday hydration, gyms, and corporate gifting.",
    imageUrl: "",
    customizationMode: "live_preview",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [
      { id: "front", label: "Front", mockupUrl: "", printArea: { x: 32, y: 26, width: 36, height: 50 } },
    ],
    attributes: [
      {
        key: "capacity",
        label: "Capacity",
        type: "select",
        options: ["500ml", "750ml"],
        role: "variant",
        filterable: true,
        required: true,
      },
      {
        key: "color",
        label: "Color",
        type: "color",
        options: ["White:#FFFFFF", "Silver:#CBD5E1", "Black:#111827", "Blue:#0369A1"],
        role: "variant",
        filterable: true,
        required: true,
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "cap-style", label: "Cap Style", type: "text", role: "spec", filterable: false, required: false },
    ],
    sortOrder: 2,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Photoframes",
    slug: "photoframes",
    description: "Framed memories and custom photo plaques crafted for gifting and wall displays.",
    imageUrl: "",
    customizationMode: "live_preview",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [
      { id: "framed", label: "Framed Zone", mockupUrl: "", printArea: { x: 18, y: 18, width: 64, height: 64 } },
    ],
    attributes: [
      {
        key: "size",
        label: "Size",
        type: "select",
        options: ["6x6", "8.5x4.5", "8x10", "12x16"],
        role: "variant",
        filterable: true,
        required: true,
        unit: "inch",
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "finish", label: "Finish", type: "text", role: "spec", filterable: false, required: false },
      {
        key: "orientation",
        label: "Orientation",
        type: "select",
        options: ["Portrait", "Landscape", "Square"],
        role: "spec",
        filterable: true,
        required: false,
      },
    ],
    sortOrder: 3,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Pouches, Tote Bags & Mouse Pads",
    slug: "pouches-tote-bags-mouse-pads",
    description: "Everyday pouches, carry-all tote bags, and desk mouse pads ready for your custom artwork.",
    imageUrl: "",
    customizationMode: "live_preview",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [
      { id: "front", label: "Front", mockupUrl: "", printArea: { x: 24, y: 24, width: 52, height: 52 } },
    ],
    attributes: [
      {
        key: "size",
        label: "Size",
        type: "select",
        options: ["Standard", "Small", "Medium", "Large"],
        role: "variant",
        filterable: true,
        required: false,
      },
      {
        key: "color",
        label: "Color",
        type: "color",
        options: ["Natural:#F5F0E6", "White:#FFFFFF", "Black:#111827", "Navy:#0F2744"],
        role: "variant",
        filterable: true,
        required: false,
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "dimensions", label: "Dimensions", type: "text", role: "spec", filterable: false, required: false },
    ],
    sortOrder: 4,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Pillows & Fridge Magnets",
    slug: "pillows-fridge-magnets",
    description: "Soft personalized cushions, magic pillows, and custom fridge magnets for memorable gifts.",
    imageUrl: "",
    customizationMode: "upload_notes",
    customizationOptional: false,
    defaultCustomizationPrice: 0,
    previewTemplates: [],
    attributes: [
      {
        key: "size",
        label: "Size",
        type: "select",
        options: ["Small", "Medium", "Large", "12x12", "16x16"],
        role: "variant",
        filterable: true,
        required: false,
      },
      {
        key: "finish",
        label: "Finish",
        type: "select",
        options: ["Matte", "Glossy", "Satin", "Sequin"],
        role: "variant",
        filterable: true,
        required: false,
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "shape", label: "Shape", type: "text", role: "spec", filterable: true, required: false },
    ],
    sortOrder: 5,
    isFeatured: true,
    isActive: true,
  },
  {
    name: "Bamboo Gifts & Lampshades",
    slug: "bamboo-gifts-lampshades",
    description: "Handcrafted bamboo gifts and ambient lampshades — buy plain or add custom logo engraving.",
    imageUrl: "",
    customizationMode: "upload_notes",
    customizationOptional: true,
    defaultCustomizationPrice: 0,
    previewTemplates: [],
    attributes: [
      {
        key: "size-variant",
        label: "Size / Variant",
        type: "select",
        options: ["Standard", "Medium", "Large"],
        role: "variant",
        filterable: true,
        required: false,
      },
      { key: "material", label: "Material", type: "text", role: "spec", filterable: true, required: false },
      { key: "dimensions", label: "Dimensions", type: "text", role: "spec", filterable: false, required: false },
      { key: "use-case", label: "Use Case", type: "text", role: "spec", filterable: true, required: false },
    ],
    sortOrder: 6,
    isFeatured: true,
    isActive: true,
  },
];

export async function seedDefaultCategories(
  dbArg?: Db
): Promise<{ created: number; skipped: number; total: number }> {
  const db = dbArg ?? (await getDatabase());
  const collection = db.collection<Category>("categories");
  const now = new Date();

  let created = 0;
  let skipped = 0;

  for (const def of DEFAULT_CATEGORIES) {
    const existing = await collection.findOne({ slug: def.slug }, { projection: { _id: 1 } });
    if (existing) {
      skipped += 1;
      continue;
    }

    await collection.insertOne({
      ...def,
      createdAt: now,
      updatedAt: now,
    });
    created += 1;
  }

  const total = await collection.countDocuments({});
  return { created, skipped, total };
}
