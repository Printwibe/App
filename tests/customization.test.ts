import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { startTestDb, clearTestDb, stopTestDb, createBlobMock } from "./helpers";

function makeAuthRequest(
  url: string,
  options: {
    method?: string;
    body?: BodyInit | null;
    token?: string;
    contentType?: string;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.contentType) {
    headers.set("content-type", options.contentType);
  }
  if (options.token) {
    headers.set("cookie", `auth-token=${options.token}`);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  });
}

describe("PDP & Hybrid Customization APIs (ticket #21)", () => {
  let userId: ObjectId;
  let userToken: string;
  let productId: ObjectId;
  const blobMock = createBlobMock();

  before(async () => {
    await startTestDb();
    const { generateToken } = await import("@/lib/auth");
    userId = new ObjectId();
    userToken = generateToken(userId.toHexString(), "user");
    const { setUploadBlobHandler } = await import("@/lib/customization");
    setUploadBlobHandler(blobMock.put);
  });

  beforeEach(async () => {
    await clearTestDb();
    blobMock.reset();
    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    await db.collection("users").insertOne({
      _id: userId,
      name: "Test Shopper",
      email: "shopper@example.com",
      password: null,
      role: "user",
      addresses: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const inserted = await db.collection("products").insertOne({
      name: "Classic Cotton Tee",
      slug: "classic-cotton-tee",
      description: "Soft combed cotton tee",
      category: "t-shirts-hoodies",
      basePrice: 499,
      customizationPrice: 120,
      allowCustomization: true,
      isActive: true,
      images: ["https://example.com/tee.png"],
      variants: [
        {
          attributes: { size: "M", color: "Navy" },
          size: "M",
          color: "Navy",
          stock: 10,
          sku: "TEE-M-NVY",
        },
        {
          attributes: { size: "L", color: "Navy" },
          size: "L",
          color: "Navy",
          priceOverride: 549,
          stock: 0,
          sku: "TEE-L-NVY",
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    productId = inserted.insertedId;
  });

  after(async () => {
    const { setUploadBlobHandler } = await import("@/lib/customization");
    setUploadBlobHandler(null);
    await stopTestDb();
  });

  it("rejects unauthenticated uploads with 401", async () => {
    const uploadRoute = await import("@/app/api/upload/route");
    const formData = new FormData();
    formData.append(
      "file",
      new File([Buffer.from("png-bytes")], "logo.png", { type: "image/png" })
    );

    const res = await uploadRoute.POST(
      makeAuthRequest("http://localhost:3000/api/upload", {
        method: "POST",
        body: formData,
      })
    );
    assert.equal(res.status, 401);
  });

  it("accepts PNG, JPG, JPEG, SVG, and PDF uploads via Vercel Blob and returns metadata", async () => {
    const uploadRoute = await import("@/app/api/upload/route");
    const samples = [
      { name: "art.png", type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
      { name: "photo.jpg", type: "image/jpeg", bytes: [0xff, 0xd8, 0xff, 0xe0] },
      { name: "photo2.jpeg", type: "image/jpeg", bytes: [0xff, 0xd8, 0xff, 0xe1] },
      {
        name: "vector.svg",
        type: "image/svg+xml",
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><use xlink:href="#a"/></svg>'),
      },
      { name: "brochure.pdf", type: "application/pdf", bytes: Buffer.from("%PDF-1.7") },
    ];

    for (const sample of samples) {
      const formData = new FormData();
      formData.append(
        "file",
        new File([Uint8Array.from(sample.bytes)], sample.name, { type: sample.type })
      );
      formData.append("productId", productId.toHexString());
      formData.append("designType", "front");

      const res = await uploadRoute.POST(
        makeAuthRequest("http://localhost:3000/api/upload", {
          method: "POST",
          token: userToken,
          body: formData,
        })
      );
      assert.equal(res.status, 200, `Expected 200 for ${sample.name}`);
      const data = (await res.json()) as {
        url: string;
        filename: string;
        contentType: string;
        size: number;
      };
      assert.ok(data.url.startsWith("https://test.public.blob.vercel-storage.com/"));
      assert.equal(data.filename, sample.name);
      assert.equal(data.contentType, sample.type);
      assert.ok(data.size > 0);
    }

    assert.equal(blobMock.uploads.length, samples.length);
  });

  it("rejects invalid file types (.exe, .txt) and PDF in live_preview mode with 400", async () => {
    const uploadRoute = await import("@/app/api/upload/route");

    const invalidFiles = [
      new File([Buffer.from("MZ")], "malware.exe", { type: "application/octet-stream" }),
      new File([Buffer.from("hello")], "notes.txt", { type: "text/plain" }),
      new File([Buffer.from("sneaky")], "fake.png.exe", { type: "image/png" }),
    ];

    for (const file of invalidFiles) {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadRoute.POST(
        makeAuthRequest("http://localhost:3000/api/upload", {
          method: "POST",
          token: userToken,
          body: formData,
        })
      );
      assert.equal(res.status, 400, `Expected 400 for ${file.name}`);
    }

    // PDF rejected specifically in live_preview mode
    const pdfForm = new FormData();
    pdfForm.append("file", new File([Buffer.from("%PDF-1.4")], "design.pdf", { type: "application/pdf" }));
    pdfForm.append("mode", "live_preview");

    const pdfRes = await uploadRoute.POST(
      makeAuthRequest("http://localhost:3000/api/upload", {
        method: "POST",
        token: userToken,
        body: pdfForm,
      })
    );
    assert.equal(pdfRes.status, 400);
    const pdfData = (await pdfRes.json()) as { error: string };
    assert.match(pdfData.error, /PDF/i);
    assert.equal(blobMock.uploads.length, 0);
  });

  it("rejects oversized files (>10MB) with 400", async () => {
    const uploadRoute = await import("@/app/api/upload/route");
    const bigBytes = new Uint8Array(10 * 1024 * 1024 + 1);
    const formData = new FormData();
    formData.append("file", new File([bigBytes], "huge.png", { type: "image/png" }));

    const res = await uploadRoute.POST(
      makeAuthRequest("http://localhost:3000/api/upload", {
        method: "POST",
        token: userToken,
        body: formData,
      })
    );
    assert.equal(res.status, 400);
    const data = (await res.json()) as { error: string };
    assert.match(data.error, /10\s*MB/i);
    assert.equal(blobMock.uploads.length, 0);
  });

  it("rejects base64 data URLs inside cart POST and update-customization PUT", async () => {
    const cartRoute = await import("@/app/api/cart/route");
    const updateRoute = await import("@/app/api/cart/update-customization/route");

    const resPost = await cartRoute.POST(
      makeAuthRequest("http://localhost:3000/api/cart", {
        method: "POST",
        token: userToken,
        contentType: "application/json",
        body: JSON.stringify({
          productId: productId.toHexString(),
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: true,
          customizationData: {
            designLibrary: [
              {
                id: "d1",
                name: "logo.png",
                url: "data:image/png;base64,iVBORw0KGgo=",
              },
            ],
          },
          unitPrice: 499,
          customizationFee: 120,
        }),
      })
    );
    assert.equal(resPost.status, 400);
    const postJson = (await resPost.json()) as { error: string };
    assert.match(postJson.error, /upload/i);

    const resPut = await updateRoute.PUT(
      makeAuthRequest("http://localhost:3000/api/cart/update-customization", {
        method: "PUT",
        token: userToken,
        contentType: "application/json",
        body: JSON.stringify({
          itemIndex: 0,
          customizationData: {
            uploads: [{ url: "data:application/pdf;base64,JVBERi0=", filename: "a.pdf" }],
          },
        }),
      })
    );
    assert.equal(resPut.status, 400);
  });

  it("stores Blob URLs cleanly in cart and enforces zero customization fee when buyPlain is true", async () => {
    const cartRoute = await import("@/app/api/cart/route");

    const res = await cartRoute.POST(
      makeAuthRequest("http://localhost:3000/api/cart", {
        method: "POST",
        token: userToken,
        contentType: "application/json",
        body: JSON.stringify({
          productId: productId.toHexString(),
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 2,
          isCustomized: false,
          buyPlain: true,
          customizationData: {
            mode: "upload_notes",
            buyPlain: true,
          },
          unitPrice: 499,
          customizationFee: 120, // should be zeroed server-side when buyPlain is true
        }),
      })
    );
    assert.equal(res.status, 200);

    const resCustom = await cartRoute.POST(
      makeAuthRequest("http://localhost:3000/api/cart", {
        method: "POST",
        token: userToken,
        contentType: "application/json",
        body: JSON.stringify({
          productId: productId.toHexString(),
          variant: { size: "M", color: "Navy", sku: "TEE-M-NVY" },
          quantity: 1,
          isCustomized: true,
          customizationData: {
            mode: "upload_notes",
            placement: "Front",
            notes: "Center chest print",
            uploads: [
              {
                url: `https://test.public.blob.vercel-storage.com/designs/${userId}/logo.pdf`,
                filename: "logo.pdf",
                contentType: "application/pdf",
                size: 2048,
              },
            ],
          },
          unitPrice: 499,
          customizationFee: 120,
        }),
      })
    );
    assert.equal(resCustom.status, 200);

    const { getDatabase } = await import("@/lib/mongodb");
    const db = await getDatabase();
    const cart = await db.collection("carts").findOne({ userId });
    assert.ok(cart);
    assert.equal(cart.items.length, 2);
    assert.equal(cart.items[0].customizationFee, 0);
    assert.equal(cart.items[1].customizationFee, 120);
    assert.equal(
      cart.items[1].customizationData.uploads[0].url,
      `https://test.public.blob.vercel-storage.com/designs/${userId}/logo.pdf`
    );
  });

  it("computes bulk quote href, variant priceOverride, and mode customization rules accurately", async () => {
    const {
      buildBulkQuoteHref,
      getEffectiveCustomizationFee,
      getEffectiveUnitPrice,
      validateUploadFile,
      getDefaultPrintArea,
    } = await import("@/lib/customization");

    assert.equal(
      buildBulkQuoteHref("classic-cotton-tee", "t-shirts-hoodies"),
      "/bulk-quote?product=classic-cotton-tee&category=t-shirts-hoodies"
    );

    assert.equal(getEffectiveUnitPrice(499, { priceOverride: 549 }), 549);
    assert.equal(getEffectiveUnitPrice(499, {}), 499);

    assert.equal(getEffectiveCustomizationFee("none", 120, false), 0);
    assert.equal(getEffectiveCustomizationFee("live_preview", 120, true), 0);
    assert.equal(getEffectiveCustomizationFee("upload_notes", 120, true), 0);
    assert.equal(getEffectiveCustomizationFee("live_preview", 120, false), 120);
    assert.equal(getEffectiveCustomizationFee("upload_notes", 120, false), 120);

    assert.equal(
      validateUploadFile(
        { name: "spec.pdf", type: "application/pdf", size: 1024 },
        { mode: "live_preview" }
      ).ok,
      false
    );
    assert.equal(
      validateUploadFile(
        { name: "spec.pdf", type: "application/pdf", size: 1024 },
        { mode: "upload_notes" }
      ).ok,
      true
    );

    const fallbackArea = getDefaultPrintArea();
    assert.ok(fallbackArea.width >= 40 && fallbackArea.width <= 60);
    assert.ok(fallbackArea.height >= 40 && fallbackArea.height <= 60);
  });
});
