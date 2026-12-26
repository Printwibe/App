import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const { seedDefaultCategories } = await import("../lib/categories");
  const result = await seedDefaultCategories();
  console.log(
    `Categories seed complete: ${result.created} created, ${result.skipped} skipped (${result.total} total).`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error("Failed to seed categories:", error);
  process.exit(1);
});
