import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import PageTitle from "../components/common/PageTitle";
import Button from "../components/common/Button";
import { useGetBirthdaysQuery } from "../redux/slices/scoutApiSlice";

const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

type Half = "first" | "second";
type BirthdayScout = {
  scoutId: number;
  name: string;
  birthDate: string;
  sectorBaseName: string;
  sectorSuffixName: string;
};

const sectorName = (base: string, suffix: string) => `${base} ${suffix || ""}`.trim();

export default function BirthdaysPage() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [half, setHalf] = useState<Half>(today.getDate() <= 15 ? "first" : "second");

  const from = half === "first" ? 1 : 16;
  const to = half === "first" ? 15 : 31;
  const { data, isFetching, isError } = useGetBirthdaysQuery({ month, from, to });

  const scouts: BirthdayScout[] = data?.body || [];
  const missing: { sectorBaseName: string; sectorSuffixName: string; missing: number; total: number }[] =
    data?.missingBirthDates || [];

  // Birth dates are stored as dates (UTC midnight), so read them in UTC
  const rows = useMemo(
    () =>
      scouts.map((s) => {
        const d = new Date(s.birthDate);
        const day = d.getUTCDate();
        const age = today.getFullYear() - d.getUTCFullYear();
        return { ...s, day, age, sector: sectorName(s.sectorBaseName, s.sectorSuffixName) };
      }),
    [scouts],
  );

  const rangeLabel = half === "first" ? `من 1 إلى 15 ${MONTHS[month - 1]}` : `من 16 إلى آخر ${MONTHS[month - 1]}`;

  const postText = useMemo(() => {
    if (!rows.length) return "";
    const lines = rows.map((r) => `🎈 ${r.day}/${month} — ${r.name} (${r.sector})`);
    return [
      `🎉🎂 أعياد ميلاد مجموعة جورجيوس الكشفية 🎂🎉`,
      `${rangeLabel}`,
      ``,
      ...lines,
      ``,
      `كل سنة وانتم طيبين 💜`,
    ].join("\n");
  }, [rows, month, rangeLabel]);

  const copyPost = async () => {
    try {
      await navigator.clipboard.writeText(postText);
      toast.success("تم نسخ البوست، الصقه في جروب الفيسبوك");
    } catch {
      toast.error("مقدرناش ننسخ، اعمل تحديد للنص من تحت وانسخه");
    }
  };

  return (
    <div className="container" style={{ direction: "rtl" }}>
      <PageTitle title="أعياد الميلاد" />

      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "end", marginBottom: "1.5rem" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
          الشهر
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} style={{ padding: "0.5rem", borderRadius: "8px" }}>
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
        </label>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <Button type="button" className={`Button--medium ${half === "first" ? "Button--primary" : "Button--dark"}`} onClick={() => setHalf("first")}>
            من 1 لـ 15
          </Button>
          <Button type="button" className={`Button--medium ${half === "second" ? "Button--primary" : "Button--dark"}`} onClick={() => setHalf("second")}>
            من 16 لآخر الشهر
          </Button>
        </div>
      </div>

      <h4 style={{ marginBottom: "1rem" }}>
        {rangeLabel} {!isFetching && !isError && `(${rows.length})`}
      </h4>

      {isFetching && <p>جاري التحميل...</p>}
      {isError && <p>حدث خطأ أثناء تحميل أعياد الميلاد</p>}
      {!isFetching && !isError && rows.length === 0 && <p>مفيش أعياد ميلاد في الفترة دي.</p>}

      {!isFetching && rows.length > 0 && (
        <>
          <table className="simple-table-for-checkboxes" style={{ marginBottom: "1.5rem" }}>
            <thead>
              <tr>
                <th className="num-col">#</th>
                <th>اليوم</th>
                <th>الاسم</th>
                <th>القطاع</th>
                <th>هيتم</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.scoutId}>
                  <td className="num-col">{i + 1}</td>
                  <td>{r.day}/{month}</td>
                  <td>{r.name}</td>
                  <td>{r.sector}</td>
                  <td>{r.age} سنة</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h6 style={{ marginBottom: "0.5rem" }}>نص البوست</h6>
          <textarea
            readOnly
            value={postText}
            rows={Math.min(rows.length + 6, 20)}
            style={{ width: "100%", direction: "rtl", padding: "0.75rem", borderRadius: "8px", marginBottom: "0.75rem" }}
          />
          <Button type="button" className="Button--medium Button--success" onClick={copyPost}>
            📋 نسخ البوست
          </Button>
        </>
      )}

      {missing.length > 0 && (
        <div style={{ marginTop: "2rem", opacity: 0.85 }}>
          <h6 style={{ marginBottom: "0.5rem" }}>⚠️ قطاعات ناقصها تواريخ ميلاد (مش هيظهروا في القايمة)</h6>
          <ul style={{ paddingInlineStart: "1.25rem" }}>
            {missing.map((m) => (
              <li key={`${m.sectorBaseName}|${m.sectorSuffixName}`}>
                {sectorName(m.sectorBaseName, m.sectorSuffixName)}: {m.missing} من {m.total}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
