import PageTitle from "../common/PageTitle";
import "./StatsPage.scss";
import AttendanceStatSection from "../organisms/stat.attendance.section";
import MoneyStatSection from "../organisms/stat.money.section";
import LogisticsStatSection from "../organisms/stat.logistics.section";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";

export default function StatsPage() {
  const userInfo: any = useAuthUser();
  const isGeneral = userInfo?.type === "general";

  return (
    <div className="stats-page container">
      <PageTitle title="الاحصائيات" />
      <AttendanceStatSection />
      <MoneyStatSection />
      {/* Group-wide counts (scouts, captains, sectors) are for general captains only */}
      {isGeneral && <LogisticsStatSection />}
    </div>
  );
}
