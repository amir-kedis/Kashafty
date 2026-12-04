import { apiSlice } from "./apiSlice";

const DAILY_URL = "/api/daily";

export type DailyRow = {
  scoutId: number;
  name: string;
  patrol: string | null;
  photoUpdatedAt?: string | null;
  status: "attended" | "execused" | "absent" | "termExecused" | null;
  score: number | null;
  fines: string[];
};

export const dailyApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    GetDaily: builder.query({
      query: (params: { baseName: string; suffixName: string; weekNumber: number; termNumber?: number }) => ({
        url: DAILY_URL,
        method: "GET",
        params,
      }),
      providesTags: ["Attendance", "Scores"],
    }),
    SaveDaily: builder.mutation({
      query: (body: any) => ({ url: DAILY_URL, method: "POST", body }),
      invalidatesTags: ["Attendance", "Scores", "Absence"],
    }),
    SetPatrol: builder.mutation({
      query: (body: { scoutId: number; patrol: string | null }) => ({ url: `${DAILY_URL}/patrol`, method: "PATCH", body }),
      invalidatesTags: ["Attendance"],
    }),
  }),
});

export const { useGetDailyQuery, useSaveDailyMutation, useSetPatrolMutation } = dailyApiSlice;
