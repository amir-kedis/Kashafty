import { useEffect, useState } from "react";
import { useGetAllWeeksQuery } from "../../redux/slices/termApiSlice";

import CustomSelect from "../common/CustomSelect";

type Props = {
  setTermNumber: any;
  setWeek: any;
  style: any;
};

const TermWeeksDropdown = ({ setWeek, setTermNumber, style }: Props) => {
  const {
    data: weeks,
    isLoading,
    isFetching,
    isSuccess,
    isError,
  } = useGetAllWeeksQuery({});

  const [chosenWeek, setChosenWeek] = useState("");

  const allWeeks: any[] =
    isSuccess && !isLoading && !isFetching && !isError ? weeks?.body || [] : [];

  // Current week = the last week that has already started (weeks start on the meeting day)
  const now = new Date();
  const started = allWeeks.filter((w) => new Date(w.startDate) <= now);
  const currentWeek = started.length
    ? started.reduce((a, b) => (a.weekNumber > b.weekNumber ? a : b))
    : allWeeks[0];

  const formattedWeeks = allWeeks.map((week: any) => ({
    ...week,
    display: `الأسبوع ${week.weekNumber} — ${new Date(week.startDate).toLocaleDateString("ar-EG", {
      weekday: "long",
      day: "numeric",
      month: "long",
    })}${week.weekNumber === currentWeek?.weekNumber ? " (الحالي)" : ""}${week.cancelled ? " (ملغي)" : ""}`,
  }));

  const choose = (weekNumber: string) => {
    setChosenWeek(weekNumber);
    setTermNumber(allWeeks.find((w) => w?.weekNumber === parseInt(weekNumber))?.termNumber);
    setWeek(weekNumber);
  };

  // Open on the current week so captains don't have to pick it every time
  useEffect(() => {
    if (!chosenWeek && currentWeek) choose(String(currentWeek.weekNumber));
  }, [currentWeek?.weekNumber, currentWeek?.termNumber]);

  return (
    <div style={style}>
      <CustomSelect
        label="تغيير الأسبوع"
        data={formattedWeeks ? formattedWeeks : []}
        displayMember="display"
        valueMember="weekNumber"
        selectedValue={chosenWeek}
        onChange={(e) => choose(e.target.value)}
        required={true}
      />
      {isLoading && <p style={{ margin: "1rem 0" }}>جاري التحميل...</p>}
    </div>
  );
};

export default TermWeeksDropdown;
