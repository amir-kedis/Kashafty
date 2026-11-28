import { useGetCaptainsStatsQuery } from "../redux/slices/captainsApiSlice";
import PageTitle from "../components/common/PageTitle";
import AbsenceRateTable from "../components/molecules/AbsenceRateTable";
import "./SectorPage.scss";

const CaptainsStatsPage = () => {
  const { data, isLoading, error } = useGetCaptainsStatsQuery({});
  const captains = data?.body || [];

  return (
    <div className="sector-page container">
      <PageTitle title="إحصائيات القادة" />
      <p style={{ marginBottom: "1rem", color: "var(--grey-300)" }}>
        اضغط على اسم أي قائد لعرض التقرير التفصيلي لحضوره وغيابه.
      </p>

      {error ? (
        <div className="error">حدث خطأ أثناء تحميل إحصائيات القادة</div>
      ) : (
        <AbsenceRateTable
          data={captains}
          isLoading={isLoading}
          type="captains"
        />
      )}
    </div>
  );
};

export default CaptainsStatsPage;

