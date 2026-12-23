import { apiSlice } from "./apiSlice";

const DISCIPLINE_URL = "/api/discipline";

export type DisciplineType = "termExcuse" | "warning" | "honorCouncil" | "expel" | "unexpel";

export const disciplineApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    GetSectorDiscipline: builder.query({
      query: (params: { baseName: string; suffixName: string }) => ({
        url: `${DISCIPLINE_URL}/sector`,
        method: "GET",
        params,
      }),
      providesTags: ["Discipline"],
    }),
    GetDisciplineLog: builder.query({
      query: (params: { type?: string; termNumber?: number }) => ({
        url: `${DISCIPLINE_URL}/log`,
        method: "GET",
        params,
      }),
      providesTags: ["Discipline"],
    }),
    GetLetters: builder.query({
      query: (params: { baseName: string; suffixName: string }) => ({
        url: `${DISCIPLINE_URL}/letters`,
        method: "GET",
        params,
      }),
      providesTags: ["Discipline"],
    }),
    GetLetter: builder.query({
      query: (id: number) => ({ url: `${DISCIPLINE_URL}/letters/${id}`, method: "GET" }),
      providesTags: ["Discipline"],
    }),
    CancelDiscipline: builder.mutation({
      query: (id: number) => ({ url: `${DISCIPLINE_URL}/${id}`, method: "DELETE" }),
      invalidatesTags: ["Discipline", "Scouts", "Attendance", "Scores", "Absence"],
    }),
    AddDiscipline: builder.mutation({
      query: ({ scoutId, type, note }: { scoutId: number; type: DisciplineType; note?: string }) => ({
        url: `${DISCIPLINE_URL}/scout/${scoutId}`,
        method: "POST",
        body: { type, note },
      }),
      // Expelling or a term excuse changes scout lists, attendance and grades too
      invalidatesTags: ["Discipline", "Scouts", "Attendance", "Scores", "Absence"],
    }),
  }),
});

export const {
  useGetSectorDisciplineQuery,
  useGetDisciplineLogQuery,
  useAddDisciplineMutation,
  useGetLettersQuery,
  useGetLetterQuery,
  useCancelDisciplineMutation,
} = disciplineApiSlice;
