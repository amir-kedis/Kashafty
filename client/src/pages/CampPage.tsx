import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { toast } from "react-toastify";
import PageTitle from "../components/common/PageTitle";
import Button from "../components/common/Button";
import Avatar from "../components/common/Avatar";
import { withGenderHeadings } from "../hooks/genderGroups";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import {
  useAddCampExpenseMutation,
  useAddCampHandoverMutation,
  useDeleteCampExpenseMutation,
  useAddCampParticipantMutation,
  useAddCampPaymentMutation,
  useConfirmCampHandoverMutation,
  useDeleteCampHandoverMutation,
  useDeleteCampMutation,
  useDeleteCampPaymentMutation,
  useGetCampSummaryQuery,
  useGetCampsQuery,
  useGetSectorCampQuery,
  useRemoveCampParticipantMutation,
  useSetCampDiscountMutation,
  useUpdateCampMutation,
} from "../redux/slices/campApiSlice";
import { campBox, campInput, errMsg, fmtDate, money, today, PriceFields, PriceForm, pricePayload } from "./CampsPage";

const SEP = "|||";

function Stat({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div style={{ background: "#1f2937", borderRadius: "8px", padding: "0.6rem 0.9rem", minWidth: "8rem" }}>
      <div style={{ color: "#9ca3af", fontSize: "0.85rem" }}>{label}</div>
      <strong style={{ fontSize: "1.15rem", color }}>{value}</strong>
    </div>
  );
}

