import { apiSlice } from '../../app/apiSlice';

const returnTag = id => ({ type: 'StockReturn', id });
const orderTags = id => [
  { type: 'Order', id }, { type: 'Order', id: 'LIST' },
  { type: 'Packing', id }, { type: 'Packing', id: 'LIST' },
  { type: 'OrderAllocation', id: 'ORDER-' + id },
];

export const stockReturnApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getStockReturnPreview: builder.query({
      query: id => '/orders/' + id + '/stock-return',
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),
    startStockReturn: builder.mutation({
      query: ({ orderId, ...body }) => ({ url: '/orders/' + orderId + '/stock-return', method: 'POST', body }),
      invalidatesTags: (result, _error, { orderId }) => result ? orderTags(orderId) : [],
    }),
    getStockReturn: builder.query({
      query: id => '/packing/returns/' + id,
      providesTags: (_result, _error, id) => [returnTag(id)],
      keepUnusedDataFor: 0,
    }),
    changeStockReturn: builder.mutation({
      query: ({ id, body }) => ({ url: '/packing/returns/' + id, method: 'POST', body }),
      invalidatesTags: (result, _error, { id, orderId, body: { action } }) => result ? [
        returnTag(id), ...orderTags(orderId),
        ...(['finish', 'resolve'].includes(action)
          ? ['SlotItem', 'Slot', 'InventoryProduct', 'InventoryMovement', 'WorkerWork', returnTag('RECENT'), returnTag('SLOTS')]
          : []),
      ] : [],
    }),
    getRecentStockReturns: builder.query({
      query: ({ page, all }) => ({ url: '/packing/returns/recent', params: { page, ...(all ? { all: '1' } : {}) } }),
      providesTags: [returnTag('RECENT')],
    }),
    getReturnSlots: builder.query({
      query: () => '/packing/returns/slots',
      providesTags: [returnTag('SLOTS')],
    }),
  }),
});

export const {
  useGetStockReturnPreviewQuery, useLazyGetStockReturnPreviewQuery, useStartStockReturnMutation,
  useGetStockReturnQuery, useChangeStockReturnMutation, useGetRecentStockReturnsQuery, useGetReturnSlotsQuery,
} = stockReturnApi;
