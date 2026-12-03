import React from "react";
import { AttendanceStatus } from "../../types/prismaTypes";

interface AttendanceTableProps {
  attendanceType: "captain" | "scout";
  attendance: any[];
  handleCheckboxChange: (id: number, checkboxType: string) => void;
}

export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  attendanceType,
  attendance,
  handleCheckboxChange,
}) => {

  return (
    <table className="simple-table-for-checkboxes">
      <thead>
        <tr>
          <th className="num-col">#</th>
          <th>الاسم</th>
          <th className="check-col">حاضر</th>
          <th className="check-col">معتذر</th>
        </tr>
      </thead>
      <tbody>
        {attendance.map((type, index) => (
          <tr
            key={attendanceType === "captain" ? type?.captainId : type.scoutId}
          >
            <td className="num-col">{index + 1}</td>
            <td>
              {attendanceType === "captain" ? `${type.firstName} ${type.middleName} ${type.lastName}` : type.name}
              {type?.attendanceStatus === "termExecused" && (
                <span style={{ color: "#60a5fa", marginInlineStart: "0.5rem" }}>(اعتذار فترة)</span>
              )}
            </td>
            <td className="check-col">
              <input
                type="checkbox"
                disabled={type?.attendanceStatus === "termExecused"}
                checked={type?.attendanceStatus === "attended"}
                onChange={() =>
                  handleCheckboxChange(
                    attendanceType === "captain"
                      ? type?.captainId
                      : type.scoutId,
                    "attended"
                  )
                }
              />
            </td>
            <td className="check-col">
              <input
                type="checkbox"
                disabled={type?.attendanceStatus === "termExecused"}
                checked={type?.attendanceStatus === AttendanceStatus.execused}
                onChange={() =>
                  handleCheckboxChange(
                    attendanceType === "captain"
                      ? type?.captainId
                      : type.scoutId,
                    AttendanceStatus.execused
                  )
                }
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