export default function CampPage() {
  const campId = Number(useParams().campId);
  const userInfo: any = useAuthUser();
  const isGeneral = userInfo?.type === "general";
  const [tab, setTab] = useState<"sector" | "summary" | "captains">(isGeneral ? "summary" : "sector");

  const { data: summaryData } = useGetCampSummaryQuery(campId, { skip: !isGeneral });
  const { data: campsData, isLoading } = useGetCampsQuery({});
  const campInfo = (campsData?.body?.camps || []).find((c: any) => c.campId === campId);

  const tabBtn = (key: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      style={{
        padding: "0.5rem 1rem", borderRadius: "8px", cursor: "pointer", fontWeight: 600,
        border: "1px solid #7c3aed", background: tab === key ? "#7c3aed" : "transparent", color: tab === key ? "#fff" : "#c4b5fd",
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="container" style={{ direction: "rtl" }}>
      <PageTitle title={campInfo ? `معسكر: ${campInfo.name}` : "المعسكر"} />
      {campInfo && <CampHeader camp={campInfo} isGeneral={isGeneral} />}

      {isGeneral && (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1rem" }}>
          {tabBtn("summary", "ملخص المعسكر")}
          {tabBtn("sector", "القطاعات")}
          {tabBtn("captains", "القادة")}
        </div>
      )}

      {!isLoading && !campInfo && <p>المعسكر ده مش موجود.</p>}
      {campInfo && tab === "sector" && <SectorView campId={campId} />}
      {tab === "summary" && isGeneral && <SummaryView body={summaryData?.body} />}
      {tab === "captains" && isGeneral && <CaptainsView campId={campId} body={summaryData?.body} />}
    </div>
  );
}

function CampHeader({ camp, isGeneral }: { camp: any; isGeneral: boolean }) {
  const navigate = useNavigate();
  const [updateCamp, { isLoading }] = useUpdateCampMutation();
  const [deleteCamp] = useDeleteCampMutation();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>({});
  const [priceForm, setPriceForm] = useState<PriceForm>({ price: "", perSector: false, prices: {} });
  const startEdit = () => {
    setForm({
      name: camp.name,
      startDate: camp.startDate?.slice(0, 10) ?? "",
      endDate: camp.endDate?.slice(0, 10) ?? "",
      notes: camp.notes ?? "",
    });
    setPriceForm({
      price: String(camp.price),
      perSector: !!camp.Prices?.length,
      prices: Object.fromEntries((camp.Prices || []).map((x: any) => [x.baseName, String(x.price)])),
    });
    setEditing(true);
  };
  const save = async () => {
    try {
      await updateCamp({ campId: camp.campId, ...form, ...pricePayload(priceForm) }).unwrap();
      toast.success("تم الحفظ");
      setEditing(false);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (editing) {
    return (
      <div style={{ ...campBox, display: "grid", gap: "0.6rem", maxWidth: "720px" }}>
        <input style={campInput} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input type="date" style={campInput} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <input type="date" style={campInput} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </div>
        <PriceFields value={priceForm} onChange={setPriceForm} />
        <textarea rows={2} style={campInput} value={form.notes} placeholder="ملاحظات" onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <Button type="button" className="Button--success" disabled={isLoading} onClick={save}>حفظ</Button>
          <Button type="button" className="Button--dark" onClick={() => setEditing(false)}>إلغاء</Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ ...campBox, display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
      <div>
        <div>
          {camp.Prices?.length ? (
            <span>
              الأسعار:{" "}
              {camp.Prices.map((x: any) => (
                <span key={x.baseName} style={{ marginInlineEnd: "0.75rem" }}>
                  {x.baseName} <strong>{money(x.price)}</strong>
                </span>
              ))}
              القادة <strong>{money(camp.price)}</strong>
            </span>
          ) : (
            <span>سعر الفرد: <strong>{money(camp.price)}</strong></span>
          )}
          {camp.startDate && <span style={{ marginInlineStart: "1rem" }}>{fmtDate(camp.startDate)}{camp.endDate ? ` — ${fmtDate(camp.endDate)}` : ""}</span>}
          {camp.closed && <span style={{ color: "#f87171", marginInlineStart: "1rem" }}>المعسكر مقفول (مينفعش تضيف أو تشيل حد)</span>}
        </div>
        {camp.notes && <div style={{ color: "#9ca3af", marginTop: "0.3rem" }}>{camp.notes}</div>}
      </div>
      {isGeneral && (
        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
          <Button type="button" className="Button--regular" onClick={startEdit}>تعديل</Button>
          <Button
            type="button"
            className="Button--dark"
            onClick={() => updateCamp({ campId: camp.campId, closed: !camp.closed }).unwrap().then(() => toast.success(camp.closed ? "اتفتح المعسكر" : "اتقفل المعسكر")).catch((e) => toast.error(errMsg(e)))}
          >
            {camp.closed ? "فتح المعسكر" : "قفل المعسكر"}
          </Button>
          <Button
            type="button"
            className="Button--danger"
            onClick={() =>
              window.confirm(`مسح معسكر "${camp.name}"؟`) &&
              deleteCamp(camp.campId).unwrap().then(() => { toast.success("اتمسح المعسكر"); navigate("/camps"); }).catch((e) => toast.error(errMsg(e)))
            }
          >
            مسح
          </Button>
        </div>
      )}
    </div>
  );
}

// ---------------- Sector captain view ----------------

function SectorView({ campId }: { campId: number }) {
  const userInfo: any = useAuthUser();
  const type = userInfo?.type;
  const { data: sectorsData } = useGetSectorsQuery({}, { skip: type === "regular" });
  const sectors: { baseName: string; suffixName: string }[] = useMemo(() => {
    if (type === "regular") {
      return userInfo?.rSectorBaseName ? [{ baseName: userInfo.rSectorBaseName, suffixName: userInfo.rSectorSuffixName ?? "" }] : [];
    }
    const all = (sectorsData?.body || []).filter((s: any) => !s.archived);
    return type === "unit" ? all.filter((s: any) => s.unitCaptainId === userInfo?.captainId) : all;
  }, [type, sectorsData, userInfo?.rSectorBaseName, userInfo?.rSectorSuffixName, userInfo?.captainId]);

  const [sectorKey, setSectorKey] = useState("");
  useEffect(() => {
    if (!sectorKey && sectors.length === 1) setSectorKey(`${sectors[0].baseName}${SEP}${sectors[0].suffixName}`);
  }, [sectors, sectorKey]);
  const [baseName, suffixName = ""] = sectorKey ? sectorKey.split(SEP) : ["", ""];

  const { data, isFetching, isError, error } = useGetSectorCampQuery({ campId, baseName, suffixName }, { skip: !baseName });
  const body = data?.body;

  return (
    <>
      {type !== "regular" && (
        <label style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginBottom: "1rem", maxWidth: "320px" }}>
          القطاع
          <select value={sectorKey} onChange={(e) => setSectorKey(e.target.value)} style={{ padding: "0.5rem", borderRadius: "8px" }}>
            <option value="" disabled>اختر القطاع</option>
            {sectors.map((s) => (
              <option key={`${s.baseName}${SEP}${s.suffixName}`} value={`${s.baseName}${SEP}${s.suffixName}`}>
                {`${s.baseName} ${s.suffixName}`.trim()}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === "regular" && !sectors.length && <p>لازم يكون ليك قطاع عشان تسجل في المعسكر.</p>}
      {isError && <p style={{ color: "#f87171" }}>{errMsg(error)}</p>}
      {isFetching && !body && <p>جاري التحميل...</p>}
      {body && baseName && <SectorBody body={body} campId={campId} baseName={baseName} suffixName={suffixName} />}
    </>
  );
}

function SectorBody({ body, campId, baseName, suffixName }: { body: any; campId: number; baseName: string; suffixName: string }) {
  const userInfo: any = useAuthUser();
  const t = body.totals;
  const camp = body.camp;
  const [search, setSearch] = useState("");
  const [onlyGoing, setOnlyGoing] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  const [addParticipant, { isLoading: adding }] = useAddCampParticipantMutation();
  const [removeParticipant, { isLoading: removing }] = useRemoveCampParticipantMutation();

  const rows: any[] = body.rows.filter(
    (r: any) => (!search.trim() || r.name.includes(search.trim())) && (!onlyGoing || r.participant),
  );

  const toggle = async (r: any) => {
    try {
      if (r.participant) {
        if (r.participant.paid > 0) return toast.error(`${r.name} ليه فلوس متسجلة. امسح الدفعات الأول لو عايز تشيله.`);
        await removeParticipant(r.participant.id).unwrap();
      } else {
        await addParticipant({ campId, scoutId: r.scoutId }).unwrap();
      }
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const row = (r: any) => {
    const p = r.participant;
    const going = !!p;
    return (
      <div key={r.scoutId ?? `p${p?.id}`} style={{ borderBottom: "1px solid #1f2937", padding: "0.55rem 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", cursor: r.left ? "default" : "pointer" }}>
            {!r.left && (
              <input type="checkbox" checked={going} disabled={adding || removing || camp.closed} onChange={() => toggle(r)} style={{ width: "1.2rem", height: "1.2rem" }} />
            )}
            {r.scoutId && <Avatar kind="scout" id={r.scoutId} version={r.photoUpdatedAt} name={r.name} size={30} />}
            <strong>{r.name}</strong>
            {r.left && <span style={{ color: "#9ca3af" }}>(مبقاش في القطاع)</span>}
          </label>
          {going && (
            <div style={{ display: "flex", gap: "0.9rem", alignItems: "center", flexWrap: "wrap" }}>
              {p.discount > 0 && <span style={{ color: "#60a5fa" }}>خصم {money(p.discount)}</span>}
              <span>دفع: <strong style={{ color: "#22c55e" }}>{money(p.paid)}</strong></span>
              <span>
                باقي: <strong style={{ color: p.remaining > 0 ? "#f59e0b" : "#22c55e" }}>{p.remaining > 0 ? money(p.remaining) : "خالص ✓"}</strong>
              </span>
              <Button type="button" className="Button--regular" onClick={() => setOpen(open === p.id ? null : p.id)}>
                {open === p.id ? "إخفاء" : "الدفعات"}
              </Button>
            </div>
          )}
        </div>
        {going && open === p.id && (
          <PaymentsPanel participant={p} price={body.price} receivers={body.sectorCaptains} defaultReceiver={userInfo?.captainId} />
        )}
      </div>
    );
  };

  return (
    <>
      <div style={campBox}>
        <h4 style={{ marginBottom: "0.75rem" }}>فلوس القطاع في المعسكر</h4>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <Stat label="سعر الفرد في القطاع" value={money(body.price)} />
          <Stat label="الطالعين" value={t.count} />
          <Stat label="المطلوب من الكشافة" value={money(t.expected)} />
          <Stat label="اتجمع" value={money(t.collected)} color="#22c55e" />
          <Stat label="اتسلم لخزنة المعسكر" value={money(t.handedConfirmed)} color="#22c55e" />
          {t.handedPending > 0 && <Stat label="مستني تأكيد الاستلام" value={money(t.handedPending)} color="#f59e0b" />}
          <Stat label="لسه مع القطاع" value={money(t.holding)} color={t.holding > 0 ? "#f59e0b" : undefined} />
          <Stat label="لسه على الكشافة" value={money(t.owed)} color={t.owed > 0 ? "#f87171" : undefined} />
        </div>
      </div>

      <HandoverBox body={body} campId={campId} baseName={baseName} suffixName={suffixName} />

      <div style={campBox}>
        <h4 style={{ marginBottom: "0.75rem" }}>مين طالع المعسكر</h4>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.75rem" }}>
          <input style={{ ...campInput, flex: "1 1 220px" }} placeholder="ابحث بالاسم..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <label style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
            <input type="checkbox" checked={onlyGoing} onChange={(e) => setOnlyGoing(e.target.checked)} />
            الطالعين بس
          </label>
        </div>
        {camp.closed && <p style={{ color: "#f87171" }}>المعسكر مقفول: مينفعش تضيف أو تشيل حد، بس تقدر تسجل دفعات وتسليمات.</p>}
        {withGenderHeadings(rows.filter((r) => !r.left), row)}
        {rows.filter((r) => r.left).map(row)}
        {!rows.length && <p>مفيش كشافة.</p>}
      </div>
    </>
  );
}

function PaymentsPanel({ participant: p, price, receivers, defaultReceiver }: { participant: any; price: number; receivers: any[]; defaultReceiver?: number }) {
  const [amount, setAmount] = useState(String(p.remaining || ""));
  const [date, setDate] = useState(today());
  const [receivedById, setReceivedById] = useState(String(defaultReceiver ?? receivers[0]?.captainId ?? ""));
  const [discount, setDiscount] = useState(String(p.discount));
  const [addPayment, { isLoading }] = useAddCampPaymentMutation();
  const [deletePayment] = useDeleteCampPaymentMutation();
  const [setCampDiscount] = useSetCampDiscountMutation();

  useEffect(() => setAmount(String(p.remaining || "")), [p.remaining]);

  const add = async () => {
    try {
      await addPayment({ id: p.id, amount: Number(amount), date, receivedById: Number(receivedById) }).unwrap();
      toast.success("اتسجلت الدفعة");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div style={{ marginTop: "0.6rem", padding: "0.75rem", borderRadius: "8px", background: "#111827", display: "grid", gap: "0.75rem" }}>
      {p.payments.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table className="camp-table">
            <thead><tr><th>التاريخ</th><th>المبلغ</th><th>استلمها</th><th></th></tr></thead>
            <tbody>
              {p.payments.map((x: any) => (
                <tr key={x.id}>
                  <td data-label="التاريخ">{fmtDate(x.date)}</td>
                  <td data-label="المبلغ">{money(x.amount)}</td>
                  <td data-label="استلمها">{x.receivedBy}</td>
                  <td data-label="">
                    <button
                      type="button"
                      style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }}
                      onClick={() => window.confirm(`مسح دفعة ${x.amount} جنيه؟`) && deletePayment(x.id).unwrap().then(() => toast.success("اتمسحت")).catch((e) => toast.error(errMsg(e)))}
                    >
                      مسح
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {p.remaining > 0 && (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            المبلغ
            <input type="number" min={1} max={p.remaining} style={{ ...campInput, width: "6.5rem" }} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            التاريخ
            <input type="date" style={campInput} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            استلمها
            <select style={campInput} value={receivedById} onChange={(e) => setReceivedById(e.target.value)}>
              {receivers.map((c) => <option key={c.captainId} value={c.captainId}>{c.name}</option>)}
            </select>
          </label>
          <Button type="button" className="Button--success" disabled={isLoading || !Number(amount) || !receivedById} onClick={add}>
            تسجيل دفعة
          </Button>
        </div>
      )}

      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap", color: "#9ca3af" }}>
        خصم:
        <input type="number" min={0} max={price} style={{ ...campInput, width: "6rem" }} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        <Button
          type="button"
          className="Button--dark"
          disabled={Number(discount) === p.discount}
          onClick={() => setCampDiscount({ id: p.id, discount: Number(discount) || 0 }).unwrap().then(() => toast.success("اتحفظ الخصم")).catch((e) => toast.error(errMsg(e)))}
        >
          حفظ الخصم
        </Button>
        <span>المطلوب منه: {money(p.due)}</span>
      </div>
    </div>
  );
}

function HandoverBox({ body, campId, baseName, suffixName }: { body: any; campId: number; baseName: string; suffixName: string }) {
  const t = body.totals;
  const [amount, setAmount] = useState(String(t.holding || ""));
  const [date, setDate] = useState(today());
  const [toCaptainId, setTo] = useState("");
  const [addHandover, { isLoading }] = useAddCampHandoverMutation();
  const [deleteHandover] = useDeleteCampHandoverMutation();
  useEffect(() => setAmount(String(t.holding || "")), [t.holding]);

  const submit = async () => {
    try {
      await addHandover({ campId, baseName, suffixName, amount: Number(amount), date, toCaptainId: Number(toCaptainId) }).unwrap();
      toast.success("اتسجل التسليم، مستني القائد العام اللي استلم يأكد");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div style={campBox}>
      <h4 style={{ marginBottom: "0.75rem" }}>تسليم فلوس القطاع لخزنة المعسكر</h4>
      {body.handovers.length > 0 && (
        <div style={{ overflowX: "auto", marginBottom: "0.75rem" }}>
          <table className="camp-table">
            <thead><tr><th>التاريخ</th><th>المبلغ</th><th>سلّمه</th><th>استلمه</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              {body.handovers.map((h: any) => (
                <tr key={h.id}>
                  <td data-label="التاريخ">{fmtDate(h.date)}</td>
                  <td data-label="المبلغ">{money(h.amount)}</td>
                  <td data-label="سلّمه">{h.from}</td>
                  <td data-label="استلمه">{h.to}</td>
                  <td data-label="الحالة" style={{ color: h.confirmedAt ? "#22c55e" : "#f59e0b" }}>{h.confirmedAt ? "استلم ✓" : "مستني تأكيد"}</td>
                  <td data-label="">
                    {!h.confirmedAt && (
                      <button
                        type="button"
                        style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }}
                        onClick={() => window.confirm("إلغاء التسليم ده؟") && deleteHandover(h.id).unwrap().then(() => toast.success("اتلغى")).catch((e) => toast.error(errMsg(e)))}
                      >
                        إلغاء
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {t.holding > 0 ? (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            المبلغ (مع القطاع {money(t.holding)})
            <input type="number" min={1} max={t.holding} style={{ ...campInput, width: "8rem" }} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            التاريخ
            <input type="date" style={campInput} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            استلمها للخزنة
            <select style={campInput} value={toCaptainId} onChange={(e) => setTo(e.target.value)}>
              <option value="" disabled>اختار من القيادة العامة</option>
              {body.generalCaptains.map((c: any) => (
                <option key={c.captainId} value={c.captainId}>{c.name}</option>
              ))}
            </select>
          </label>
          <Button type="button" className="Button--success" disabled={isLoading || !Number(amount) || !toCaptainId} onClick={submit}>
            تسجيل التسليم
          </Button>
        </div>
      ) : (
        <p style={{ color: "#9ca3af" }}>مفيش فلوس مع القطاع محتاجة تتسلم دلوقتي.</p>
      )}
    </div>
  );
}

// ---------------- General captain views ----------------

function SummaryView({ body }: { body: any }) {
  const [confirm] = useConfirmCampHandoverMutation();
  const [deleteHandover] = useDeleteCampHandoverMutation();
  const userInfo: any = useAuthUser();
  const [showEmpty, setShowEmpty] = useState(false);
  if (!body) return <p>جاري التحميل...</p>;
  const t = body.totals;
  const sectors = body.sectors.filter((s: any) => showEmpty || s.count || s.collected || s.handedConfirmed || s.handedPending);

  return (
    <>
      <div style={campBox}>
        <h4 style={{ marginBottom: "0.75rem" }}>الإجمالي</h4>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <Stat label="كشافة طالعين" value={t.scouts} />
          <Stat label="قادة طالعين" value={t.captains} />
          <Stat label="المطلوب" value={money(t.expected)} />
          <Stat label="اتجمع" value={money(t.collected)} color="#22c55e" />
          <Stat label="في خزنة المعسكر" value={money(t.balance)} color="#22c55e" />
          {t.pending > 0 && <Stat label="مستني تأكيد" value={money(t.pending)} color="#f59e0b" />}
          <Stat label="لسه مع القطاعات" value={money(t.holding)} color={t.holding > 0 ? "#f59e0b" : undefined} />
          <Stat label="لسه على الأفراد" value={money(t.owed)} color={t.owed > 0 ? "#f87171" : undefined} />
        </div>
      </div>

      <div style={campBox}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.75rem" }}>
          <h4>القطاعات</h4>
          <label style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
            <input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />
            عرض القطاعات اللي مسجلتش
          </label>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="camp-table">
            <thead>
              <tr><th>القطاع</th><th>السعر</th><th>الطالعين</th><th>المطلوب</th><th>اتجمع</th><th>اتسلم للخزنة</th><th>مستني تأكيد</th><th>لسه مع القطاع</th><th>لسه على الكشافة</th></tr>
            </thead>
            <tbody>
              {sectors.map((s: any) => (
                <tr key={s.sector}>
                  <td data-label="القطاع">{s.sector}</td>
                  <td data-label="السعر">{money(s.price)}</td>
                  <td data-label="الطالعين">{s.count}</td>
                  <td data-label="المطلوب">{money(s.expected)}</td>
                  <td data-label="اتجمع">{money(s.collected)}</td>
                  <td data-label="اتسلم للخزنة" style={{ color: "#22c55e" }}>{money(s.handedConfirmed)}</td>
                  <td data-label="مستني تأكيد" style={{ color: s.handedPending ? "#f59e0b" : undefined }}>{money(s.handedPending)}</td>
                  <td data-label="لسه مع القطاع" style={{ color: s.holding ? "#f59e0b" : undefined }}>{money(s.holding)}</td>
                  <td data-label="لسه على الكشافة" style={{ color: s.owed ? "#f87171" : undefined }}>{money(s.owed)}</td>
                </tr>
              ))}
              {!sectors.length && <tr><td data-label="" colSpan={9}>مفيش قطاع سجل لسه.</td></tr>}
            </tbody>
            {sectors.length > 1 && (
              <tfoot>
                <tr>
                  <td data-label="" style={{ fontWeight: 700 }}>المجموع</td>
                  <td data-label="" className="camp-table__hide-mobile"></td>
                  {([
                    ["count", "الطالعين"],
                    ["expected", "المطلوب"],
                    ["collected", "اتجمع"],
                    ["handedConfirmed", "اتسلم للخزنة"],
                    ["handedPending", "مستني تأكيد"],
                    ["holding", "لسه مع القطاع"],
                    ["owed", "لسه على الكشافة"],
                  ] as const).map(([k, label]) => {
                    const v = sectors.reduce((n: number, s: any) => n + (s[k] || 0), 0);
                    return <td key={k} data-label={label}>{k === "count" ? v : money(v)}</td>;
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <div style={campBox}>
        <h4 style={{ marginBottom: "0.75rem" }}>خزنة المعسكر</h4>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginBottom: "1rem" }}>
          <Stat label="الرصيد" value={money(t.balance)} color="#22c55e" />
          <Stat label="دخل الخزنة" value={money(t.received)} />
          <Stat label="المصاريف" value={money(t.expenses)} color={t.expenses ? "#f87171" : undefined} />
        </div>
        <ExpensesPanel body={body} />
        {!body.receivers.length && <p>محدش سلّم فلوس للخزنة لسه.</p>}
        {body.receivers.length > 0 && <p style={{ color: "#9ca3af", marginBottom: "0.5rem" }}>مين استلم فلوس للخزنة:</p>}
        {body.receivers.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table className="camp-table">
              <thead><tr><th>القائد</th><th>من القطاعات</th><th>من القادة</th><th>الإجمالي</th><th>مستني تأكيده</th></tr></thead>
              <tbody>
                {body.receivers.map((r: any) => (
                  <tr key={r.captainId}>
                    <td data-label="القائد">{r.name}</td>
                    <td data-label="من القطاعات">{money(r.confirmed)}</td>
                    <td data-label="من القادة">{money(r.fromCaptains)}</td>
                    <td data-label="الإجمالي"><strong>{money(r.total)}</strong></td>
                    <td data-label="مستني تأكيده" style={{ color: r.pending ? "#f59e0b" : undefined }}>{money(r.pending)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {body.handovers.length > 0 && (
        <div style={campBox}>
          <h4 style={{ marginBottom: "0.75rem" }}>كل التسليمات</h4>
          <div style={{ overflowX: "auto" }}>
            <table className="camp-table">
              <thead><tr><th>التاريخ</th><th>القطاع</th><th>المبلغ</th><th>سلّمه</th><th>استلمه</th><th>الحالة</th></tr></thead>
              <tbody>
                {body.handovers.map((h: any) => (
                  <tr key={h.id}>
                    <td data-label="التاريخ">{fmtDate(h.date)}</td>
                    <td data-label="القطاع">{h.sector}</td>
                    <td data-label="المبلغ">{money(h.amount)}</td>
                    <td data-label="سلّمه">{h.from}</td>
                    <td data-label="استلمه">{h.to}</td>
                    <td data-label="الحالة">
                      {h.confirmedAt ? (
                        <span style={{ color: "#22c55e" }}>
                          استلم ✓
                          {h.toCaptainId === userInfo?.captainId && (
                            <button
                              type="button"
                              style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", marginInlineStart: "0.6rem" }}
                              onClick={() =>
                                window.confirm(`مسح استلام ${h.amount} جنيه من ${h.sector}؟ المبلغ هيرجع يتحسب إنه مع القطاع.`) &&
                                deleteHandover(h.id).unwrap().then(() => toast.success("اتمسح الاستلام")).catch((e) => toast.error(errMsg(e)))
                              }
                            >
                              مسح
                            </button>
                          )}
                        </span>
                      ) : h.toCaptainId === userInfo?.captainId ? (
                        <Button type="button" className="Button--success" onClick={() => confirm(h.id).unwrap().then(() => toast.success("تم تأكيد الاستلام")).catch((e) => toast.error(errMsg(e)))}>
                          استلمت
                        </Button>
                      ) : (
                        <span style={{ color: "#f59e0b" }}>مستني تأكيد</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function ExpensesPanel({ body }: { body: any }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [description, setDescription] = useState("");
  const [addExpense, { isLoading }] = useAddCampExpenseMutation();
  const [deleteExpense] = useDeleteCampExpenseMutation();
  const add = async () => {
    try {
      await addExpense({ campId: body.camp.campId, amount: Number(amount), date, description }).unwrap();
      toast.success("اتسجل المصروف");
      setAmount("");
      setDescription("");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div style={{ marginBottom: "1rem" }}>
      <h5 style={{ marginBottom: "0.5rem" }}>المصاريف</h5>
      {body.expenses.length > 0 ? (
        <div style={{ overflowX: "auto", marginBottom: "0.75rem" }}>
          <table className="camp-table">
            <thead><tr><th>التاريخ</th><th>على إيه</th><th>المبلغ</th><th>سجّله</th><th></th></tr></thead>
            <tbody>
              {body.expenses.map((e: any) => (
                <tr key={e.id}>
                  <td data-label="التاريخ">{fmtDate(e.date)}</td>
                  <td data-label="على إيه" style={{ whiteSpace: "normal" }}>{e.description}</td>
                  <td data-label="المبلغ">{money(e.amount)}</td>
                  <td data-label="سجّله">{e.by}</td>
                  <td data-label="">
                    {body.canManageTreasury && (
                      <button
                        type="button"
                        style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }}
                        onClick={() => window.confirm(`مسح مصروف "${e.description}"؟`) && deleteExpense(e.id).unwrap().then(() => toast.success("اتمسح")).catch((er) => toast.error(errMsg(er)))}
                      >
                        مسح
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p style={{ color: "#9ca3af" }}>مفيش مصاريف متسجلة.</p>
      )}
      {body.canManageTreasury ? (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "grid", gap: "0.25rem", flex: "1 1 220px" }}>
            على إيه
            <input style={campInput} placeholder="مثلًا: أتوبيس، أكل، حجز المكان" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            المبلغ
            <input type="number" min={1} max={body.totals.balance} style={{ ...campInput, width: "7rem" }} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: "0.25rem" }}>
            التاريخ
            <input type="date" style={campInput} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <Button type="button" className="Button--danger" disabled={isLoading || !Number(amount) || !description.trim()} onClick={add}>
            تسجيل مصروف
          </Button>
        </div>
      ) : (
        <small style={{ color: "#9ca3af" }}>القيادة العامة بس هي اللي تسجل المصاريف.</small>
      )}
    </div>
  );
}

function CaptainsView({ campId, body }: { campId: number; body: any }) {
  const userInfo: any = useAuthUser();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [addParticipant, { isLoading: adding }] = useAddCampParticipantMutation();
  const [removeParticipant] = useRemoveCampParticipantMutation();
  if (!body) return <p>جاري التحميل...</p>;

  const going = new Set(body.captains.map((c: any) => c.captainId));
  // Captains pay القيادة العامة directly
  const generals = body.allCaptains.filter((c: any) => c.leadership).map((c: any) => ({ captainId: c.captainId, name: c.name }));
  const candidates = search.trim()
    ? body.allCaptains.filter((c: any) => !going.has(c.captainId) && c.name.includes(search.trim())).slice(0, 8)
    : [];

  return (
    <div style={campBox}>
      <h4 style={{ marginBottom: "0.75rem" }}>القادة الطالعين (فلوسهم بتدخل خزنة المعسكر على طول، وبتستلمها القيادة العامة)</h4>
      {!body.camp.closed && (
        <div style={{ marginBottom: "1rem" }}>
          <input style={{ ...campInput, width: "100%", maxWidth: "360px" }} placeholder="اكتب اسم القائد عشان تضيفه..." value={search} onChange={(e) => setSearch(e.target.value)} />
          {candidates.map((c: any) => (
            <div key={c.captainId} style={{ display: "flex", justifyContent: "space-between", maxWidth: "360px", padding: "0.4rem 0", borderBottom: "1px solid #1f2937" }}>
              <span>{c.name}</span>
              <Button
                type="button"
                className="Button--success"
                disabled={adding}
                onClick={() => addParticipant({ campId, captainId: c.captainId }).unwrap().then(() => { toast.success(`اتضاف ${c.name}`); setSearch(""); }).catch((e) => toast.error(errMsg(e)))}
              >
                إضافة
              </Button>
            </div>
          ))}
        </div>
      )}
      {!body.captains.length && <p>مفيش قادة متسجلين.</p>}
      {body.captains.map((p: any) => (
        <div key={p.id} style={{ borderBottom: "1px solid #1f2937", padding: "0.55rem 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <Avatar kind="captain" id={p.captainId} name={p.name} size={30} />
              <strong>{p.name}</strong>
            </div>
            <div style={{ display: "flex", gap: "0.9rem", alignItems: "center", flexWrap: "wrap" }}>
              <span>دفع: <strong style={{ color: "#22c55e" }}>{money(p.paid)}</strong></span>
              <span>باقي: <strong style={{ color: p.remaining > 0 ? "#f59e0b" : "#22c55e" }}>{p.remaining > 0 ? money(p.remaining) : "خالص ✓"}</strong></span>
              <Button type="button" className="Button--regular" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? "إخفاء" : "الدفعات"}</Button>
              {!p.paid && !body.camp.closed && (
                <button type="button" style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }} onClick={() => removeParticipant(p.id).unwrap().catch((e) => toast.error(errMsg(e)))}>
                  شيل
                </button>
              )}
            </div>
          </div>
          {open === p.id && <PaymentsPanel participant={p} price={body.camp.price} receivers={generals} defaultReceiver={userInfo?.captainId} />}
        </div>
      ))}
    </div>
  );
}
