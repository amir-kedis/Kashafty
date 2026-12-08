import { apiSlice } from "./apiSlice";

const URL = "/api/camp";
const tags = ["Camps"] as any;

export const campApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getCamps: builder.query({ query: () => ({ url: URL }), providesTags: tags }),
    createCamp: builder.mutation({ query: (body: any) => ({ url: URL, method: "POST", body }), invalidatesTags: tags }),
    updateCamp: builder.mutation({
      query: ({ campId, ...body }: any) => ({ url: `${URL}/${campId}`, method: "PATCH", body }),
      invalidatesTags: tags,
    }),
    deleteCamp: builder.mutation({ query: (campId: number) => ({ url: `${URL}/${campId}`, method: "DELETE" }), invalidatesTags: tags }),
    getSectorCamp: builder.query({
      query: ({ campId, ...params }: { campId: number; baseName: string; suffixName: string }) => ({ url: `${URL}/${campId}/sector`, params }),
      providesTags: tags,
    }),
    getCampSummary: builder.query({ query: (campId: number) => ({ url: `${URL}/${campId}/summary` }), providesTags: tags }),
    getMyReceipts: builder.query({ query: () => ({ url: `${URL}/receipts` }), providesTags: tags }),
    addCampParticipant: builder.mutation({
      query: ({ campId, ...body }: { campId: number; scoutId?: number; captainId?: number }) => ({ url: `${URL}/${campId}/participant`, method: "POST", body }),
      invalidatesTags: tags,
    }),
    removeCampParticipant: builder.mutation({ query: (id: number) => ({ url: `${URL}/participant/${id}`, method: "DELETE" }), invalidatesTags: tags }),
    setCampDiscount: builder.mutation({
      query: ({ id, discount }: { id: number; discount: number }) => ({ url: `${URL}/participant/${id}`, method: "PATCH", body: { discount } }),
      invalidatesTags: tags,
    }),
    addCampPayment: builder.mutation({
      query: ({ id, ...body }: { id: number; amount: number; date: string; receivedById: number }) => ({ url: `${URL}/participant/${id}/payment`, method: "POST", body }),
      invalidatesTags: tags,
    }),
    deleteCampPayment: builder.mutation({ query: (id: number) => ({ url: `${URL}/payment/${id}`, method: "DELETE" }), invalidatesTags: tags }),
    addCampHandover: builder.mutation({
      query: ({ campId, ...body }: any) => ({ url: `${URL}/${campId}/handover`, method: "POST", body }),
      invalidatesTags: tags,
    }),
    deleteCampHandover: builder.mutation({ query: (id: number) => ({ url: `${URL}/handover/${id}`, method: "DELETE" }), invalidatesTags: tags }),
    addCampExpense: builder.mutation({
      query: ({ campId, ...body }: { campId: number; amount: number; date: string; description: string }) => ({ url: `${URL}/${campId}/expense`, method: "POST", body }),
      invalidatesTags: tags,
    }),
    deleteCampExpense: builder.mutation({ query: (id: number) => ({ url: `${URL}/expense/${id}`, method: "DELETE" }), invalidatesTags: tags }),
    confirmCampHandover: builder.mutation({ query: (id: number) => ({ url: `${URL}/handover/${id}/confirm`, method: "POST" }), invalidatesTags: tags }),
  }),
});

export const {
  useGetCampsQuery,
  useCreateCampMutation,
  useUpdateCampMutation,
  useDeleteCampMutation,
  useGetSectorCampQuery,
  useGetCampSummaryQuery,
  useGetMyReceiptsQuery,
  useAddCampParticipantMutation,
  useRemoveCampParticipantMutation,
  useSetCampDiscountMutation,
  useAddCampPaymentMutation,
  useDeleteCampPaymentMutation,
  useAddCampHandoverMutation,
  useDeleteCampHandoverMutation,
  useConfirmCampHandoverMutation,
  useAddCampExpenseMutation,
  useDeleteCampExpenseMutation,
} = campApiSlice;
