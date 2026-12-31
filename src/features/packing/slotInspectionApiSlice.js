import { apiSlice } from '../../app/apiSlice';

const data = response => response.data;
const tags = ['SlotInspection', 'Slot', 'SlotItem', 'OrderAllocation', 'MakeSpace', 'InventoryProduct', 'InventoryMovement', 'WorkerWork', 'StockReturn'];
const changed = result => result ? tags : [];
const slotInspectionApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getWorkerInspectionHistory: builder.query({
      query: () => '/packing/check-slots/history',
      transformResponse: data,
      providesTags: ['SlotInspection'],
      keepUnusedDataFor: 0,
    }),
    getInspectionOverview: builder.query({
      query: () => '/packing/check-slots?progress=0',
      transformResponse: data,
      providesTags: ['SlotInspection', 'Slot', 'SlotItem', 'OrderAllocation', 'MakeSpace', 'StockReturn'],
    }),
    startInspection: builder.mutation({
      query: body => ({ url: '/packing/check-slots', method: 'POST', body }),
      transformResponse: data,
      invalidatesTags: changed,
    }),
    getInspection: builder.query({
      query: id => '/packing/check-slots/' + id,
      transformResponse: data,
      providesTags: ['SlotInspection'],
      keepUnusedDataFor: 0,
    }),
    updateInspection: builder.mutation({
      query: ({ id, ...body }) => ({ url: '/packing/check-slots/' + id, method: 'POST', body }),
      transformResponse: data,
      invalidatesTags: changed,
    }),
    searchInspectionProducts: builder.query({
      query: ({ id, q }) => ({ url: '/packing/check-slots/' + id + '/products', params: { q } }),
      transformResponse: data,
      keepUnusedDataFor: 0,
    }),
    getAdminInspections: builder.query({
      query: () => '/inventory/check-slots',
      transformResponse: data,
      providesTags: ['SlotInspection', 'Slot', 'SlotItem', 'OrderAllocation'],
    }),
    getAdminInspectionHistory: builder.query({
      query: ({ id, page }) => ({ url: '/inventory/check-slots/' + id, params: { page } }),
      transformResponse: data,
      providesTags: ['SlotInspection'],
    }),
  }),
});

export const { useGetInspectionOverviewQuery, useGetWorkerInspectionHistoryQuery, useStartInspectionMutation, useGetInspectionQuery,
  useUpdateInspectionMutation, useSearchInspectionProductsQuery, useGetAdminInspectionsQuery,
  useGetAdminInspectionHistoryQuery } = slotInspectionApi;
