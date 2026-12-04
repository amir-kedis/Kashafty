import { useEffect, useMemo, useState } from "react";
import Avatar from "../components/common/Avatar";
import { withGenderHeadings } from "../hooks/genderGroups";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { toast } from "react-toastify";
import PageTitle from "../components/common/PageTitle";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import {
  useGetScoresOverviewQuery,
  useSaveWeeklyEvalMutation,
  useCreateMassMutation,
  useDeleteMassMutation,
  useSaveMassAttendanceMutation,
} from "../redux/slices/scoreApiSlice";
import "./ScoresPage.scss";

type TabType = "weekly" | "masses" | "summary";

interface LocalEvalState {
  [scoutId: number]: {
    clothes: number;
    notebook: number;
    participation: number;
  };
}

export default function ScoresPage() {
  const user = useAuthUser() as any;
  const isRegular = user?.type === "regular";

  const { data: sectorsData } = useGetSectorsQuery(undefined, {
    skip: isRegular,
  });
  const allSectors: { baseName: string; suffixName: string }[] =
    sectorsData?.body || [];

  const [selectedSectorKey, setSelectedSectorKey] = useState<string>(() => {
    if (user?.rSectorBaseName) {
      return `${user.rSectorBaseName}|||${user.rSectorSuffixName ?? ""}`;
    }
    return "";
  });

  useEffect(() => {
    if (!selectedSectorKey && allSectors.length > 0) {
      setSelectedSectorKey(
        `${allSectors[0].baseName}|||${allSectors[0].suffixName ?? ""}`,
      );
    }
  }, [allSectors, selectedSectorKey]);

  const activeSector = useMemo(() => {
    if (isRegular) {
      return {
        baseName: user?.rSectorBaseName || "",
        suffixName: user?.rSectorSuffixName ?? "",
      };
    }
    const [baseName = "", suffixName = ""] = selectedSectorKey.split("|||");
    return { baseName, suffixName };
  }, [isRegular, user, selectedSectorKey]);

  const [tab, setTab] = useState<TabType>("weekly");
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [search, setSearch] = useState("");

  const { data, isLoading, isFetching } = useGetScoresOverviewQuery(
    {
      baseName: activeSector.baseName,
      suffixName: activeSector.suffixName,
      weekNumber: selectedWeek,
    },
    { skip: !activeSector.baseName },
  );

  // Sync local weekly eval checkboxes when data loads or week changes
  const [localEvals, setLocalEvals] = useState<LocalEvalState>({});
  useEffect(() => {
    if (data?.scouts) {
      const next: LocalEvalState = {};
      for (const s of data.scouts) {
        next[s.scoutId] = {
          clothes: s.clothes,
          notebook: s.notebook,
          participation: s.participation,
        };
      }
      setLocalEvals(next);
    }
  }, [data?.scouts, selectedWeek, activeSector.baseName, activeSector.suffixName]);

  const [saveWeeklyEval, { isLoading: isSavingWeekly }] =
    useSaveWeeklyEvalMutation();
  const [createMass, { isLoading: isCreatingMass }] = useCreateMassMutation();
  const [deleteMass] = useDeleteMassMutation();
  const [saveMassAttendance, { isLoading: isSavingMass }] =
    useSaveMassAttendanceMutation();

  // Activities / Masses tab state
  const [newMassTitle, setNewMassTitle] = useState("");
  const [newMassDate, setNewMassDate] = useState("");
  const [newMassPoints, setNewMassPoints] = useState<number>(20);
  const [selectedMassId, setSelectedMassId] = useState<number | null>(null);
  const [massScores, setMassScores] = useState<Record<number, number>>({});

  const buildMassScoresMap = (mass?: { points: number; attendedScoutIds: number[]; scoutScores?: Record<number, number> }) => {
    if (!mass) return {};
    if (mass.scoutScores) return { ...mass.scoutScores };
    const map: Record<number, number> = {};
    for (const id of mass.attendedScoutIds) {
      map[id] = mass.points ?? 20;
    }
    return map;
  };

  useEffect(() => {
    if (data?.masses && data.masses.length > 0) {
      const stillExists = data.masses.find((m) => m.massId === selectedMassId);
      const target = stillExists || data.masses[data.masses.length - 1];
      setSelectedMassId(target.massId);
      setMassScores(buildMassScoresMap(target));
    } else {
      setSelectedMassId(null);
      setMassScores({});
    }
  }, [data?.masses]);

  const handleSelectMass = (massId: number) => {
    setSelectedMassId(massId);
    const found = data?.masses.find((m) => m.massId === massId);
    setMassScores(buildMassScoresMap(found));
  };

  const setEvalField = (
    scoutId: number,
    field: "clothes" | "notebook" | "participation",
    value: number,
  ) => {
    setLocalEvals((prev) => ({
      ...prev,
      [scoutId]: {
        ...(prev[scoutId] || { clothes: 0, notebook: 0, participation: 0 }),
        [field]: Math.max(0, Math.min(100, value)),
      },
    }));
  };

  const handleSaveWeekly = async () => {
    if (!data?.scouts.length) return;
    try {
      await saveWeeklyEval({
        weekNumber: selectedWeek,
        records: data.scouts.map((s) => ({
          scoutId: s.scoutId,
          clothes: localEvals[s.scoutId]?.clothes ?? 0,
          notebook: localEvals[s.scoutId]?.notebook ?? 0,
          participation: localEvals[s.scoutId]?.participation ?? 0,
        })),
      }).unwrap();
      toast.success("تم حفظ تقييم الأسبوع بنجاح");
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء الحفظ");
    }
  };

  const handleCreateMass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMassTitle.trim()) {
      toast.error("اكتب اسم النشاط");
      return;
    }
    try {
      const res = await createMass({
        baseName: activeSector.baseName,
        suffixName: activeSector.suffixName,
        title: newMassTitle.trim(),
        date: newMassDate || undefined,
        points: Math.max(0, Number(newMassPoints) || 0),
      }).unwrap();
      setNewMassTitle("");
      setNewMassDate("");
      setNewMassPoints(20);
      if (res?.mass?.massId) {
        setSelectedMassId(res.mass.massId);
        setMassScores({});
      }
      toast.success("تم إضافة النشاط");
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء إضافة النشاط");
    }
  };

  const handleDeleteMass = async (massId: number) => {
    if (!window.confirm("حذف هذا النشاط وكل حضوره؟")) return;
    try {
      await deleteMass(massId).unwrap();
      toast.success("تم حذف النشاط");
    } catch {
      toast.error("فشل حذف النشاط");
    }
  };

  const toggleMassFullScore = (scoutId: number, fullPoints: number) => {
    setMassScores((prev) => {
      const current = prev[scoutId] || 0;
      return {
        ...prev,
        [scoutId]: current === fullPoints ? 0 : fullPoints,
      };
    });
  };

  const setMassScoutScore = (scoutId: number, val: number, maxPoints: number) => {
    const clamped = Math.max(0, Math.min(maxPoints, val));
    setMassScores((prev) => ({
      ...prev,
      [scoutId]: clamped,
    }));
  };

  const handleSaveMassAttendance = async () => {
    if (!selectedMassId) return;
    try {
      const records = Object.entries(massScores)
        .map(([scoutId, score]) => ({ scoutId: Number(scoutId), score }))
        .filter((r) => r.score > 0);
      await saveMassAttendance({
        massId: selectedMassId,
        records,
      }).unwrap();
      toast.success("تم حفظ درجات النشاط بنجاح");
    } catch {
      toast.error("حدث خطأ أثناء حفظ درجات النشاط");
    }
  };

  const statusBadge = (status: string | null, pts: number) => {
    if (status === "attended") {
      return (
        <span className="scores-page__badge scores-page__badge--attended">
          حاضر (+{pts})
        </span>
      );
    }
    if (status === "execused" || status === "termExecused") {
      return (
        <span className="scores-page__badge scores-page__badge--excused">
          اعتذار (+{pts})
        </span>
      );
    }
    if (status === "absent") {
      return (
        <span className="scores-page__badge scores-page__badge--absent">
          غياب (0)
        </span>
      );
    }
    return (
      <span className="scores-page__badge scores-page__badge--none">
        لم يُسجل الغياب بعد (0)
      </span>
    );
  };

  const filteredScouts = useMemo(() => {
    const list = data?.scouts || [];
    if (!search.trim()) return list;
    return list.filter((s) => s.name.includes(search.trim()));
  }, [data?.scouts, search]);

  // Rank by points over the whole sector (ties share a rank), so searching
  // shows each scout's real position, not their position in the results.
  const rankById = useMemo(() => {
    const ranks = new Map<number, number>();
    const all = [...(data?.scouts || [])].sort((a, b) => b.totalScore - a.totalScore);
    all.forEach((s, i) => {
      const prev = all[i - 1];
      ranks.set(s.scoutId, prev && prev.totalScore === s.totalScore ? ranks.get(prev.scoutId)! : i + 1);
    });
    return ranks;
  }, [data?.scouts]);

  // Activities tab: in mixed sectors list boys first, then girls (each by name)
  const GENDER_ORDER: Record<string, number> = { male: 0, female: 1 };
  const activityScouts = useMemo(
    () =>
      [...filteredScouts].sort(
        (a: any, b: any) =>
          (GENDER_ORDER[a.gender] ?? 2) - (GENDER_ORDER[b.gender] ?? 2) || a.name.localeCompare(b.name, "ar"),
      ),
    [filteredScouts],
  );
  const isMixed =
    activityScouts.some((s: any) => s.gender === "male") && activityScouts.some((s: any) => s.gender === "female");
  const GENDER_TITLE: Record<string, string> = { male: "الولاد", female: "البنات" };

  const sortedSummaryScouts = useMemo(() => {
    return [...filteredScouts].sort((a, b) => b.totalScore - a.totalScore);
  }, [filteredScouts]);

  const weeks = data?.weeks || [];

  // Current week = last week that has started; open on it once the weeks load
  const now = new Date();
  const startedWeeks = weeks.filter((w: any) => w.startDate && new Date(w.startDate) <= now);
  const currentWeekNumber = startedWeeks.length
    ? Math.max(...startedWeeks.map((w: any) => w.weekNumber))
    : weeks[0]?.weekNumber;
  const [jumpedToCurrent, setJumpedToCurrent] = useState(false);
  useEffect(() => {
    if (!jumpedToCurrent && currentWeekNumber) {
      setSelectedWeek(currentWeekNumber);
      setJumpedToCurrent(true);
    }
  }, [currentWeekNumber, jumpedToCurrent]);

  return (
    <div className="scores-page">
      <PageTitle title="تقييم الأفراد" />

      <div className="scores-page__controls">
        {!isRegular && (
          <select
            className="scores-page__sector-select"
            value={selectedSectorKey}
            onChange={(e) => setSelectedSectorKey(e.target.value)}
          >
            {allSectors.map((sec) => {
              const key = `${sec.baseName}|||${sec.suffixName ?? ""}`;
              return (
                <option key={key} value={key}>
                  {sec.baseName} {sec.suffixName}
                </option>
              );
            })}
          </select>
        )}

        <div className="scores-page__tabs">
          <button
            className={`scores-page__tab ${tab === "weekly" ? "active" : ""}`}
            onClick={() => setTab("weekly")}
          >
            📅 التقييم الأسبوعي
          </button>
          <button
            className={`scores-page__tab ${tab === "masses" ? "active" : ""}`}
            onClick={() => setTab("masses")}
          >
            🎯 الأنشطة ({data?.masses?.length || 0})
          </button>
          <button
            className={`scores-page__tab ${tab === "summary" ? "active" : ""}`}
            onClick={() => setTab("summary")}
          >
            🏆 الملخص والترتيب
          </button>
        </div>
      </div>

      <input
        className="scores-page__search"
        placeholder="🔍 ابحث باسم الكشاف..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {isLoading ? (
        <div className="scores-page__card">جاري التحميل...</div>
      ) : tab === "weekly" ? (
        <>
          <div className="scores-page__week-nav">
            <button
              disabled={selectedWeek <= 1}
              onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
            >
              ‹ السابق
            </button>

            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(Number(e.target.value))}
            >
              {weeks.map((w) => {
                const dateStr = w.startDate
                  ? new Date(w.startDate).toLocaleDateString("ar-EG", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })
                  : "";
                return (
                  <option key={w.weekNumber} value={w.weekNumber}>
                    الأسبوع {w.weekNumber}{dateStr ? ` — ${dateStr}` : ""}
                    {w.weekNumber === currentWeekNumber ? " (الحالي)" : ""}
                    {w.cancelled ? " (ملغي)" : ""}
                  </option>
                );
              })}
            </select>

            <button
              disabled={selectedWeek >= (weeks[weeks.length - 1]?.weekNumber || 1)}
              onClick={() =>
                setSelectedWeek((w) =>
                  Math.min(weeks[weeks.length - 1]?.weekNumber || w, w + 1),
                )
              }
            >
              التالي ›
            </button>
          </div>

          {withGenderHeadings(filteredScouts as any[], (s: any) => {
            const ev = localEvals[s.scoutId] || {
              clothes: 0,
              notebook: 0,
              participation: 0,
            };
            const liveWeekScore =
              s.weekAttScore +
              (ev.clothes || 0) +
              (ev.notebook || 0) +
              (ev.participation || 0);

            return (
              <div key={s.scoutId} className="scores-page__scout-row">
                <div className="scores-page__scout-header">
                  <div className="scores-page__scout-name" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Avatar kind="scout" id={s.scoutId} version={s.photoUpdatedAt} name={s.name} />
                    {s.name}
                  </div>
                  <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                    {statusBadge(s.weekStatus, s.weekAttScore)}
                    <span className="scores-page__week-score">
                      {liveWeekScore} / 100
                    </span>
                  </div>
                </div>

                <div className="scores-page__checks">
                  {(
                    ["clothes", "notebook", "participation"] as const
                  ).map((field) => {
                    const labels = {
                      clothes: "👕 اللبس",
                      notebook: "📒 الكشكول",
                      participation: "⭐ المشاركة",
                    };
                    return (
                      <div key={field} className="scores-page__check-btn scores-page__check-btn--num">
                        <span>{labels[field]}</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ev[field] ?? 0}
                          onChange={(e) =>
                            setEvalField(
                              s.scoutId,
                              field,
                              parseInt(e.target.value) || 0,
                            )
                          }
                          className="scores-page__num-input"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {filteredScouts.length > 0 && (
            <div className="scores-page__save-bar">
              <button
                className="scores-page__save-btn"
                disabled={isSavingWeekly || isFetching}
                onClick={handleSaveWeekly}
              >
                {isSavingWeekly ? "جاري الحفظ..." : "💾 حفظ تقييم الأسبوع"}
              </button>
            </div>
          )}
        </>
      ) : tab === "masses" ? (
        <>
          <div className="scores-page__card">
            <h3 style={{ marginTop: 0 }}>🎯 إضافة نشاط جديد (قداس، يوم روحي، رحلة...)</h3>
            <form className="scores-page__mass-form" onSubmit={handleCreateMass}>
              <input
                type="text"
                placeholder="اسم النشاط (مثلاً: قداس، يوم روحي، رحلة...)"
                value={newMassTitle}
                onChange={(e) => setNewMassTitle(e.target.value)}
              />
              <input
                type="number"
                min={0}
                placeholder="الدرجة"
                title="درجة النشاط"
                value={newMassPoints}
                onChange={(e) => setNewMassPoints(Math.max(0, parseInt(e.target.value) || 0))}
                style={{ maxWidth: "110px", textAlign: "center" }}
              />
              <input
                type="date"
                value={newMassDate}
                onChange={(e) => setNewMassDate(e.target.value)}
                style={{ maxWidth: "180px" }}
              />
              <button type="submit" disabled={isCreatingMass}>
                {isCreatingMass ? "جاري الإضافة..." : "＋ إضافة نشاط"}
              </button>
            </form>
          </div>

          {data?.masses && data.masses.length > 0 ? (
            <>
              <div className="scores-page__mass-pills">
                {data.masses.map((m) => (
                  <div
                    key={m.massId}
                    className={`scores-page__mass-pill ${selectedMassId === m.massId ? "active" : ""}`}
                    onClick={() => handleSelectMass(m.massId)}
                  >
                    <span>
                      🎯 {m.title} (+{m.points ?? 20}) ({m.attendedScoutIds.length})
                    </span>
                    <button
                      type="button"
                      className="scores-page__del-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMass(m.massId);
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              {selectedMassId && (() => {
                const activePoints =
                  data.masses.find((m) => m.massId === selectedMassId)?.points ?? 20;
                const activeCount = Object.values(massScores).filter((v) => v > 0).length;
                return (
                  <>
                    <div
                      className="scores-page__card"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "0.5rem",
                      }}
                    >
                      <span>
                        الحاضرون: <strong>{activeCount}</strong> / {data.scouts.length}
                      </span>
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button
                          type="button"
                          className="scores-page__tab"
                          onClick={() => {
                            const all: Record<number, number> = {};
                            for (const s of data.scouts) all[s.scoutId] = activePoints;
                            setMassScores(all);
                          }}
                        >
                          الدرجة الكاملة للكل (+{activePoints})
                        </button>
                        <button
                          type="button"
                          className="scores-page__tab"
                          onClick={() => setMassScores({})}
                        >
                          تصفير الكل
                        </button>
                      </div>
                    </div>

                    {activityScouts.map((s: any, i: number) => {
                      const prevGender = (activityScouts[i - 1] as any)?.gender;
                      const groupTitle =
                        isMixed && (i === 0 || s.gender !== prevGender)
                          ? GENDER_TITLE[s.gender] || "غير محدد"
                          : null;
                      const score = massScores[s.scoutId] || 0;
                      const isFull = score === activePoints && activePoints > 0;
                      const hasScore = score > 0;
                      return (
                        <div key={s.scoutId}>
                        {groupTitle && (
                          <h6 style={{ margin: "1rem 0 0.5rem", color: "#a78bfa" }}>{groupTitle}</h6>
                        )}
                        <div
                          className={`scores-page__check-btn ${hasScore ? "checked" : ""}`}
                          style={{
                            marginBottom: "0.55rem",
                            cursor: "default",
                            gap: "0.75rem",
                            flexWrap: "wrap",
                          }}
                        >
                          <span className="scores-page__scout-name" style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                            <Avatar kind="scout" id={s.scoutId} version={s.photoUpdatedAt} name={s.name} />
                            {s.name}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                            <button
                              type="button"
                              className={`scores-page__tab ${isFull ? "active" : ""}`}
                              style={{ padding: "0.35rem 0.75rem", fontSize: "0.85rem" }}
                              onClick={() => toggleMassFullScore(s.scoutId, activePoints)}
                            >
                              {isFull ? `✓ الدرجة الكاملة (+${activePoints})` : `الدرجة الكاملة (+${activePoints})`}
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={activePoints}
                              value={score}
                              onChange={(e) =>
                                setMassScoutScore(
                                  s.scoutId,
                                  parseInt(e.target.value) || 0,
                                  activePoints,
                                )
                              }
                              className="scores-page__num-input"
                              title={`من 0 إلى ${activePoints}`}
                            />
                          </div>
                        </div>
                        </div>
                      );
                    })}

                    <div className="scores-page__save-bar">
                      <button
                        className="scores-page__save-btn"
                        disabled={isSavingMass}
                        onClick={handleSaveMassAttendance}
                      >
                        {isSavingMass ? "جاري الحفظ..." : "💾 حفظ درجات النشاط"}
                      </button>
                    </div>
                  </>
                );
              })()}
            </>
          ) : (
            <div className="scores-page__card">
              لا توجد أنشطة مضافة بعد. أضف أول نشاط من الأعلى.
            </div>
          )}
        </>
      ) : (
        <div className="scores-page__card scores-page__table-wrap">
          <table className="scores-page__table">
            <thead>
              <tr>
                <th>#</th>
                <th>الكشاف</th>
                <th>الحضور</th>
                <th>الاعتذار</th>
                <th>الأنشطة</th>
                <th>المجموع</th>
              </tr>
            </thead>
            <tbody>
              {sortedSummaryScouts.map((s) => (
                <tr key={s.scoutId}>
                  <td>{rankById.get(s.scoutId)}</td>
                  <td>{s.name}</td>
                  <td>{s.attendedCount}</td>
                  <td>{s.excusedCount}</td>
                  <td>{s.massesCount}</td>
                  <td className="scores-page__week-score">
                    {s.totalScore}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

