import { toast } from "react-toastify";
import { useState, useEffect } from "react";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";

import {
  useGetSectorAttendanceQuery,
  useUpsertSectorAttendanceMutation,
} from "../redux/slices/attendanceApiSlice";

export const useScoutAttendance = (
  chosenWeek,
  termNumber,
  overrideSector?: { baseName?: string; suffixName?: string },
) => {
  const [attendance, setAttendance] = useState([]);
  const userInfo: { rSectorBaseName: string; rSectorSuffixName: string } =
    useAuthUser();
  const baseName = overrideSector?.baseName ?? userInfo?.rSectorBaseName;
  const suffixName = overrideSector?.suffixName ?? userInfo?.rSectorSuffixName;

  let {
    data: scouts,
    isLoading,
    isFetching,
    isSuccess,
    isError,
    error,
  } = useGetSectorAttendanceQuery(
    {
      weekNumber: parseInt(chosenWeek),
      termNumber,
      baseName,
      suffixName,
    },
    { refetchOnMountOrArgChange: true, skip: !chosenWeek || !baseName }
  );

  const [upsertSectorAttendance, { isLoading: isLoadingUpsertAttendance }] =
    useUpsertSectorAttendanceMutation();

  useEffect(() => {
    if (isSuccess && !isLoading && !isFetching && scouts) {
      scouts = scouts?.body;
      // A week that hasn't been recorded yet starts with everyone present;
      // the captain only unticks who was absent.
      const formattedScouts = scouts.map((scout) => {
        const status = scout?.attendanceStatus ?? "attended";
        return {
          ...scout,
          attendanceStatus: status,
          present: status === "attended",
          excused: status === "execused",
          id: scout.scoutId,
          name: scout.name,
        };
      });
      setAttendance(formattedScouts);
    }
  }, [isSuccess, isLoading, isFetching, chosenWeek, scouts]);

  async function upsertAttendance() {
    const attendanceReqBody = attendance.map((scout) => ({
      ...scout,
      attendanceStatus: scout?.attendanceStatus ?? "absent",
      weekNumber: parseInt(chosenWeek),
      termNumber,
      sectorBaseName: baseName,
      sectorSuffixName: suffixName,
    }));

    console.log(attendanceReqBody);
    try {
      const res = await upsertSectorAttendance({
        attendanceRecords: attendanceReqBody,
      });
      console.log(res?.data);
      toast.success("تم تسجيل الغياب بنجاح");
    } catch (err) {
      console.log(err?.data?.message);
      toast.error("حدث خطأ أثناء تسجيل الغياب");
      toast.error(err?.data?.arabicMessage);
    }
  }

  return {
    attendance,
    setAttendance,
    isLoading,
    isFetching,
    isSuccess,
    isError,
    error,
    upsertAttendance,
    isLoadingUpsertAttendance,
  };
};
