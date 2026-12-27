import { MongoClient } from "mongodb";
import { config } from "dotenv";

// Load environment variables from .env.local, then fallback to .env
config({ path: ".env.local" });
config();

const MONGODB_URI = process.env.MONGODB_URI;

interface SeedProductDef {
  name: string;
  slug: string;
  description: string;
  categorySlug: string;
  basePrice: number;
  customizationPrice: number;
  images: string[];
  variants: Array<{
    size: string;
    color: string;
    stock: number;
    sku: string;
    attributes?: Record<string, string>;
  }>;
  allowCustomization: boolean;
  isFeatured?: boolean;
}

const SAMPLE_PRODUCTS: SeedProductDef[] = [
  {
    name: "Classic Cotton T-Shirt",
    slug: "classic-cotton-t-shirt",
    description:
      "Premium 100% cotton t-shirt, perfect for custom printing. Soft, comfortable, and durable. Available in multiple sizes and colors.",
    categorySlug: "t-shirts-hoodies",
    basePrice: 499,
    customizationPrice: 200,
    images: [
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800",
      "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=800",
    ],
    variants: [
      { size: "S", color: "White", stock: 50, sku: "TSHIRT-W-S", attributes: { size: "S", color: "White" } },
      { size: "M", color: "White", stock: 100, sku: "TSHIRT-W-M", attributes: { size: "M", color: "White" } },
      { size: "L", color: "White", stock: 80, sku: "TSHIRT-W-L", attributes: { size: "L", color: "White" } },
      { size: "XL", color: "White", stock: 60, sku: "TSHIRT-W-XL", attributes: { size: "XL", color: "White" } },
      { size: "M", color: "Black", stock: 100, sku: "TSHIRT-B-M", attributes: { size: "M", color: "Black" } },
      { size: "L", color: "Black", stock: 80, sku: "TSHIRT-B-L", attributes: { size: "L", color: "Black" } },
    ],
    allowCustomization: true,
    isFeatured: true,
  },
  {
    name: "Premium Oversized Hoodie",
    slug: "premium-oversized-hoodie",
    description:
      "Cozy cotton-fleece hoodie built for crisp custom prints. Relaxed everyday fit with kangaroo pocket and reinforced seams.",
    categorySlug: "t-shirts-hoodies",
    basePrice: 1199,
    customizationPrice: 250,
    images: [
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800",
    ],
    variants: [
      { size: "M", color: "Black", stock: 40, sku: "HOOD-B-M", attributes: { size: "M", color: "Black" } },
      { size: "L", color: "Black", stock: 55, sku: "HOOD-B-L", attributes: { size: "L", color: "Black" } },
      { size: "XL", color: "Black", stock: 35, sku: "HOOD-B-XL", attributes: { size: "XL", color: "Black" } },
    ],
    allowCustomization: true,
  },
  {
    name: "Ceramic Coffee Mug",
    slug: "ceramic-coffee-mug",
    description:
      "High-quality ceramic mug with wraparound printing area. Dishwasher and microwave safe. Ideal for gifts and corporate branding.",
    categorySlug: "mugs-glassware",
    basePrice: 299,
    customizationPrice: 150,
    images: [
      "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=800",
    ],
    variants: [
      { size: "325ml", color: "White", stock: 200, sku: "MUG-W-325", attributes: { capacity: "325ml", color: "White" } },
      { size: "325ml", color: "Black", stock: 150, sku: "MUG-B-325", attributes: { capacity: "325ml", color: "Black" } },
    ],
    allowCustomization: true,
    isFeatured: true,
  },
  {
    name: "Stainless Steel Sipper Bottle",
    slug: "stainless-steel-sipper-bottle",
    description:
      "Double-walled insulated stainless steel sipper bottle. Keeps beverages cold for 24 hours and hot for 12 hours.",
    categorySlug: "sipper-bottles",
    basePrice: 799,
    customizationPrice: 200,
    images: [
      "https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=800",
    ],
    variants: [
      { size: "600ml", color: "Silver", stock: 80, sku: "SIP-S-600", attributes: { capacity: "600ml", color: "Silver" } },
      { size: "750ml", color: "Black", stock: 70, sku: "SIP-B-750", attributes: { capacity: "750ml", color: "Black" } },
    ],
    allowCustomization: true,
  },
  {
    name: "Custom Acrylic Photoframe",
    slug: "custom-acrylic-photoframe",
    description:
      "Glossy tabletop photoframe printed with vivid color fidelity for cherished memories and gifting.",
    categorySlug: "photoframes",
    basePrice: 549,
    customizationPrice: 0,
    images: [
      "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?w=800",
    ],
    variants: [
      { size: "6x8 in", color: "Natural", stock: 60, sku: "FRM-NAT-6X8", attributes: { size: "6x8 in", finish: "Natural" } },
      { size: "8x10 in", color: "Black", stock: 45, sku: "FRM-BLK-8X10", attributes: { size: "8x10 in", finish: "Black" } },
    ],
    allowCustomization: true,
  },
  {
    name: "Canvas Tote Bag",
    slug: "canvas-tote-bag",
    description:
      "Heavy-duty reusable cotton canvas tote bag ready for custom logos, artwork, and event merchandise.",
    categorySlug: "pouches-tote-bags-mouse-pads",
    basePrice: 349,
    customizationPrice: 120,
    images: [
      "https://images.unsplash.com/photo-1544816155-12df9643f363?w=800",
    ],
    variants: [
      { size: "Standard", color: "Natural", stock: 120, sku: "TOTE-NAT-STD", attributes: { size: "Standard", color: "Natural" } },
      { size: "Standard", color: "Black", stock: 90, sku: "TOTE-BLK-STD", attributes: { size: "Standard", color: "Black" } },
    ],
    allowCustomization: true,
  },
  {
    name: "Printed Cushion Pillow",
    slug: "printed-cushion-pillow",
    description:
      "Soft satin-finish custom cushion pillow with hidden zip closure and plush filling included.",
    categorySlug: "pillows-fridge-magnets",
    basePrice: 449,
    customizationPrice: 150,
    images: [
      "https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=800",
    ],
    variants: [
      { size: "12x12 in", color: "White", stock: 75, sku: "PLW-W-12", attributes: { size: "12x12 in", color: "White" } },
      { size: "16x16 in", color: "White", stock: 60, sku: "PLW-W-16", attributes: { size: "16x16 in", color: "White" } },
    ],
    allowCustomization: true,
  },
  {
    name: "Handcrafted Bamboo Table Lamp",
    slug: "handcrafted-bamboo-table-lamp",
    description:
      "Eco-friendly woven bamboo lampshade that casts a warm ambient glow. Great standalone or personalized with custom engraving.",
    categorySlug: "bamboo-gifts-lampshades",
    basePrice: 899,
    customizationPrice: 200,
    images: [
      "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=800",
    ],
    variants: [
      { size: "Standard", color: "Natural", stock: 40, sku: "BMB-NAT-STD", attributes: { size: "Standard", finish: "Natural" } },
    ],
    allowCustomization: true,
  },
];

