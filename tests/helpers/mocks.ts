import crypto from "node:crypto";

export interface MockBlobRecord {
  pathname: string;
  url: string;
  contentType?: string;
}

export interface BlobMock {
  uploads: MockBlobRecord[];
  deletes: string[];
  put: (
    pathname: string,
    _body: unknown,
    options?: { contentType?: string }
  ) => Promise<{ url: string; pathname: string; contentType: string; downloadUrl: string }>;
  del: (urlOrUrls: string | string[]) => Promise<void>;
  reset: () => void;
}

/**
 * Lightweight in-memory mock for `@vercel/blob` (`put` and `del`).
 * Reusable across API integration tests without making network calls.
 */
export function createBlobMock(baseUrl = "https://mock.blob.vercel-storage.com"): BlobMock {
  const uploads: MockBlobRecord[] = [];
  const deletes: string[] = [];

  return {
    uploads,
    deletes,
    async put(pathname, _body, options) {
      const cleanPath = pathname.replace(/^\/+/, "");
      const url = `${baseUrl}/${cleanPath}`;
      const contentType = options?.contentType || "application/octet-stream";
      uploads.push({ pathname: cleanPath, url, contentType });
      return {
        url,
        downloadUrl: `${url}?download=1`,
        pathname: cleanPath,
        contentType,
      };
    },
    async del(urlOrUrls) {
      const list = Array.isArray(urlOrUrls) ? urlOrUrls : [urlOrUrls];
      deletes.push(...list);
    },
    reset() {
      uploads.length = 0;
      deletes.length = 0;
    },
  };
}

export interface MockRazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: "created";
}

export interface RazorpayMock {
  createdOrders: MockRazorpayOrder[];
  orders: {
    create: (params: {
      amount: number;
      currency?: string;
      receipt?: string;
    }) => Promise<MockRazorpayOrder>;
  };
  signPayment: (orderId: string, paymentId: string, secret?: string) => string;
  reset: () => void;
}

/**
 * Computes a valid Razorpay HMAC-SHA256 payment signature matching Razorpay's webhook/checkout spec.
 */
export function signRazorpayPayment(
  orderId: string,
  paymentId: string,
  secret = process.env.RAZORPAY_KEY_SECRET || "rzp_test_mock_secret_0123456789"
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

/**
 * Lightweight mock for the Razorpay SDK client (`orders.create`) + signature helper.
 */
export function createRazorpayMock(): RazorpayMock {
  const createdOrders: MockRazorpayOrder[] = [];
  let seq = 1;

  return {
    createdOrders,
    orders: {
      async create(params) {
        const order: MockRazorpayOrder = {
          id: `order_mock_${seq++}`,
          amount: params.amount,
          currency: params.currency || "INR",
          receipt: params.receipt,
          status: "created",
        };
        createdOrders.push(order);
        return order;
      },
    },
    signPayment: signRazorpayPayment,
    reset() {
      createdOrders.length = 0;
      seq = 1;
    },
  };
}
