import { AttendanceTable } from "./AttendanceTable";

type Props = {
  attendance: any;
  setAttendance: any;
  isLoading: boolean;
  isError: boolean;
  attendanceType: "captain" | "scout";
};

function Table({
  attendance,
  setAttendance,
  isLoading,
  isError,
  attendanceType,
}: Props) {
  const handleCheckboxChange = (id, checkboxType) => {
    setAttendance((prevState) =>
      prevState.map((type) => {
        if (id !== type.id) return type;
        const attendanceStatus =
          type?.attendanceStatus === checkboxType ? "absent" : checkboxType;
        // Keep the two checkboxes in sync with the single status
        return {
          ...type,
          attendanceStatus,
          present: attendanceStatus === "attended",
          excused: attendanceStatus === "execused",
        };
      })
    );
  };

  return (
    <div>
      {!isLoading && !isError && (
        <AttendanceTable
          attendanceType={attendanceType}
          attendance={attendance || []}
          handleCheckboxChange={handleCheckboxChange}
        />
      )}
      {isLoading && <p style={{ margin: "1rem 0" }}>جاري التحميل...</p>}
    </div>
  );
}

export default Table;
