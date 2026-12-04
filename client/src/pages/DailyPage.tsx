import { useEffect, useMemo, useState } from "react";
import { withGenderHeadings } from "../hooks/genderGroups";
import useCurrentCaptain from "../hooks/useCurrentCaptain";
import { toast } from "react-toastify";
import PageTitle from "../components/common/PageTitle";
import Button from "../components/common/Button";
import TermWeeksDropdown from "../components/molecules/TermWeeksDropdown";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import { DailyRow, useGetDailyQuery, useSaveDailyMutation, useSetPatrolMutation } from "../redux/slices/dailyApiSlice";

// Attendance + one daily score + fines per scout, for sectors in daily-score
// mode (الجوالة، اعداد قادة). Mirrors the sector's old Google Sheets page.
const SEP = "|||";
const DEFAULT_REASONS = ["تأخير", "زي", "كشكول", "هزار / كلام"];
type Status = "attended" | "execused" | "absent";
const STATUS_LABEL: Record<Status, string> = { attended: "حاضر", execused: "معتذر", absent: "غائب" };
const STATUS_COLOR: Record<Status, string> = { attended: "#16a34a", execused: "#d97706", absent: "#dc2626" };

type Row = DailyRow & { scoreTouched?: boolean };

const card: React.CSSProperties = { border: "1px solid #374151", borderRadius: "10px", padding: "0.75rem 1rem" };

