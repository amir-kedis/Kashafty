import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Avatar from "../components/common/Avatar";
import { withGenderHeadings } from "../hooks/genderGroups";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { toast } from "react-toastify";
import PageTitle from "../components/common/PageTitle";
import Button from "../components/common/Button";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import {
  DisciplineType,
  useAddDisciplineMutation,
  useCancelDisciplineMutation,
  useGetDisciplineLogQuery,
  useGetLettersQuery,
  useGetSectorDisciplineQuery,
} from "../redux/slices/disciplineApiSlice";

import "./DisciplinePage.scss";

const SEP = "|||";

const ACTIONS: { type: DisciplineType; label: string; className: string; confirm: string }[] = [
  {
    type: "termExcuse",
    label: "اعتذار فترة",
    className: "Button--regular",
    confirm: "هيتسجل للكشاف اعتذار من الأسبوع الحالي لحد آخر الفترة.",
  },
  { type: "warning", label: "إنذار", className: "Button--regular", confirm: "هيتسجل إنذار للكشاف." },
  { type: "honorCouncil", label: "مجلس شرف", className: "Button--regular", confirm: "هيتسجل مجلس شرف للكشاف." },
  {
    type: "expel",
    label: "رفد",
    className: "Button--danger",
    confirm: "الكشاف هيترفد ويختفي من كل القوايم (الغياب والتقييم والقطاع). القادة الأكبر بس هيشوفوه في سجل الانضباط.",
  },
];

const TYPE_LABEL: Record<DisciplineType, string> = {
  termExcuse: "اعتذار فترة",
  warning: "إنذار",
  honorCouncil: "مجلس شرف",
  expel: "رفد",
  unexpel: "إلغاء رفد",
};

// Actions that have an official form to print
const HAS_LETTER: DisciplineType[] = ["termExcuse", "warning", "expel"];

const box: React.CSSProperties = {
  border: "1px solid #374151",
  borderRadius: "10px",
  padding: "1rem",
  marginBottom: "1.5rem",
};

