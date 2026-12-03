import { useState } from "react";
import PageTitle from "../common/PageTitle";
import Button from "../common/Button";
import "./CancelWeek.scss";
import { useCancelWeekMutation, useGetAllWeeksQuery } from "../../redux/slices/termApiSlice";
import { toast } from "react-toastify";

type Week = { weekNumber: number; termNumber: number; startDate: string; cancelled: boolean };

// Leaders can cancel any week of the current term (e.g. exam weeks, planned
// ahead) and restore one cancelled by mistake. Cancelled weeks don't count in
// attendance stats or grades.
export default function CancelWeek() {
  const { data, isFetching } = useGetAllWeeksQuery({});
  const weeks: Week[] = data?.body || [];
  const [cancelWeek, { isLoading }] = useCancelWeekMutation();
  const [confirming, setConfirming] = useState<number | null>(null);

  const now = new Date();
  const started = weeks.filter((w) => new Date(w.startDate) <= now);
  const currentWeek = started.length ? started[started.length - 1].weekNumber : null;

  const update = async (w: Week, cancelled: boolean) => {
    try {
      await cancelWeek({ weekNumber: w.weekNumber, cancelled }).unwrap();
      toast.success(cancelled ? `تم إلغاء الأسبوع ${w.weekNumber}` : `تم إرجاع الأسبوع ${w.weekNumber}`);
      setConfirming(null);
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ");
    }
  };

  return (
    <div className="cancel-week container" style={{ direction: "rtl" }}>
      <PageTitle title="إلغاء الأسابيع" />
      <p style={{ marginBottom: "1rem" }}>
        الأسبوع الملغي (زي أسابيع الامتحانات) مش بيتحسب في الغياب ولا في التقييم. تقدر تلغي أسبوع جاي من دلوقتي، وترجّع أي أسبوع اتلغى بالغلط.
      </p>

      {isFetching && <p>جاري التحميل...</p>}

      {!isFetching && (
        <table className="simple-table-for-checkboxes">
          <thead>
            <tr>
              <th>الأسبوع</th>
              <th>التاريخ</th>
              <th>الحالة</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.weekNumber} style={{ opacity: w.cancelled ? 0.7 : 1 }}>
                <td>
                  {w.weekNumber}
                  {w.weekNumber === currentWeek && <span style={{ color: "#a78bfa", marginInlineStart: "0.4rem" }}>(الحالي)</span>}
                </td>
                <td>{new Date(w.startDate).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}</td>
                <td style={{ color: w.cancelled ? "#f87171" : undefined }}>{w.cancelled ? "ملغي" : "عادي"}</td>
                <td>
                  {w.cancelled ? (
                    <Button type="button" className="Button--dark" disabled={isLoading} onClick={() => update(w, false)}>
                      إرجاع
                    </Button>
                  ) : confirming === w.weekNumber ? (
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <Button type="button" className="Button--danger" disabled={isLoading} onClick={() => update(w, true)}>
                        تأكيد الإلغاء
                      </Button>
                      <Button type="button" className="Button--dark" onClick={() => setConfirming(null)}>
                        لا
                      </Button>
                    </div>
                  ) : (
                    <Button type="button" className="Button--danger" onClick={() => setConfirming(w.weekNumber)}>
                      إلغاء
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
