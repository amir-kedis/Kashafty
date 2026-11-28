import { useState } from "react";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";

import "./ScoutsAttendance.scss";

import Button from "../common/Button";
import PageTitle from "../common/PageTitle";
import CustomSelect from "../common/CustomSelect";
import TermWeeksDropdown from "../molecules/TermWeeksDropdown";
import AttendanceInfo from "../molecules/AttendanceInfo";
import Table from "../molecules/Table";
import Subscription from "../molecules/Subscription";

import { useScoutAttendance } from "../../hooks/useScoutsAttendance";
import { useSubscriptipn } from "../../hooks/useSubscription";
import { useGetSectorsQuery } from "../../redux/slices/sectorApiSlice";

const SECTOR_KEY_SEP = "|||";

type Props = {};

const ScoutsAttendance = (props: Props) => {
  const [chosenWeek, setChosenWeek] = useState("");
  const [termNumber, setTermNumber] = useState("");
  const [chosenSectorKey, setChosenSectorKey] = useState("");
  const userInfo: {
    type?: string;
    rSectorBaseName: string;
    rSectorSuffixName: string;
  } = useAuthUser();

  const isGeneral = userInfo?.type === "general";

  const { data: sectorsData } = useGetSectorsQuery({}, { skip: !isGeneral });
  const sectors: { baseName: string; suffixName: string }[] =
    sectorsData?.body || [];

  const [selectedBaseName, selectedSuffixName] = chosenSectorKey
    ? chosenSectorKey.split(SECTOR_KEY_SEP)
    : ["", ""];

  const baseName = isGeneral ? selectedBaseName : userInfo?.rSectorBaseName;
  const suffixName = isGeneral
    ? selectedSuffixName
    : userInfo?.rSectorSuffixName;

  const overrideSector = isGeneral
    ? { baseName: selectedBaseName, suffixName: selectedSuffixName }
    : undefined;

  const {
    attendance,
    setAttendance,
    upsertAttendance,
    isLoadingUpsertAttendance,
    isLoading,
    isError,
  } = useScoutAttendance(chosenWeek, termNumber, overrideSector);

  const {
    subscription,
    setSubscription,
    isLoadingInsertSubscription,
    insertSubsrition,
  } = useSubscriptipn(chosenWeek, termNumber, overrideSector);

  async function handleAttendanceSubmit(e) {
    e.preventDefault();
    await upsertAttendance();
  }

  async function handleSubscriptionSubmit(e) {
    e.preventDefault();
    await insertSubsrition();
  }

  if (
    !isGeneral &&
    (!baseName || suffixName === null || suffixName === undefined)
  ) {
    return (
      <div className="container">
        <h2>لا يمكنك تسجيل الغياب</h2>
        <p>يرجى تعيين القطاع الخاص بك للقيام بذلك</p>
      </div>
    );
  }

  return (
    <div className="scouts-attendance-page container">
      <PageTitle title="تعديل الغياب والاشتراك" />
      {isGeneral && (
        <div style={{ marginBottom: "1.5rem" }}>
          <CustomSelect
            name="sectors"
            label="اختر القطاع"
            data={sectors.map((sector) => ({
              ...sector,
              sectorAllName: sector.suffixName
                ? `${sector.baseName} ${sector.suffixName}`
                : sector.baseName,
              sectorKey: `${sector.baseName}${SECTOR_KEY_SEP}${sector.suffixName}`,
            }))}
            displayMember="sectorAllName"
            valueMember="sectorKey"
            selectedValue={chosenSectorKey}
            required={true}
            onChange={(e) => setChosenSectorKey(e.target.value)}
          />
        </div>
      )}
      <TermWeeksDropdown
        setWeek={setChosenWeek}
        setTermNumber={setTermNumber}
        style={{ marginBottom: "2rem" }}
      />
      <form onSubmit={handleAttendanceSubmit}>
        <Table
          attendanceType="scout"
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
          تسليم الغياب
        </Button>
        {isLoadingUpsertAttendance && (
          <p
            style={{
              textAlign: "center",
              direction: "rtl",
            }}
          >
            جاري تسجيل الغياب...
          </p>
        )}
      </form>

      <form onSubmit={handleSubscriptionSubmit} style={{ marginTop: "2rem" }}>
        <Subscription
          subscription={subscription}
          setSubscription={setSubscription}
        />
        <Button
          disabled={isLoadingInsertSubscription}
          className="Button--medium Button--success-light"
          type="submit"
        >
          تسجيل الاشتراك
        </Button>
        {isLoadingInsertSubscription && (
          <p
            style={{
              textAlign: "center",
              direction: "rtl",
            }}
          >
            جاري تسجيل الاشتراك...
          </p>
        )}
      </form>
    </div>
  );
};

export default ScoutsAttendance;