export default function DisciplinePage() {
  const userInfo: any = useAuthUser();
  const type = userInfo?.type;
  const isHigher = type === "general" || type === "unit";

  // Sectors this captain can act on
  const { data: sectorsData } = useGetSectorsQuery({}, { skip: type === "regular" });
  const sectors: { baseName: string; suffixName: string }[] = useMemo(() => {
    if (type === "regular") {
      return userInfo?.rSectorBaseName
        ? [{ baseName: userInfo.rSectorBaseName, suffixName: userInfo.rSectorSuffixName ?? "" }]
        : [];
    }
    const all = sectorsData?.body || [];
    return type === "unit" ? all.filter((s: any) => s.unitCaptainId === userInfo?.captainId) : all;
  }, [type, sectorsData, userInfo?.rSectorBaseName, userInfo?.rSectorSuffixName, userInfo?.captainId]);

  const [sectorKey, setSectorKey] = useState("");
  useEffect(() => {
    if (!sectorKey && sectors.length === 1) setSectorKey(`${sectors[0].baseName}${SEP}${sectors[0].suffixName}`);
  }, [sectors, sectorKey]);
  const [baseName, suffixName = ""] = sectorKey ? sectorKey.split(SEP) : ["", ""];

  const { data, isFetching } = useGetSectorDisciplineQuery({ baseName, suffixName }, { skip: !baseName });
  const scouts: any[] = data?.body || [];

  const [search, setSearch] = useState("");
  const visibleScouts = scouts.filter((s) => !search.trim() || s.name.includes(search.trim()));

  // Pending action on a scout (shown inline under the row)
  const [pending, setPending] = useState<{ scoutId: number; type: DisciplineType } | null>(null);
  const [note, setNote] = useState("");
  const [addDiscipline, { isLoading: isSaving }] = useAddDisciplineMutation();
  const navigate = useNavigate();

  const [cancelDiscipline, { isLoading: isCancelling }] = useCancelDisciplineMutation();
  // Cancel any discipline action (excuse, warning, honour council, expel)
  const cancelAction = async (id: number, name: string, type: DisciplineType) => {
    const confirmMsg =
      type === "termExcuse"
        ? `إلغاء اعتذار الفترة بتاع ${name}؟ هيرجع يتسجل غيابه عادي من الأسبوع الحالي.`
        : type === "expel"
        ? `إلغاء رفد ${name}؟ هيرجع للقطاع وكل القوايم تاني.`
        : `إلغاء ${TYPE_LABEL[type]} بتاع ${name}؟ هيتشال من السجل.`;
    if (!window.confirm(confirmMsg)) return;
    try {
      await cancelDiscipline(id).unwrap();
      toast.success(`اتلغى ${TYPE_LABEL[type]} بتاع ${name}`);
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ");
    }
  };

  // Excuse, warning and expulsion letters of the chosen sector
  const { data: lettersData, isFetching: isFetchingLetters } = useGetLettersQuery(
    { baseName, suffixName },
    { skip: !baseName },
  );
  const letters: any[] = lettersData?.body || [];

  const submit = async (scoutId: number, actionType: DisciplineType) => {
    try {
      const res: any = await addDiscipline({ scoutId, type: actionType, note }).unwrap();
      const extra = actionType === "termExcuse" && res.weeksMarked ? ` (${res.weeksMarked} أسبوع)` : "";
      toast.success(`تم تسجيل ${TYPE_LABEL[actionType]}${extra}`);
      setPending(null);
      setNote("");
      if (HAS_LETTER.includes(actionType) && res.body?.id) {
        navigate(`/discipline/letter/${res.body.id}`);
      }
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء الحفظ");
    }
  };

  // Log for higher captains
  const [logType, setLogType] = useState("");
  const { data: logData, isFetching: isFetchingLog } = useGetDisciplineLogQuery(
    { ...(logType ? { type: logType } : {}) },
    { skip: !isHigher },
  );
  const log: any[] = logData?.body || [];

  return (
    <div className="container" style={{ direction: "rtl" }}>
      <PageTitle title="الانضباط" />

      <div style={box}>
        <h4 style={{ marginBottom: "1rem" }}>كشافة القطاع</h4>

        {type !== "regular" && (
          <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "1rem" }}>
            اختر القطاع
            <select value={sectorKey} onChange={(e) => { setSectorKey(e.target.value); setPending(null); }} style={{ padding: "0.5rem", borderRadius: "8px" }}>
              <option value="" disabled>اختر</option>
              {sectors.map((s) => (
                <option key={`${s.baseName}${SEP}${s.suffixName}`} value={`${s.baseName}${SEP}${s.suffixName}`}>
                  {`${s.baseName} ${s.suffixName}`.trim()}
                </option>
              ))}
            </select>
          </label>
        )}
        {type === "regular" && !sectors.length && <p>لازم يكون ليك قطاع عشان تستخدم الصفحة دي.</p>}

        {baseName && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الكشاف..."
            style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid #4b5563", background: "#1f2937", color: "inherit", marginBottom: "1rem" }}
          />
        )}

        {isFetching && <p>جاري التحميل...</p>}

        {!isFetching && baseName && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {withGenderHeadings(visibleScouts, (s: any) => (
              <div key={s.scoutId} style={{ borderBottom: "1px solid #1f2937", paddingBottom: "0.6rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    <Avatar kind="scout" id={s.scoutId} version={s.photoUpdatedAt} name={s.name} />
                    <strong>{s.name}</strong>
                    {s.termExcused && <span style={{ color: "#60a5fa" }}>• اعتذار فترة</span>}
                    {s.termExcuseId && (
                      <Button type="button" className="Button--dark" disabled={isCancelling} onClick={() => cancelAction(s.termExcuseId, s.name, "termExcuse")}>
                        إلغاء الاعتذار
                      </Button>
                    )}
                    {s.warnings > 0 && <span style={{ color: "#f59e0b" }}>• إنذارات: {s.warnings}</span>}
                    {s.honorCouncils > 0 && <span style={{ color: "#f87171" }}>• مجالس شرف: {s.honorCouncils}</span>}
                  </div>
                  <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                    {ACTIONS.map((a) => (
                      <Button
                        key={a.type}
                        type="button"
                        className={a.className}
                        disabled={a.type === "termExcuse" && s.termExcused}
                        onClick={() => { setPending({ scoutId: s.scoutId, type: a.type }); setNote(""); }}
                      >
                        {a.label}
                      </Button>
                    ))}
                  </div>
                </div>

                {pending?.scoutId === s.scoutId && (
                  <div style={{ marginTop: "0.6rem", padding: "0.75rem", borderRadius: "8px", background: pending.type === "expel" ? "#3f1d1d" : "#1f2937" }}>
                    <p style={{ marginBottom: "0.5rem" }}>
                      <strong>{TYPE_LABEL[pending.type]} — {s.name}: </strong>
                      {ACTIONS.find((a) => a.type === pending.type)?.confirm}
                    </p>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="السبب / ملاحظات (اختياري)"
                      rows={2}
                      style={{ width: "100%", padding: "0.5rem", borderRadius: "8px", marginBottom: "0.5rem", direction: "rtl" }}
                    />
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <Button type="button" className={pending.type === "expel" ? "Button--danger" : "Button--success"} disabled={isSaving} onClick={() => submit(s.scoutId, pending.type)}>
                        {isSaving ? "جاري الحفظ..." : "تأكيد"}
                      </Button>
                      <Button type="button" className="Button--dark" onClick={() => setPending(null)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {!visibleScouts.length && <p>مفيش كشافة.</p>}
          </div>
        )}
      </div>

      {baseName && (
        <div style={box}>
          <h4 style={{ marginBottom: "1rem" }}>جوابات الاعتذار والإنذار والرفد — {`${baseName} ${suffixName}`.trim()}</h4>
          {isFetchingLetters && <p>جاري التحميل...</p>}
          {!isFetchingLetters && !letters.length && <p>مفيش جوابات للقطاع ده.</p>}
          {!isFetchingLetters && letters.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="simple-table-for-checkboxes disc-table">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>الكشاف</th>
                    <th>الجواب</th>
                    <th>السبب</th>
                    <th>بواسطة</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {letters.map((r) => (
                    <tr key={r.id}>
                      <td data-label="التاريخ">{new Date(r.createdAt).toLocaleDateString("ar-EG")}</td>
                      <td data-label="الكشاف">{r.scoutName}</td>
                      <td data-label="الجواب" style={{ color: r.type === "expel" ? "#f87171" : r.type === "warning" ? "#f59e0b" : "#60a5fa" }}>{TYPE_LABEL[r.type as DisciplineType]}</td>
                      <td data-label="السبب">{r.note || "—"}</td>
                      <td data-label="بواسطة">{r.captain || "—"}</td>
                      <td className="disc-actions" style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                        <Link to={`/discipline/letter/${r.id}`} className="letter-link">عرض / طباعة</Link>
                        <Button type="button" className="Button--danger" disabled={isCancelling} onClick={() => cancelAction(r.id, r.scoutName, r.type)}>
                          إلغاء
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {isHigher && (
        <div style={box}>
          <h4 style={{ marginBottom: "1rem" }}>سجل الانضباط (كل الفترات)</h4>
          <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "1rem", maxWidth: "260px" }}>
            نوع الإجراء
            <select value={logType} onChange={(e) => setLogType(e.target.value)} style={{ padding: "0.5rem", borderRadius: "8px" }}>
              <option value="">الكل</option>
              {(Object.keys(TYPE_LABEL) as DisciplineType[]).map((t) => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>
          </label>

          {isFetchingLog && <p>جاري التحميل...</p>}
          {!isFetchingLog && !log.length && <p>مفيش إجراءات متسجلة.</p>}
          {!isFetchingLog && log.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="simple-table-for-checkboxes disc-table">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>الكشاف</th>
                    <th>القطاع</th>
                    <th>الإجراء</th>
                    <th>السبب</th>
                    <th>بواسطة</th>
                    <th>الفترة</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {log.map((r) => (
                    <tr key={r.id}>
                      <td data-label="التاريخ">{new Date(r.createdAt).toLocaleDateString("ar-EG")}</td>
                      <td data-label="الكشاف">{r.scoutName}</td>
                      <td data-label="القطاع">{r.sector}</td>
                      <td data-label="الإجراء" style={{ color: r.type === "expel" ? "#f87171" : r.type === "warning" ? "#f59e0b" : undefined }}>{TYPE_LABEL[r.type as DisciplineType]}</td>
                      <td data-label="السبب">{r.note || "—"}</td>
                      <td data-label="بواسطة">{r.captain || "—"}</td>
                      <td data-label="الفترة">{r.termName || r.termNumber || "—"}</td>
                      <td className="disc-actions" style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                        {HAS_LETTER.includes(r.type) && (
                          <Link to={`/discipline/letter/${r.id}`} className="letter-link">الجواب</Link>
                        )}
                        <Button type="button" className="Button--danger" disabled={isCancelling} onClick={() => cancelAction(r.id, r.scoutName, r.type)}>
                          إلغاء
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
