import { useParams, useNavigate } from "react-router-dom";
import { Line } from "react-chartjs-2";
import { format } from "date-fns";
import { ar } from "date-fns/locale";

import { useGetCaptainByIdQuery } from "../redux/slices/captainsApiSlice";
import { useGetCaptainAttendanceHistoryQuery } from "../redux/slices/attendanceApiSlice";
import PageTitle from "../components/common/PageTitle";
import Button from "../components/common/Button";
import PhotoUpload from "../components/common/PhotoUpload";
import useCurrentCaptain from "../hooks/useCurrentCaptain";

import "./ScoutPage.scss";

const CaptainPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const captainId = id ? parseInt(id) : 0;
  const me = useCurrentCaptain();

  const {
    data: captainData,
    isLoading: isLoadingCaptain,
    error: captainError,
  } = useGetCaptainByIdQuery(captainId);

  const { data: historyData, isLoading: isLoadingHistory } =
    useGetCaptainAttendanceHistoryQuery(captainId);

  const captain = captainData?.body;
  const attendanceHistory: any[] = historyData?.body || [];

  const maxTerm = attendanceHistory.length
    ? Math.max(...attendanceHistory.map((h) => h.termNumber))
    : 0;

  const currentTermAttendance = attendanceHistory.filter(
    (h) => h.termNumber === maxTerm,
  );

  const attendedCount = currentTermAttendance.filter(
    (a) => a.attendanceStatus === "attended",
  ).length;
  const absentCount = currentTermAttendance.filter(
    (a) => a.attendanceStatus === "absent",
  ).length;
  const excusedCount = currentTermAttendance.filter(
    (a) => a.attendanceStatus === "execused",
  ).length;
  const totalRecorded = currentTermAttendance.length;
  const overallRate =
    totalRecorded > 0 ? (attendedCount / totalRecorded) * 100 : 0;

  const chartData = {
    labels: currentTermAttendance.map((item) => `الأسبوع ${item.weekNumber}`),
    datasets: [
      {
        label: "حضور القائد",
        data: currentTermAttendance.map((item) =>
          item.attendanceStatus === "attended" ? 100 : 0,
        ),
        backgroundColor: "rgba(75, 192, 192, 0.2)",
        borderColor: "rgba(75, 192, 192, 1)",
        borderWidth: 2,
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          callback: function (value: any) {
            return value === 0 ? "غائب" : value === 100 ? "حاضر" : "";
          },
        },
      },
    },
    plugins: {
      legend: {
        position: "bottom" as const,
      },
      tooltip: {
        callbacks: {
          label: function (context: any) {
            return context.raw === 0 ? "غائب" : "حاضر";
          },
        },
      },
    },
  };

  const getAttendanceStatusClass = (rate: number) => {
    if (totalRecorded === 0) return "neutral";
    if (rate >= 75) return "excellent";
    if (rate >= 50) return "good";
    if (rate >= 25) return "warning";
    return "danger";
  };

  const getStatusText = (rate: number) => {
    if (totalRecorded === 0) return "لم يُسجّل بعد";
    if (rate >= 75) return "منتظم";
    if (rate >= 50) return "جيد";
    if (rate >= 25) return "يحتاج متابعة";
    return "يحتاج افتقاد";
  };

  const getRoleText = (c: { type: string; committee?: string | null }) => {
    if (c.committee) {
      return c.committee;
    }
    switch (c.type) {
      case "general":
        return "قائد عام";
      case "unit":
        return "قائد وحدة";
      case "regular":
        return "قائد قطاع";
      default:
        return c.type;
    }
  };

  const getRecordStatusLabel = (status: string) => {
    switch (status) {
      case "attended":
        return "حاضر";
      case "absent":
        return "غائب";
      case "execused":
        return "معتذر";
      default:
        return status;
    }
  };

  if (isLoadingCaptain) {
    return <div className="container loading">جاري تحميل بيانات القائد...</div>;
  }

  if (captainError || !captain) {
    return (
      <div className="container error">
        <h3>حدث خطأ أثناء تحميل بيانات القائد</h3>
        <Button
          className="Button--medium Button--primary"
          onClick={() => navigate(-1)}
        >
          العودة
        </Button>
      </div>
    );
  }

  const fullName = `${captain.firstName} ${captain.middleName || ""} ${
    captain.lastName || ""
  }`.trim();

  return (
    <div className="scout-page container">
      <div className="page-header">
        <PageTitle title={`تقرير القائد: ${fullName}`} />
        <Button
          className="Button--medium Button--primary"
          onClick={() => navigate(-1)}
        >
          العودة
        </Button>
      </div>

      <PhotoUpload
        kind="captain"
        id={captain.captainId}
        version={captain.photoUpdatedAt}
        name={fullName}
        canEdit={Number(me?.captainId) === captain.captainId || me?.type === "general"}
      />

      <div className="scout-details-grid">
        <div className="info-card personal-info">
          <h3>المعلومات الأساسية</h3>
          <div className="info-rows">
            <div className="info-row">
              <span className="label">الاسم:</span>
              <span className="value">{fullName}</span>
            </div>
            <div className="info-row">
              <span className="label">الدور:</span>
              <span className="value">{getRoleText(captain)}</span>
            </div>
            <div className="info-row">
              <span className="label">القطاع:</span>
              <span className="value">
                {captain.rSectorBaseName
                  ? `${captain.rSectorBaseName} ${
                      captain.rSectorSuffixName || ""
                    }`.trim()
                  : "القيادة / عام"}
              </span>
            </div>
            {captain.SectorHistory && captain.SectorHistory.length > 0 && (
              <div className="info-row">
                <span className="label">خدم قبل كده في:</span>
                <span className="value">
                  {captain.SectorHistory.map(
                    (h: {
                      id: number;
                      sectorBaseName: string;
                      sectorSuffixName: string;
                      termName?: string | null;
                      role?: string | null;
                    }) => (
                      <div key={h.id}>
                        {`${h.sectorBaseName} ${h.sectorSuffixName || ""}`.trim()}
                        {h.role ? ` - ${h.role}` : ""}
                        {h.termName ? ` (${h.termName})` : ""}
                      </div>
                    ),
                  )}
                </span>
              </div>
            )}
            <div className="info-row">
              <span className="label">رقم الهاتف:</span>
              <span className="value">{captain.phoneNumber || "غير متوفر"}</span>
            </div>
            {captain.email && (
              <div className="info-row">
                <span className="label">البريد الإلكتروني:</span>
                <span className="value">{captain.email}</span>
              </div>
            )}
          </div>
        </div>

        <div className="info-card attendance-summary">
          <h3>ملخص الحضور (الفترة الحالية)</h3>
          <div className="attendance-stats">
            <div
              className={`stat-circle ${getAttendanceStatusClass(overallRate)}`}
            >
              <div className="percentage">
                {totalRecorded > 0 ? `${overallRate.toFixed(1)}%` : "—"}
              </div>
              <div className="label">{getStatusText(overallRate)}</div>
            </div>
            <div className="stat-details">
              <div className="stat-item">
                <span className="label">حضور:</span>
                <span className="value">{attendedCount}</span>
              </div>
              <div className="stat-item">
                <span className="label">غياب:</span>
                <span className="value">{absentCount}</span>
              </div>
              <div className="stat-item">
                <span className="label">معتذر:</span>
                <span className="value">{excusedCount}</span>
              </div>
              <div className="stat-item">
                <span className="label">إجمالي الأسابيع المسجلة:</span>
                <span className="value">{totalRecorded}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="attendance-chart-section">
        <h3>سجل الحضور الأسبوعي</h3>
        {isLoadingHistory ? (
          <div className="loading">جاري تحميل سجل الحضور...</div>
        ) : currentTermAttendance.length > 0 ? (
          <div className="chart-container" style={{ height: "300px" }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        ) : (
          <div className="no-data">لا توجد بيانات حضور مسجلة لهذا القائد بعد</div>
        )}
      </div>

      {attendanceHistory.length > 0 && (
        <div className="attendance-history-section">
          <h3>تفاصيل الحضور بالأسابيع</h3>
          <table className="history-table">
            <thead>
              <tr>
                <th>الفترة</th>
                <th>الأسبوع</th>
                <th>التاريخ</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {attendanceHistory.map((item, idx) => (
                <tr key={idx}>
                  <td>{item.Week?.Term?.termName || `فترة ${item.termNumber}`}</td>
                  <td>الأسبوع {item.weekNumber}</td>
                  <td>
                    {item.Week?.startDate
                      ? format(new Date(item.Week.startDate), "dd MMMM yyyy", {
                          locale: ar,
                        })
                      : "—"}
                  </td>
                  <td>{getRecordStatusLabel(item.attendanceStatus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CaptainPage;

