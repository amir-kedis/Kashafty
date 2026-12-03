import { AttendanceTable } from "./AttendanceTable";
import Button from "../common/Button";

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
        if (type?.attendanceStatus === "termExecused") return type; // set from the discipline page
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

  // Set every row to one status (mark all present, or clear back to absent)
  const setAll = (status: "attended" | "absent") => {
    setAttendance((prevState) =>
      prevState.map((type) => type?.attendanceStatus === "termExecused" ? type : ({
        ...type,
        attendanceStatus: status,
        present: status === "attended",
        excused: false,
      }))
    );
  };

  const hasRows = !isLoading && !isError && attendance?.length > 0;

  return (
    <div>
      {hasRows && (
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1rem", flexWrap: "wrap" }}>
          <Button
            type="button"
            className="Button--success-light"
            onClick={() => setAll("attended")}
          >
            ✅ الكل حاضر
          </Button>
          <Button
            type="button"
            className="Button--dark"
            onClick={() => setAll("absent")}
          >
            مسح الكل
          </Button>
        </div>
      )}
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
