import { apiSlice } from "./apiSlice";

const SCORES_URL = "/api/scores";

export interface ScoutScoreItem {
  scoutId: number;
  name: string;
  phoneNumber?: string | null;
  attendedCount: number;
  excusedCount: number;
  massesCount: number;
  totalScore: number;
  maxPossibleScore: number;
  weekStatus: string | null;
  weekAttScore: number;
  clothes: number;
  notebook: number;
  participation: number;
  weekScore: number;
}

export interface MassItem {
  massId: number;
  title: string;
  date?: string | null;
  points: number;
  attendedScoutIds: number[];
  scoutScores?: Record<number, number>;
}

export interface ScoresOverviewResponse {
  term: { termNumber: number; termName: string } | null;
  weeks: { weekNumber: number; startDate: string; cancelled: boolean }[];
  selectedWeek: number;
  scouts: ScoutScoreItem[];
  masses: MassItem[];
}

export const scoreApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    GetScoresOverview: builder.query<
      ScoresOverviewResponse,
      { baseName: string; suffixName: string; weekNumber?: number }
    >({
      query: ({ baseName, suffixName, weekNumber }) => ({
        url: `${SCORES_URL}/overview`,
        method: "GET",
        params: {
          baseName,
          suffixName: suffixName ?? "",
          ...(weekNumber ? { weekNumber } : {}),
        },
      }),
      providesTags: ["Scores"],
    }),
    SaveWeeklyEval: builder.mutation<
      { message: string },
      {
        weekNumber: number;
        records: {
          scoutId: number;
          clothes: number;
          notebook: number;
          participation: number;
        }[];
      }
    >({
      query: (body) => ({
        url: `${SCORES_URL}/weekly`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Scores"],
    }),
    CreateMass: builder.mutation<
      { mass: any },
      { baseName: string; suffixName: string; title: string; date?: string; points?: number }
    >({
      query: (body) => ({
        url: `${SCORES_URL}/masses`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Scores"],
    }),
    DeleteMass: builder.mutation<{ message: string }, number>({
      query: (massId) => ({
        url: `${SCORES_URL}/masses/${massId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Scores"],
    }),
    SaveMassAttendance: builder.mutation<
      { message: string },
      { massId: number; records: { scoutId: number; score: number }[] }
    >({
      query: ({ massId, records }) => ({
        url: `${SCORES_URL}/masses/${massId}/attendance`,
        method: "POST",
        body: { records },
      }),
      invalidatesTags: ["Scores"],
    }),
  }),
});

export const {
  useGetScoresOverviewQuery,
  useSaveWeeklyEvalMutation,
  useCreateMassMutation,
  useDeleteMassMutation,
  useSaveMassAttendanceMutation,
} = scoreApiSlice;

