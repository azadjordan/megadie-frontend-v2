import { apiSlice } from "../../app/apiSlice";

const ADMIN_PAYMENT_METHODS = [
  "Cash",
  "Bank Transfer",
  "Credit Card",
  "Cheque",
  "Other",
];
const ADMIN_PAYMENT_SORTS = [
  "createdNewest",
  "createdOldest",
  "paymentNewest",
  "paymentOldest",
  "amountHigh",
  "amountLow",
  "newest",
  "oldest",
];

const pendingPaymentKeys = new Map();
export const PAYMENT_RETRY_MESSAGE = "The payment result is unclear. Retry with the same details to check it.";

export function isPaymentResultUncertain(error) {
  return Boolean(error && (typeof error.status !== "number" || error.status >= 500));
}

async function submitPayment(api, baseQuery, url, body) {
  const { userInfo, sessionGeneration } = api.getState().auth;
  const actorId = userInfo?._id;
  const details = new TextEncoder().encode(JSON.stringify([actorId, url, body]));
  const digest = await crypto.subtle.digest("SHA-256", details);
  if (api.getState().auth.sessionGeneration !== sessionGeneration) {
    return { error: { status: "CUSTOM_ERROR", error: "Your sign-in changed. Review the payment before submitting again." } };
  }
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  const storageKey = `megadie.pendingPayment.${fingerprint}`;
  let key = pendingPaymentKeys.get(storageKey);
  try {
    key ||= sessionStorage.getItem(storageKey);
  } catch {
    // The in-memory key still supports retries when storage is unavailable.
  }
  key ||= crypto.randomUUID();
  pendingPaymentKeys.set(storageKey, key);
  try {
    sessionStorage.setItem(storageKey, key);
  } catch {
    // Retain the in-memory key.
  }

  const result = await baseQuery({
    url,
    method: "POST",
    headers: { "Idempotency-Key": key },
    body,
    timeout: 20000,
  });
  if (!isPaymentResultUncertain(result.error) && pendingPaymentKeys.get(storageKey) === key) {
    pendingPaymentKeys.delete(storageKey);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // Storage may be unavailable.
    }
  }
  return result;
}

function getInvoiceTagId(invoice) {
  if (!invoice) return "";
  if (typeof invoice === "string") return invoice;
  return String(invoice?._id || invoice?.id || invoice || "");
}

export const paymentsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPaymentsAdmin: builder.query({
      query: ({
        page = 1,
        limit = 20,
        search = "",
        method = "all",
        sort = "createdNewest",
        user,
      } = {}) => {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", String(limit));
        if (search) params.set("search", search);
        if (method && method !== "all" && ADMIN_PAYMENT_METHODS.includes(method)) {
          params.set("method", method);
        }
        if (
          sort &&
          sort !== "createdNewest" &&
          ADMIN_PAYMENT_SORTS.includes(sort)
        ) {
          params.set("sort", sort);
        }
        if (user) params.set("user", user);
        return `/payments?${params.toString()}`;
      },
      providesTags: (result) => {
        const listTag = { type: "Payment", id: "LIST" };
        const rows = result?.data || result?.items || [];
        return [listTag, ...rows.map((p) => ({ type: "Payment", id: p._id }))];
      },
    }),

    addPaymentToInvoice: builder.mutation({
      queryFn: ({ invoiceId, ...body }, api, _options, baseQuery) => {
        delete body.orderId;
        return submitPayment(api, baseQuery, `/payments/from-invoice/${invoiceId}`, body);
      },
      invalidatesTags: (_result, error, arg) => {
        if (isPaymentResultUncertain(error)) return [];
        const tags = [
          { type: "Invoice", id: arg?.invoiceId },
          { type: "Invoice", id: "LIST" },
          { type: "Invoice", id: "SUMMARY" },
          { type: "Payment", id: "LIST" },
        ];
        if (arg?.orderId) {
          tags.push({ type: "Order", id: arg.orderId });
          tags.push({ type: "Order", id: "LIST" });
        }
        return tags;
      },
    }),

    getCustomerPaymentPreview: builder.query({
      query: ({ userId, amount } = {}) => ({
        url: `/payments/customer/${userId}/preview`,
        method: "POST",
        body: amount ? { amount } : {},
      }),
      transformResponse: (response) => response?.data ?? response,
      providesTags: () => [
        { type: "Invoice", id: "SUMMARY" },
        { type: "Invoice", id: "LIST" },
      ],
    }),

    allocateCustomerPayment: builder.mutation({
      queryFn: ({ userId, ...body }, api, _options, baseQuery) => {
        return submitPayment(api, baseQuery, `/payments/customer/${userId}/allocate`, body);
      },
      invalidatesTags: (result, error) => {
        if (isPaymentResultUncertain(error)) return [];
        const tags = [
          { type: "Invoice", id: "SUMMARY" },
          { type: "Invoice", id: "LIST" },
          { type: "Payment", id: "LIST" },
          { type: "Analytics", id: "OVERVIEW" },
          { type: "Analytics", id: "CUSTOMERS" },
        ];
        const allocations = result?.data?.allocations || result?.allocations || [];
        for (const allocation of allocations) {
          const invoiceId = getInvoiceTagId(allocation?.invoice);
          if (invoiceId) tags.push({ type: "Invoice", id: invoiceId });
        }
        return tags;
      },
    }),

    deletePaymentByAdmin: builder.mutation({
      query: (paymentId) => ({
        url: `/payments/${paymentId}`,
        method: "DELETE",
      }),
      invalidatesTags: (result) => {
        const tags = [
          { type: "Payment", id: "LIST" },
          { type: "Invoice", id: "SUMMARY" },
          { type: "Analytics", id: "OVERVIEW" },
          { type: "Analytics", id: "CUSTOMERS" },
        ];
        if (result?.paymentId) {
          tags.push({ type: "Payment", id: result.paymentId });
        }
        if (result?.invoiceId) {
          tags.push({ type: "Invoice", id: result.invoiceId });
          tags.push({ type: "Invoice", id: "LIST" });
        }
        return tags;
      },
    }),
  }),
});

export const {
  useAllocateCustomerPaymentMutation,
  useGetCustomerPaymentPreviewQuery,
  useGetPaymentsAdminQuery,
  useAddPaymentToInvoiceMutation,
  useDeletePaymentByAdminMutation,
} = paymentsApiSlice;