async function seedProducts() {
  if (!MONGODB_URI) {
    console.error("❌ Missing MONGODB_URI environment variable");
    console.log("\nPlease set MONGODB_URI in your .env.local file:");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/?appName=YourApp");
    process.exit(1);
  }

  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    console.log("✓ Connected to MongoDB");

    const db = client.db("printwibe");
    const categoriesCollection = db.collection("categories");
    const productsCollection = db.collection("products");

    const categories = await categoriesCollection.find({}).toArray();
    if (categories.length === 0) {
      console.error(
        "❌ No categories found. Run `npm run seed:categories` before seeding products."
      );
      process.exitCode = 1;
      return;
    }

    const categoryBySlug = new Map(
      categories.map((cat) => [String(cat.slug), cat._id])
    );

    // Check if products already exist
    const existingCount = await productsCollection.countDocuments();
    if (existingCount > 0) {
      console.log(`\n⚠️  Found ${existingCount} existing products in database`);
      console.log("Skipping seed to avoid duplicating existing products.");
      return;
    }

    const now = new Date();
    const products = SAMPLE_PRODUCTS.flatMap((def) => {
      const categoryId = categoryBySlug.get(def.categorySlug);
      if (!categoryId) {
        console.warn(
          `⚠️  Skipping "${def.name}" — category "${def.categorySlug}" not found.`
        );
        return [];
      }

      return [
        {
          name: def.name,
          slug: def.slug,
          description: def.description,
          categoryId,
          category: def.categorySlug,
          basePrice: def.basePrice,
          customizationPrice: def.customizationPrice,
          images: def.images,
          variants: def.variants,
          allowCustomization: def.allowCustomization,
          isFeatured: Boolean(def.isFeatured),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ];
    });

    if (products.length === 0) {
      console.error(
        "❌ No sample products matched the existing categories in the database."
      );
      process.exitCode = 1;
      return;
    }

    const result = await productsCollection.insertMany(products);
    console.log(`\n✓ Successfully seeded ${result.insertedCount} products`);

    console.log("\n📦 Products created:");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    products.forEach((product, index) => {
      console.log(`${index + 1}. ${product.name} (${product.category})`);
      console.log(
        `   Price: ₹${product.basePrice} + ₹${product.customizationPrice} customization`
      );
      console.log(`   Variants: ${product.variants.length} options`);
    });

    console.log("\n✅ Product seeding completed successfully!");
    console.log("\n💡 You can now:");
    console.log("   • View products in admin panel: http://localhost:3000/v1/admin/products");
    console.log("   • Browse products on frontend: http://localhost:3000/products");
  } catch (error) {
    console.error("\n❌ Error seeding products:", error);
    process.exitCode = 1;
  } finally {
    await client.close();
    console.log("\n✓ Database connection closed");
  }
}

seedProducts();
