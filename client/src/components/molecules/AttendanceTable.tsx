import React from "react";
import Avatar from "../common/Avatar";
import { withGenderHeadings } from "../../hooks/genderGroups";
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
  const idOf = (type: any) => (attendanceType === "captain" ? type?.captainId : type.scoutId);

  const row = (type: any, index: number) => (
    <tr key={idOf(type)}>
      <td className="num-col">{index + 1}</td>
      <td>
        <Avatar
          kind={attendanceType === "captain" ? "captain" : "scout"}
          id={idOf(type)}
          version={type?.photoUpdatedAt}
          name={attendanceType === "captain" ? type.firstName : type.name}
          size={28}
        />{" "}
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
          onChange={() => handleCheckboxChange(idOf(type), "attended")}
        />
      </td>
      <td className="check-col">
        <input
          type="checkbox"
          disabled={type?.attendanceStatus === "termExecused"}
          checked={type?.attendanceStatus === AttendanceStatus.execused}
          onChange={() => handleCheckboxChange(idOf(type), AttendanceStatus.execused)}
        />
      </td>
    </tr>
  );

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
        {attendanceType === "scout"
          ? // Mixed sectors: boys first, then girls, with a heading row per group
            withGenderHeadings(attendance, row, (title, key) => (
              <tr key={key}>
                <td colSpan={4} style={{ color: "#a78bfa", fontWeight: 700, paddingTop: "0.8rem" }}>
                  {title}
                </td>
              </tr>
            ))
          : attendance.map(row)}
      </tbody>
    </table>
  );
};
