// src/features/orders/ordersApiSlice.js
import { apiSlice } from "../../app/apiSlice";

const ADMIN_ORDER_STATUSES = ["Processing", "Shipping", "Delivered", "Cancelled"];
const ADMIN_ORDER_WORK_FILTERS = [
  'needsAdmin', 'preparation', 'toInvoice', 'courierPickup', 'toDeliver', 'toFinalize',
  'deliveryAttention', 'needsStockCheck',
  "noInvoice",
  "paymentDue",
  "needsReservation",
  "readyToDeliver",
  "needsStockDeduction",
];

export const ordersApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({

    // ✅ Single order (owner or admin; owner is sanitized)
    getOrderById: builder.query({
      query: (id) => `/orders/${id}`,
      providesTags: (result, _error, id) => [{ type: "Order", id }, ...(result?.data?.user?._id ? [{ type: "User", id: result.data.user._id }] : [])],
    }),

    getFulfillment: builder.query({
      query: id => '/orders/' + id + '/fulfillment',
      providesTags: (_result, _error, id) => [{ type: 'Order', id }, { type: 'User', id: 'LIST' }],
      keepUnusedDataFor: 0,
    }),
    saveFulfillment: builder.mutation({
      query: ({ id, ...body }) => ({ url: '/orders/' + id + '/fulfillment', method: 'PUT', body, timeout: 20000 }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'Order', id }, { type: 'Order', id: 'LIST' },
        'WorkerWork', 'Packing', 'OrderAllocation', 'User'],
    }),
    updateCourierPickup: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/orders/${id}/courier-pickup`, method: 'PUT', body }),
      invalidatesTags: (result, _error, { id }) => result ? [{ type: 'Order', id }, { type: 'Order', id: 'LIST' }, 'Packing', 'WorkerWork'] : [],
    }),

    getOrderMovement: builder.query({
      query: id => ({ url: `/orders/${id}/movement`, timeout: 20000 }),
      keepUnusedDataFor: 0,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),
    updateOrderMovement: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/orders/${id}/movement`, method: 'POST', body, timeout: 20000 }),
      invalidatesTags: (_result, _error, arg) => [
        { type: 'Order', id: arg.id }, { type: 'Order', id: 'LIST' },
        'WorkerWork', 'Packing', 'OrderAllocation', 'SlotItem', 'InventoryProduct', 'Quote',
      ],
    }),
    getOrderFulfillmentSheet: builder.query({
      query: (id) => `/orders/${id}/fulfillment-sheet`,
      keepUnusedDataFor: 0,
    }),
    updateOrderDelivery: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/orders/${id}/delivery-details`, method: "PUT", body }),
      invalidatesTags: (result, _error, arg) => [
        { type: "Order", id: arg.id }, { type: "Order", id: "LIST" },
        ...(result ? [{ type: "Packing", id: arg.id }, { type: "Packing", id: "LIST" }] : []),
        ...(arg.saveCustomerLocation && result?.data?.customerId ? [{ type: "User", id: result.data.customerId }, { type: "User", id: "LIST" }] : []),
      ],
    }),

    // User: my orders (paginated)
    getMyOrders: builder.query({
      query: ({ page = 1, limit = 5 } = {}) =>
        `/orders/my?page=${page}&limit=${limit}`,
      providesTags: (result) => {
        const listTag = { type: "Order", id: "LIST" };
        const rows = result?.data || [];
        return [listTag, ...rows.map((o) => ({ type: "Order", id: o._id }))];
      },
    }),

    // ✅ Admin: all orders list (paginated, newest first)
    getOrdersAdmin: builder.query({
      query: ({
        page = 1,
        limit,
        status = "all",
        paymentStatus = "all",
        work = "all",
        search = "",
      } = {}) => {
        const params = new URLSearchParams();
        params.set("page", String(page));
        if (Number.isFinite(limit)) params.set("limit", String(limit));

        if (status && status !== "all" && ADMIN_ORDER_STATUSES.includes(status)) {
          params.set("status", status);
        }
        if (paymentStatus && paymentStatus !== "all") {
          params.set("paymentStatus", paymentStatus);
        }
        if (work && work !== "all" && ADMIN_ORDER_WORK_FILTERS.includes(work)) {
          params.set("work", work);
        }
        if (search) params.set("search", search);

        return `/orders?${params.toString()}`;
      },
      providesTags: (result) => {
        const listTag = { type: "Order", id: "LIST" };
        const rows = result?.data || [];
        return [listTag, ...rows.map((o) => ({ type: "Order", id: o._id }))];
      },
    }),

    getOrdersWorkSummary: builder.query({
      query: () => "/orders/work-summary",
      providesTags: () => [{ type: "Order", id: "LIST" }],
    }),

    getOrderDeletePreview: builder.query({
      query: (id) => `/orders/${id}/delete-preview`,
      keepUnusedDataFor: 0,
    }),

    // =========================
    // ✅ Admin: create order from quote
    // =========================
    createOrderFromQuote: builder.mutation({
      query: (quoteId) => ({
        url: `/orders/from-quote/${quoteId}`,
        method: "POST",
      }),

      invalidatesTags: (result) => {
        if (!result) return [];

        return [
          { type: "Order", id: "LIST" },      // refresh admin orders list
          { type: "Order", id: result._id },  // new order details
          { type: "Quote", id: "LIST" },      // refresh admin quotes list
          { type: "Quote", id: result.quote } // update quote state (isOrderCreated)
        ];
      },
    }),

    // Admin: update order
    updateOrderByAdmin: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/orders/${id}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "Order", id: "LIST" },
        { type: "Order", id: arg?.id },
      ],
    }),

    // Admin: mark order as delivered (clears quote)
    markOrderDelivered: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/orders/${id}/deliver`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "Order", id: "LIST" },
        { type: "Order", id: arg?.id },
        { type: "Quote", id: "LIST" },
      ],
    }),

    // Admin: cancel order with cleanup (invoice + allocations)
    cancelOrderByAdmin: builder.mutation({
      query: (arg) => ({
        url: `/orders/${typeof arg === "object" ? arg.id : arg}/cancel`,
        method: "POST",
        ...(typeof arg === "object" ? { body: { confirmedPhysicalReturn: arg.confirmedPhysicalReturn } } : {}),
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "Order", id: "LIST" },
        { type: "Order", id: typeof arg === "object" ? arg.id : arg },
        { type: "Invoice", id: "LIST" },
        { type: "Invoice", id: "SUMMARY" },
      ],
    }),

    deleteOrderByAdmin: builder.mutation({
      query: (arg) => ({
        url: `/orders/${typeof arg === "object" ? arg.id : arg}`,
        method: "DELETE",
        ...(typeof arg === "object" ? { body: { confirmedPhysicalReturn: arg.confirmedPhysicalReturn, expectedRevision: arg.expectedRevision } } : {}),
      }),
      invalidatesTags: (_result, _error, arg) => [
        "WorkerWork",
        { type: "Order", id: "LIST" },
        { type: "Order", id: typeof arg === "object" ? arg.id : arg },
        { type: "Quote", id: "LIST" },
        { type: "Invoice", id: "LIST" },
        { type: "Invoice", id: "SUMMARY" },
        { type: "Payment", id: "LIST" },
        { type: "OrderAllocation", id: "LIST" },
        { type: "OrderAllocation", id: `ORDER-${typeof arg === "object" ? arg.id : arg}` },
        { type: "SlotItem", id: "LIST" },
        { type: "Slot", id: "LIST" },
        { type: "InventoryProduct", id: "LIST" },
        { type: "InventoryMovement", id: "LIST" },
        { type: "Packing", id: "LIST" },
        { type: "Packing", id: typeof arg === "object" ? arg.id : arg },
      ],
    }),

  }),
});

export const {
  useGetFulfillmentQuery, useSaveFulfillmentMutation,
  useGetOrderMovementQuery,
  useUpdateCourierPickupMutation,
  useUpdateOrderMovementMutation,
  useGetOrderByIdQuery,
  useLazyGetOrderByIdQuery,
  useLazyGetOrderFulfillmentSheetQuery,
  useUpdateOrderDeliveryMutation,
  useGetMyOrdersQuery,
  useGetOrdersAdminQuery,
  useGetOrdersWorkSummaryQuery,
  useLazyGetOrderDeletePreviewQuery,
  useCreateOrderFromQuoteMutation,
  useUpdateOrderByAdminMutation,
  useMarkOrderDeliveredMutation,
  useCancelOrderByAdminMutation,
  useDeleteOrderByAdminMutation,
} = ordersApiSlice;
