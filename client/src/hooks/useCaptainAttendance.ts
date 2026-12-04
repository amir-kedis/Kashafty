import { toast } from "react-toastify";
import { useState, useEffect } from "react";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";

import {
  useGetUnitAttendanceQuery,
  useUpsertUnitAttendanceMutation,
} from "../redux/slices/attendanceApiSlice";

export const useCaptainAttendance = (
  chosenWeek,
  termNumber,
  selectedSectorKey?: string,
) => {
  const [attendance, setAttendance] = useState([]);
  const user: { captainId: number; type?: string } = useAuthUser();
  const isGeneral = user?.type === "general";

  const committee = selectedSectorKey?.startsWith("__COMMITTEE__|||")
    ? selectedSectorKey.split("|||")[1]
    : "";
  const [baseName, suffixName = ""] =
    selectedSectorKey && selectedSectorKey !== "__ALL__" && !committee
      ? selectedSectorKey.split("|||")
      : ["", ""];

  const queryArgs = isGeneral
    ? committee
      ? {
          committee,
          weekNumber: parseInt(chosenWeek),
          termNumber: termNumber ? parseInt(termNumber) : undefined,
        }
      : selectedSectorKey === "__ALL__"
      ? {
          all: true,
          weekNumber: parseInt(chosenWeek),
          termNumber: termNumber ? parseInt(termNumber) : undefined,
        }
      : {
          baseName,
          suffixName,
          weekNumber: parseInt(chosenWeek),
          termNumber: termNumber ? parseInt(termNumber) : undefined,
        }
    : {
        unitCaptainId: user.captainId,
        weekNumber: parseInt(chosenWeek),
      };

  const {
    data: captains,
    isLoading,
    isFetching,
    isSuccess,
    isError,
    error,
  } = useGetUnitAttendanceQuery(queryArgs, {
    refetchOnMountOrArgChange: true,
    skip: !chosenWeek || (isGeneral && !selectedSectorKey),
  });

  const [upsertUnitAttendance, { isLoading: isLoadingUpsertAttendance }] =
    useUpsertUnitAttendanceMutation();

  useEffect(() => {
    if (isSuccess && !isLoading && !isFetching && captains) {
      const formattedCaptains = captains.map((captain) => ({
        ...captain,
        present: captain?.attendanceStatus === "attended",
        excused: captain?.attendanceStatus === "execused",
        id: captain.captainId,
        name: `${captain.firstName} ${captain.middleName} ${captain.lastName}`,
      }));
      setAttendance(formattedCaptains);
    }
  }, [isSuccess, isLoading, isFetching, chosenWeek, captains]);

  async function upsertAttendance() {
    const attendanceReqBody = attendance.map((captain) => ({
      ...captain,
      attendanceStatus: captain?.attendanceStatus ?? "absent",
      weekNumber: parseInt(chosenWeek),
      termNumber,
    }));

    console.log(attendanceReqBody);
    try {
      const res = await upsertUnitAttendance({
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