export default function DailyPage() {
  const userInfo: any = useCurrentCaptain();
  const type = userInfo?.type;

  // Sectors in daily-score mode this captain can manage
  const { data: sectorsData } = useGetSectorsQuery({});
  const sectors = useMemo(() => {
    const all: any[] = (sectorsData?.body || []).filter((s: any) => s.dailyScoreMode);
    if (type === "general") return all;
    if (type === "unit") return all.filter((s) => s.unitCaptainId === userInfo?.captainId);
    return all.filter(
      (s) => s.baseName === userInfo?.rSectorBaseName && s.suffixName === (userInfo?.rSectorSuffixName ?? ""),
    );
  }, [sectorsData, type, userInfo?.captainId, userInfo?.rSectorBaseName, userInfo?.rSectorSuffixName]);

  const [sectorKey, setSectorKey] = useState("");
  useEffect(() => {
    if (!sectorKey && sectors.length) setSectorKey(`${sectors[0].baseName}${SEP}${sectors[0].suffixName}`);
  }, [sectors, sectorKey]);
  const [baseName, suffixName = ""] = sectorKey ? sectorKey.split(SEP) : ["", ""];

  const [week, setWeek] = useState("");
  const [termNumber, setTermNumber] = useState("");
  const { data, isFetching, isError, error } = useGetDailyQuery(
    { baseName, suffixName, weekNumber: parseInt(week), ...(termNumber ? { termNumber: parseInt(termNumber) } : {}) },
    { skip: !baseName || !week, refetchOnMountOrArgChange: true },
  );
  const info = data?.body;
  const dailyMax: number = info?.dailyMax ?? 50;
  const excusedDefault: number = info?.excusedDefault ?? 25;

  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (info?.rows) setRows(info.rows.map((r: DailyRow) => ({ ...r })));
  }, [info]);

  const reasons = useMemo(
    () => [...new Set([...DEFAULT_REASONS, ...((info?.fineReasons as string[]) || [])])],
    [info?.fineReasons],
  );
  const patrols: string[] = useMemo(
    () => [...new Set(rows.map((r) => r.patrol).filter(Boolean) as string[])].sort(),
    [rows],
  );
  const [patrolFilter, setPatrolFilter] = useState("");
  const visible = rows.filter((r) => !patrolFilter || r.patrol === patrolFilter);
  // "All patrols": one block per patrol (boys then girls inside each), then scouts with no patrol
  const patrolGroups: [string, Row[]][] = patrolFilter
    ? [[patrolFilter, visible]]
    : [...patrols, ""]
        .map((p) => [p, visible.filter((r) => (r.patrol || "") === p)] as [string, Row[]])
        .filter(([, list]) => list.length);

  const defaultScore = (s: Status) => (s === "attended" ? dailyMax : s === "execused" ? excusedDefault : 0);
  const maxFor = (s: Row["status"]) => (s === "attended" ? dailyMax : s === "absent" || !s ? 0 : excusedDefault);

  const update = (id: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.scoutId === id ? { ...r, ...patch } : r)));
  const setStatus = (r: Row, s: Status) =>
    update(r.scoutId, { status: s, score: r.scoreTouched && r.status === s ? r.score : defaultScore(s), scoreTouched: false });
  const toggleFine = (r: Row, reason: string) =>
    update(r.scoutId, { fines: r.fines.includes(reason) ? r.fines.filter((f) => f !== reason) : [...r.fines, reason] });

  const markAllPresent = () =>
    setRows((prev) =>
      prev.map((r) =>
        visible.some((v) => v.scoutId === r.scoutId) && !r.status ? { ...r, status: "attended", score: dailyMax } : r,
      ),
    );

  const counts = {
    attended: rows.filter((r) => r.status === "attended").length,
    execused: rows.filter((r) => r.status === "execused" || r.status === "termExecused").length,
    absent: rows.filter((r) => r.status === "absent").length,
    none: rows.filter((r) => !r.status).length,
    fines: rows.reduce((n, r) => n + r.fines.length, 0),
  };

  const [setPatrol] = useSetPatrolMutation();
  const changePatrol = async (r: Row, patrol: string) => {
    const value = patrol === "__new__" ? window.prompt("اسم الرهط الجديد (مثلًا: رهط 4)")?.trim() || null : patrol || null;
    if (patrol === "__new__" && !value) return;
    try {
      await setPatrol({ scoutId: r.scoutId, patrol: value }).unwrap();
      update(r.scoutId, { patrol: value });
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ");
    }
  };

  const [saveDaily, { isLoading: isSaving }] = useSaveDailyMutation();
  const save = async () => {
    const records = rows
      .filter((r) => r.status)
      .map((r) => ({ scoutId: r.scoutId, status: r.status, score: r.score ?? 0, fines: r.fines }));
    if (!records.length) return toast.error("مفيش حد متسجل حضوره لسه");
    try {
      const res: any = await saveDaily({
        baseName,
        suffixName,
        weekNumber: parseInt(week),
        ...(termNumber ? { termNumber: parseInt(termNumber) } : {}),
        records,
      }).unwrap();
      toast.success(`تم حفظ ${res.saved} كشاف`);
      if (counts.none) toast.info(`${counts.none} كشاف لسه مالهمش حالة ومش هيتحفظوا`);
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء الحفظ");
    }
  };

  if (sectorsData && !sectors.length) {
    return (
      <div className="container" style={{ direction: "rtl" }}>
        <PageTitle title="الحضور والتقييم اليومي" />
        <p>الصفحة دي لقطاعات الجوالة واعداد قادة بس.</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ direction: "rtl", paddingBottom: "5rem" }}>
      <PageTitle title="الحضور والتقييم اليومي" />

      {sectors.length > 1 && (
        <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "1rem" }}>
          القطاع
          <select value={sectorKey} onChange={(e) => { setSectorKey(e.target.value); setPatrolFilter(""); }} style={{ padding: "0.5rem", borderRadius: "8px" }}>
            {sectors.map((s: any) => (
              <option key={`${s.baseName}${SEP}${s.suffixName}`} value={`${s.baseName}${SEP}${s.suffixName}`}>
                {`${s.baseName} ${s.suffixName}`.trim()}
              </option>
            ))}
          </select>
        </label>
      )}

      <TermWeeksDropdown setWeek={setWeek} setTermNumber={setTermNumber} style={{ marginBottom: "1rem" }} />

      {isError && <p>{(error as any)?.data?.arabicMessage || "حدث خطأ أثناء التحميل"}</p>}
      {isFetching && <p>جاري التحميل...</p>}

      {!isFetching && info && (
        <>
          {/* Summary */}
          <div style={{ ...card, display: "flex", flexWrap: "wrap", gap: "1rem", marginBottom: "1rem", justifyContent: "space-between" }}>
            <span>الكشافة: <b>{rows.length}</b></span>
            <span style={{ color: STATUS_COLOR.attended }}>حاضر: <b>{counts.attended}</b></span>
            <span style={{ color: STATUS_COLOR.execused }}>معتذر: <b>{counts.execused}</b></span>
            <span style={{ color: STATUS_COLOR.absent }}>غائب: <b>{counts.absent}</b></span>
            {counts.none > 0 && <span>لم يُسجل: <b>{counts.none}</b></span>}
            <span>الغرامات: <b>{counts.fines}</b></span>
            <span>الاشتراك (×10): <b>{counts.attended * 10}</b> ج.م</span>
          </div>

          {/* Patrol filter + mark all */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1rem", alignItems: "center" }}>
            {["", ...patrols].map((p) => (
              <Button key={p || "all"} type="button" className={patrolFilter === p ? "Button--primary" : "Button--dark"} onClick={() => setPatrolFilter(p)}>
                {p || "كل الأرهاط"}
              </Button>
            ))}
            <span style={{ flex: 1 }} />
            <Button type="button" className="Button--success-light" onClick={markAllPresent}>
              ✅ الكل حاضر
            </Button>
          </div>

          {/* Scouts */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            {patrolGroups.flatMap(([patrol, list]) => [
              patrolGroups.length > 1 ? (
                <h5 key={`patrol-${patrol}`} style={{ margin: "1.2rem 0 0", paddingBottom: "0.3rem", borderBottom: "2px solid #7c3aed" }}>
                  {patrol || "بدون رهط"} ({list.length})
                </h5>
              ) : null,
              ...withGenderHeadings(list, (r) => {
              const locked = r.status === "termExecused";
              return (
                <div key={r.scoutId} style={{ ...card, borderColor: r.status ? STATUS_COLOR[(r.status === "termExecused" ? "execused" : r.status) as Status] : "#374151" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <strong>{r.name}</strong>
                      <select
                        value={r.patrol || ""}
                        onChange={(e) => changePatrol(r, e.target.value)}
                        style={{ padding: "0.15rem 0.3rem", borderRadius: "6px", fontSize: "0.85rem" }}
                        title="الرهط"
                      >
                        <option value="">بدون رهط</option>
                        {patrols.map((p) => <option key={p} value={p}>{p}</option>)}
                        <option value="__new__">+ رهط جديد</option>
                      </select>
                    </div>
                    {locked ? (
                      <span style={{ color: STATUS_COLOR.execused }}>اعتذار فترة</span>
                    ) : (
                      <div style={{ display: "flex", gap: "0.35rem" }}>
                        {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setStatus(r, s)}
                            style={{
                              padding: "0.35rem 0.8rem", borderRadius: "8px", cursor: "pointer",
                              border: `1px solid ${STATUS_COLOR[s]}`,
                              background: r.status === s ? STATUS_COLOR[s] : "transparent",
                              color: r.status === s ? "#fff" : STATUS_COLOR[s], fontWeight: 600,
                            }}
                          >
                            {STATUS_LABEL[s]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {r.status && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", marginTop: "0.6rem" }}>
                      <label style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        التقييم اليومي:
                        <input
                          type="number"
                          min={0}
                          max={maxFor(r.status)}
                          value={r.score ?? 0}
                          disabled={r.status === "absent"}
                          onChange={(e) =>
                            update(r.scoutId, {
                              score: Math.max(0, Math.min(maxFor(r.status), Number(e.target.value) || 0)),
                              scoreTouched: true,
                            })
                          }
                          style={{ width: "4.5rem", padding: "0.3rem", borderRadius: "6px", textAlign: "center" }}
                        />
                        / {maxFor(r.status)} درجة
                      </label>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", alignItems: "center" }}>
                        <span>الغرامات:</span>
                        {reasons.map((reason) => {
                          const on = r.fines.includes(reason);
                          return (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => toggleFine(r, reason)}
                              style={{
                                padding: "0.2rem 0.6rem", borderRadius: "999px", cursor: "pointer", fontSize: "0.85rem",
                                border: "1px solid #a78bfa", background: on ? "#7c3aed" : "transparent", color: on ? "#fff" : "#c4b5fd",
                              }}
                            >
                              {reason}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt("سبب الغرامة")?.trim();
                            if (reason && !r.fines.includes(reason)) update(r.scoutId, { fines: [...r.fines, reason] });
                          }}
                          style={{ padding: "0.2rem 0.6rem", borderRadius: "999px", cursor: "pointer", fontSize: "0.85rem", border: "1px dashed #a78bfa", background: "transparent", color: "#c4b5fd" }}
                        >
                          + أخرى
                        </button>
                        {r.fines.filter((f) => !reasons.includes(f)).map((f) => (
                          <button key={f} type="button" onClick={() => toggleFine(r, f)} style={{ padding: "0.2rem 0.6rem", borderRadius: "999px", fontSize: "0.85rem", border: "1px solid #a78bfa", background: "#7c3aed", color: "#fff", cursor: "pointer" }}>
                            {f} ✕
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }, (title, key) => <h6 key={`${patrol}-${key}`} style={{ margin: "0.8rem 0 0.2rem", color: "#a78bfa" }}>{title}</h6>),
            ])}
            {!visible.length && <p>مفيش كشافة.</p>}
          </div>

          <div style={{ position: "sticky", bottom: "1rem", marginTop: "1.25rem", display: "flex", justifyContent: "center" }}>
            <Button type="button" className="Button--medium Button--success" disabled={isSaving} onClick={save}>
              {isSaving ? "جاري الحفظ..." : "💾 حفظ واعتماد التسجيل"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
