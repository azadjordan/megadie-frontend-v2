import { apiSlice } from '../../app/apiSlice';

const changed = ['MakeSpace', 'SlotInspection', 'Slot', 'SlotItem', 'InventoryMovement', 'InventoryProduct', 'OrderAllocation', 'WorkerWork', 'StockReturn'];
const data = response => response.data;

const makeSpaceApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getMakeSpaceOverview: builder.query({
      query: () => '/packing/make-space?progress=0',
      transformResponse: data,
      providesTags: ['MakeSpace'],
    }),
    checkMakeSpace: builder.mutation({
      query: () => ({ url: '/packing/make-space/check', method: 'POST' }),
      transformResponse: data,
    }),
    skipMakeSpace: builder.mutation({
      query: id => ({ url: '/packing/make-space/shelves/' + id + '/skip', method: 'POST' }),
      transformResponse: data,
      invalidatesTags: (result) => result ? ['MakeSpace'] : [],
    }),
    restoreMakeSpace: builder.mutation({
      query: ({ id, day }) => ({ url: '/packing/make-space/shelves/' + id + '/skip', method: 'DELETE', params: { day } }),
      transformResponse: data,
      invalidatesTags: (result) => result ? ['MakeSpace'] : [],
    }),
    startMakeSpace: builder.mutation({
      query: body => ({ url: '/packing/make-space/jobs', method: 'POST', body }),
      transformResponse: data,
      invalidatesTags: (result) => result ? changed : [],
    }),
    getMakeSpaceJob: builder.query({
      query: id => '/packing/make-space/jobs/' + id,
      transformResponse: data,
      providesTags: ['MakeSpace'],
      keepUnusedDataFor: 0,
    }),
    updateMakeSpace: builder.mutation({
      query: ({ id, ...body }) => ({ url: '/packing/make-space/jobs/' + id, method: 'POST', body }),
      transformResponse: data,
      invalidatesTags: result => result ? changed : [],
    }),
    getMakeSpaceHistory: builder.query({
      query: () => '/packing/make-space/history',
      transformResponse: data,
      providesTags: ['MakeSpace'],
      keepUnusedDataFor: 0,
    }),
    getAdminMakeSpace: builder.query({
      query: (params = {}) => ({ url: '/inventory/make-space', params }),
      transformResponse: data,
      providesTags: ['MakeSpace'],
    }),
  }),
});

export const { useGetMakeSpaceOverviewQuery, useCheckMakeSpaceMutation, useSkipMakeSpaceMutation,
  useRestoreMakeSpaceMutation, useStartMakeSpaceMutation, useGetMakeSpaceJobQuery, useUpdateMakeSpaceMutation, useGetMakeSpaceHistoryQuery,
  useGetAdminMakeSpaceQuery } = makeSpaceApi;
