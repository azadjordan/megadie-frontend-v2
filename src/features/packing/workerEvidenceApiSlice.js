import { apiSlice } from '../../app/apiSlice';

const attemptPath = ({ orderId, stage, attemptId }) => `/packing/evidence/${orderId}/${stage}/${attemptId}`;

const workerEvidenceApiSlice = apiSlice.injectEndpoints({
  endpoints: builder => ({
    uploadWorkerPhoto: builder.mutation({
      query: ({ file, revision, ...attempt }) => ({
        url: attemptPath(attempt), params: { revision }, method: 'POST',
        body: new Blob([file], { type: 'application/octet-stream' }), timeout: 45000,
      }),
    }),
    getWorkerEvidenceAttempt: builder.query({
      query: attempt => ({ url: attemptPath(attempt), timeout: 10000 }),
      keepUnusedDataFor: 0,
    }),
    getOrderEvidence: builder.query({
      query: params => ({ url: '/packing/evidence/history', params }),
      providesTags: ['WorkerWork'],
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useUploadWorkerPhotoMutation, useLazyGetWorkerEvidenceAttemptQuery, useGetOrderEvidenceQuery } = workerEvidenceApiSlice;
