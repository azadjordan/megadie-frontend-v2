// src/features/slotItems/slotItemsApiSlice.js
import { apiSlice } from "../../app/apiSlice";

const manualPlacement = (url) => async (body, _api, _options, baseQuery) => {
  const result = await baseQuery({ url, method: "POST", body });
  const warning = result.error?.data;
  if (result.error?.status !== 409 || !warning?.capacityWarning) return result;
  if (!window.confirm(warning.message)) {
    return { error: { status: 409, data: { message: "Cancelled. No stock was changed." } } };
  }
  return baseQuery({ url, method: "POST", body: { ...body, confirmCapacity: warning.capacityWarning } });
};

export const slotItemsApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getSlotItemsByProduct: builder.query({
      query: (arg) => {
        const productId = typeof arg === "string" ? arg : arg?.productId;
        const params =
          typeof arg === "object" && arg?.orderId
            ? { orderId: arg.orderId }
            : undefined;
        return {
          url: `/slot-items/by-product/${productId}`,
          params,
        };
      },
      providesTags: (_result, _error, arg) => {
        const productId = typeof arg === "string" ? arg : arg?.productId;
        const tags = [{ type: "SlotItem", id: "LIST" }];
        if (productId) {
          tags.push({ type: "SlotItem", id: productId });
        }
        return tags;
      },
    }),
    getSlotItemsBySlot: builder.query({
      query: (slotId) => `/slot-items/by-slot/${slotId}`,
      providesTags: (_result, _error, slotId) => [
        { type: "SlotItem", id: `slot-${slotId}` },
      ],
    }),
    adjustSlotItem: builder.mutation({
      queryFn: manualPlacement("/slot-items/adjust"),
      invalidatesTags: (_result, _error, arg) => [
        { type: "SlotItem", id: arg?.productId },
        { type: "SlotItem", id: `slot-${arg?.slotId}` },
        { type: "InventoryProduct", id: arg?.productId },
        { type: "InventoryProduct", id: "LIST" },
        { type: "Slot", id: arg?.slotId },
        { type: "Slot", id: "LIST" },
      ],
    }),
    adjustSlotItemsBulk: builder.mutation({
      queryFn: manualPlacement("/slot-items/adjust-bulk"),
      invalidatesTags: (_result, _error, arg) => {
        const productIds = Array.isArray(arg?.items)
          ? arg.items
              .map((item) => item?.productId || item?.product)
              .filter(Boolean)
          : [];

        return [
          ...productIds.flatMap((productId) => [
            { type: "SlotItem", id: productId },
            { type: "InventoryProduct", id: productId },
          ]),
          { type: "SlotItem", id: `slot-${arg?.slotId}` },
          { type: "SlotItem", id: "LIST" },
          { type: "InventoryProduct", id: "LIST" },
          { type: "InventoryMovement", id: "LIST" },
          { type: "Slot", id: arg?.slotId },
          { type: "Slot", id: "LIST" },
        ];
      },
    }),
    correctSlotItemCount: builder.mutation({
      query: (body) => ({
        url: "/slot-items/correct-count",
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "SlotItem", id: arg?.productId },
        { type: "SlotItem", id: `slot-${arg?.slotId}` },
        { type: "SlotItem", id: "LIST" },
        { type: "InventoryProduct", id: arg?.productId },
        { type: "InventoryProduct", id: "LIST" },
        { type: "InventoryMovement", id: "LIST" },
        { type: "Slot", id: arg?.slotId },
        { type: "Slot", id: "LIST" },
      ],
    }),
    moveSlotItems: builder.mutation({
      queryFn: manualPlacement("/slot-items/move"),
      invalidatesTags: (_result, _error, arg) => [
        { type: "SlotItem", id: `slot-${arg?.fromSlotId}` },
        { type: "SlotItem", id: `slot-${arg?.toSlotId}` },
        { type: "SlotItem", id: "LIST" },
        { type: "Slot", id: arg?.fromSlotId },
        { type: "Slot", id: arg?.toSlotId },
        { type: "Slot", id: "LIST" },
      ],
    }),
    clearSlotItems: builder.mutation({
      query: (body) => ({
        url: "/slot-items/clear",
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "SlotItem", id: `slot-${arg?.slotId}` },
        { type: "SlotItem", id: "LIST" },
        { type: "InventoryProduct", id: "LIST" },
        { type: "Slot", id: arg?.slotId },
        { type: "Slot", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useGetSlotItemsByProductQuery,
  useLazyGetSlotItemsByProductQuery,
  useGetSlotItemsBySlotQuery,
  useAdjustSlotItemMutation,
  useAdjustSlotItemsBulkMutation,
  useCorrectSlotItemCountMutation,
  useMoveSlotItemsMutation,
  useClearSlotItemsMutation,
} = slotItemsApiSlice;
