import { apiSlice } from '../../app/apiSlice';

const couriersApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getCouriers: builder.query({
      query: () => '/couriers',
      providesTags: ['Courier'],
    }),
    saveCourier: builder.mutation({
      query: ({ _id, ...body }) => ({
        url: _id ? '/couriers/' + _id : '/couriers',
        method: _id ? 'PATCH' : 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { _id }) => _id ? ['Courier', 'Order', 'Packing', 'WorkerWork'] : ['Courier'],
    }),
  }),
});

export const { useGetCouriersQuery, useLazyGetCouriersQuery, useSaveCourierMutation } = couriersApi;
