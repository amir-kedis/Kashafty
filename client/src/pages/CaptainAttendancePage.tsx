import { useState } from "react";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";

import "./CaptainAttendancePage.scss";

import PageTitle from "../components/common/PageTitle";
import CustomSelect from "../components/common/CustomSelect";
import TermWeeksDropdown from "../components/molecules/TermWeeksDropdown";
import Button from "../components/common/Button";

import { useCaptainAttendance } from "../hooks/useCaptainAttendance";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import { useGetCaptainsQuery } from "../redux/slices/captainsApiSlice";
import AttendanceInfo from "../components/molecules/AttendanceInfo";
import Table from "../components/molecules/Table";

const SECTOR_KEY_SEP = "|||";

type Props = {};

const CaptainAttendancePage = (props: Props) => {
  const [chosenWeek, setChosenWeek] = useState("");
  const [termNumber, setTermNumber] = useState("");
  const [selectedSectorKey, setSelectedSectorKey] = useState("__ALL__");

  const userInfo: { type?: string } = useAuthUser();
  const isGeneral = userInfo?.type === "general";

  const { data: sectorsData } = useGetSectorsQuery({}, { skip: !isGeneral });
  const sectors: { baseName: string; suffixName: string }[] =
    sectorsData?.body || [];

  // Committees (لجنة الميديا، المقر...) have no sector, so list them separately
  const { data: captainsData } = useGetCaptainsQuery({}, { skip: !isGeneral });
  const committees: string[] = Array.from(
    new Set(((captainsData?.body as any[]) || []).map((c) => c.committee).filter(Boolean)),
  ).sort() as string[];

  const {
    attendance,
    setAttendance,
    upsertAttendance,
    isLoadingUpsertAttendance,
    isLoading,
    isError,
  } = useCaptainAttendance(chosenWeek, termNumber, selectedSectorKey);

  async function handleSubmit(e) {
    e.preventDefault();
    await upsertAttendance();
  }

  return (
    <div className="captain-attendance-page container">
      <PageTitle title="تسجيل غياب القادة" />
      <form onSubmit={handleSubmit}>
        {isGeneral && (
          <div style={{ marginBottom: "1.5rem" }}>
            <CustomSelect
              name="sectors"
              label="اختر القطاع"
              data={[
                { sectorAllName: "كل القادة", sectorKey: "__ALL__" },
                ...committees.map((c) => ({ sectorAllName: c, sectorKey: `__COMMITTEE__|||${c}` })),
                ...sectors.map((sector) => ({
                  ...sector,
                  sectorAllName: sector.suffixName
                    ? `${sector.baseName} ${sector.suffixName}`
                    : sector.baseName,
                  sectorKey: `${sector.baseName}${SECTOR_KEY_SEP}${sector.suffixName}`,
                })),
              ]}
              displayMember="sectorAllName"
              valueMember="sectorKey"
              selectedValue={selectedSectorKey}
              required={true}
              onChange={(e) => setSelectedSectorKey(e.target.value)}
            />
          </div>
        )}
        <TermWeeksDropdown
          setWeek={setChosenWeek}
          setTermNumber={setTermNumber}
          style={{ marginBottom: "2rem" }}
        />
        <Table
          attendanceType="captain"
          attendance={attendance}
          setAttendance={setAttendance}
          isError={isError}
          isLoading={isLoading}
        />
        <AttendanceInfo attendance={attendance} />

        <Button
          disabled={isLoadingUpsertAttendance}
          className="Button--medium Button--success-light"
          type="submit"
        >
          تسليم
        </Button>
        {isLoadingUpsertAttendance && (
          <p
            style={{
              textAlign: "center",
              direction: "rtl",
            }}
          >
            جاري التحميل...
          </p>
        )}
      </form>
    </div>
  );
};

export default CaptainAttendancePage;
