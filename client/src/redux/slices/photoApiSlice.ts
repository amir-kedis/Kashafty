import { apiSlice } from "./apiSlice";

export type PhotoKind = "scout" | "captain";

// Lists and pages read photoUpdatedAt from their own queries, so invalidate them
// all when a photo changes.
const TAGS = ["Scouts", "Captains", "Attendance", "Scores", "Discipline", "Auth"] as const;

export const photoApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    SetPhoto: builder.mutation({
      query: ({ kind, id, image }: { kind: PhotoKind; id: number; image: string }) => ({
        url: `/api/photo/${kind}/${id}`,
        method: "PUT",
        body: { image },
      }),
      invalidatesTags: [...TAGS],
    }),
    DeletePhoto: builder.mutation({
      query: ({ kind, id }: { kind: PhotoKind; id: number }) => ({
        url: `/api/photo/${kind}/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: [...TAGS],
    }),
  }),
});

export const { useSetPhotoMutation, useDeletePhotoMutation } = photoApiSlice;
