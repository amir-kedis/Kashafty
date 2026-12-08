import { useState } from "react";
import { Link } from "react-router-dom";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { toast } from "react-toastify";
import "./CampPage.scss";
import PageTitle from "../components/common/PageTitle";
import { useGetSectorsQuery } from "../redux/slices/sectorApiSlice";
import Button from "../components/common/Button";
import {
  useConfirmCampHandoverMutation,
  useCreateCampMutation,
  useDeleteCampHandoverMutation,
  useDeleteCampPaymentMutation,
  useGetCampsQuery,
  useGetMyReceiptsQuery,
} from "../redux/slices/campApiSlice";

export const campBox: React.CSSProperties = {
  border: "1px solid #374151",
  borderRadius: "10px",
  padding: "1rem",
  marginBottom: "1.5rem",
};
export const campInput: React.CSSProperties = {
  padding: "0.5rem 0.7rem",
  borderRadius: "8px",
  border: "1px solid #4b5563",
  background: "#1f2937",
  color: "inherit",
};
export const money = (n: number) => `${(n || 0).toLocaleString("ar-EG")} ج`;
export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("ar-EG", { timeZone: "UTC" }) : "—");
export const today = () => new Date().toLocaleDateString("en-CA");
export const errMsg = (err: any) => err?.data?.arabicMessage || "حدث خطأ";

export type PriceForm = { price: string; perSector: boolean; prices: Record<string, string> };

// Payload for the API: one price, or a price per sector group (أ/ب/ج share it)
export const pricePayload = (f: PriceForm) => ({
  price: Number(f.price) || 0,
  prices: f.perSector
    ? Object.entries(f.prices).filter(([, v]) => v !== "").map(([baseName, v]) => ({ baseName, price: Number(v) }))
    : [],
});

// Price inputs: one price for everyone, or one per sector group
export function PriceFields({ value, onChange }: { value: PriceForm; onChange: (v: PriceForm) => void }) {
  const { data } = useGetSectorsQuery({});
  const groups: string[] = [...new Set<string>((data?.body || []).filter((s: any) => !s.archived).map((s: any) => s.baseName))].sort((a, b) =>
    a.localeCompare(b, "ar"),
  );
  const radio = (perSector: boolean, label: string) => (
    <label style={{ display: "flex", gap: "0.35rem", alignItems: "center", cursor: "pointer" }}>
      <input type="radio" checked={value.perSector === perSector} onChange={() => onChange({ ...value, perSector })} />
      {label}
    </label>
  );
  return (
    <div style={{ display: "grid", gap: "0.6rem" }}>
      <div style={{ display: "flex", gap: "1.25rem", flexWrap: "wrap" }}>
        {radio(false, "سعر واحد للكل")}
        {radio(true, "سعر لكل قطاع")}
      </div>
      <label style={{ display: "grid", gap: "0.3rem" }}>
        {value.perSector ? "سعر القادة (وأي قطاع مكتبتلوش سعر)" : "سعر الفرد (جنيه)"}
        <input required type="number" min={0} style={{ ...campInput, width: "8rem" }} value={value.price} onChange={(e) => onChange({ ...value, price: e.target.value })} />
      </label>
      {value.perSector && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: "0.5rem" }}>
          {groups.map((g) => (
            <label key={g} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", background: "#1f2937", padding: "0.4rem 0.6rem", borderRadius: "8px" }}>
              <span>{g}</span>
              <input
                type="number"
                min={0}
                placeholder={value.price || "—"}
                style={{ ...campInput, width: "6rem", background: "#111827" }}
                value={value.prices[g] ?? ""}
                onChange={(e) => onChange({ ...value, prices: { ...value.prices, [g]: e.target.value } })}
              />
            </label>
          ))}
        </div>
      )}
      {value.perSector && <small style={{ color: "#9ca3af" }}>السعر بيتطبق على كل قطاعات المجموعة (أ و ب و ج).</small>}
    </div>
  );
}

// "300 ج" or "حسب القطاع: 250 — 400 ج"
export const priceLabel = (c: any) => {
  if (!c.Prices?.length) return money(c.price);
  const all = c.Prices.map((x: any) => x.price);
  const lo = Math.min(...all), hi = Math.max(...all);
  return lo === hi ? `${money(lo)} (حسب القطاع)` : `حسب القطاع: ${lo.toLocaleString("ar-EG")} — ${money(hi)}`;
};

export default function CampsPage() {
  const userInfo: any = useAuthUser();
  const isGeneral = userInfo?.type === "general";
  const { data, isLoading } = useGetCampsQuery({});
  const camps: any[] = data?.body?.camps || [];

  const [showForm, setShowForm] = useState(false);
  const emptyForm = { name: "", startDate: "", endDate: "", notes: "" };
  const emptyPrice: PriceForm = { price: "", perSector: false, prices: {} };
  const [form, setForm] = useState(emptyForm);
  const [priceForm, setPriceForm] = useState<PriceForm>(emptyPrice);
  const [createCamp, { isLoading: creating }] = useCreateCampMutation();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createCamp({ ...form, ...pricePayload(priceForm) }).unwrap();
      toast.success("تم إنشاء المعسكر");
      setForm(emptyForm);
      setPriceForm(emptyPrice);
      setShowForm(false);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <div className="container" style={{ direction: "rtl" }}>
      <PageTitle title="المعسكرات" />

      {isGeneral && <MyReceipts />}

      {isGeneral && (
        <div style={campBox}>
          {!showForm ? (
            <Button type="button" className="Button--success" onClick={() => setShowForm(true)}>
              + معسكر جديد
            </Button>
          ) : (
            <form onSubmit={submit} style={{ display: "grid", gap: "0.75rem", maxWidth: "720px" }}>
              <h4>معسكر جديد</h4>
              <label style={{ display: "grid", gap: "0.3rem" }}>
                اسم المعسكر
                <input required style={campInput} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                <label style={{ display: "grid", gap: "0.3rem" }}>
                  من
                  <input type="date" style={campInput} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </label>
                <label style={{ display: "grid", gap: "0.3rem" }}>
                  إلى
                  <input type="date" style={campInput} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </label>
              </div>
              <PriceFields value={priceForm} onChange={setPriceForm} />
              <label style={{ display: "grid", gap: "0.3rem" }}>
                ملاحظات (اختياري)
                <textarea rows={2} style={campInput} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <Button type="submit" className="Button--success" disabled={creating}>
                  {creating ? "جاري الحفظ..." : "إنشاء"}
                </Button>
                <Button type="button" className="Button--dark" onClick={() => setShowForm(false)}>
                  إلغاء
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {isLoading && <p>جاري التحميل...</p>}
      {!isLoading && !camps.length && <p>مفيش معسكرات لسه.</p>}
      <div style={{ display: "grid", gap: "0.75rem" }}>
        {camps.map((c) => (
          <Link
            key={c.campId}
            to={`/camps/${c.campId}`}
            style={{ ...campBox, marginBottom: 0, display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap", color: "inherit", textDecoration: "none", opacity: c.closed ? 0.6 : 1 }}
          >
            <div>
              <strong style={{ fontSize: "1.1rem" }}>{c.name}</strong>
              {c.closed && <span style={{ color: "#f87171", marginInlineStart: "0.5rem" }}>(مقفول)</span>}
              <div style={{ color: "#9ca3af", marginTop: "0.25rem" }}>
                {c.startDate ? `${fmtDate(c.startDate)}${c.endDate ? ` — ${fmtDate(c.endDate)}` : ""}` : "من غير تاريخ"}
              </div>
            </div>
            <div style={{ display: "flex", gap: "1.25rem" }}>
              <span>السعر: <strong>{priceLabel(c)}</strong></span>
              <span>المشتركين: <strong>{c.participants}</strong></span>
              {c.treasury !== undefined && <span>الخزنة: <strong style={{ color: "#22c55e" }}>{money(c.treasury)}</strong></span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

// Handovers sent to me (general captain): confirm or reject them
function MyReceipts() {
  const { data } = useGetMyReceiptsQuery({});
  const [confirm, { isLoading: confirming }] = useConfirmCampHandoverMutation();
  const [reject, { isLoading: rejecting }] = useDeleteCampHandoverMutation();
  const [deletePayment] = useDeleteCampPaymentMutation();
  const del = (label: string, run: () => Promise<any>) =>
    window.confirm(`مسح ${label}؟`) && run().then(() => toast.success("اتمسح")).catch((e) => toast.error(errMsg(e)));
  const delBtn = (onClick: () => void) => (
    <button type="button" style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }} onClick={onClick}>
      مسح
    </button>
  );
  const [showAll, setShowAll] = useState(false);
  const body = data?.body;
  if (!body) return null;
  const pending = body.handovers.filter((h: any) => !h.confirmedAt);
  const done = body.handovers.filter((h: any) => h.confirmedAt);
  if (!body.handovers.length && !body.captainPayments.length) return null;

  return (
    <div style={{ ...campBox, borderColor: pending.length ? "#f59e0b" : "#374151" }}>
      <h4 style={{ marginBottom: "0.75rem" }}>فلوس استلمتها لخزنة المعسكرات</h4>
      <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <span>استلمت من القطاعات: <strong style={{ color: "#22c55e" }}>{money(body.totals.confirmed)}</strong></span>
        <span>من القادة: <strong style={{ color: "#22c55e" }}>{money(body.totals.fromCaptains)}</strong></span>
        {body.totals.pending > 0 && <span>مستني تأكيدك: <strong style={{ color: "#f59e0b" }}>{money(body.totals.pending)}</strong></span>}
      </div>

      {pending.map((h: any) => (
        <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", padding: "0.6rem", background: "#292524", borderRadius: "8px", marginBottom: "0.5rem" }}>
          <span>
            <strong>{h.from}</strong> ({h.sector}) بيقول إنه سلّمك <strong>{money(h.amount)}</strong> لخزنة {h.camp} يوم {fmtDate(h.date)}
          </span>
          <div style={{ display: "flex", gap: "0.4rem" }}>
            <Button type="button" className="Button--success" disabled={confirming} onClick={() => confirm(h.id).unwrap().then(() => toast.success("تم تأكيد الاستلام")).catch((e) => toast.error(errMsg(e)))}>
              استلمت
            </Button>
            <Button
              type="button"
              className="Button--danger"
              disabled={rejecting}
              onClick={() => window.confirm("متأكد إنك ما استلمتش المبلغ ده؟ التسليم هيتلغي.") && reject(h.id).unwrap().then(() => toast.success("اتلغى التسليم")).catch((e) => toast.error(errMsg(e)))}
            >
              ما استلمتش
            </Button>
          </div>
        </div>
      ))}

      {(done.length > 0 || body.captainPayments.length > 0) && (
        <button type="button" onClick={() => setShowAll(!showAll)} style={{ background: "none", border: "none", color: "#a78bfa", cursor: "pointer", padding: 0 }}>
          {showAll ? "إخفاء السجل" : "عرض سجل الاستلام"}
        </button>
      )}
      {showAll && (
        <div style={{ overflowX: "auto", marginTop: "0.5rem" }}>
          <table className="camp-table">
            <thead>
              <tr><th>التاريخ</th><th>المعسكر</th><th>من</th><th>المبلغ</th><th></th></tr>
            </thead>
            <tbody>
              {done.map((h: any) => (
                <tr key={`h${h.id}`}>
                  <td>{fmtDate(h.date)}</td><td>{h.camp}</td><td>{h.from} ({h.sector})</td><td>{money(h.amount)}</td>
                  <td>{delBtn(() => del(`استلام ${h.amount} جنيه من ${h.sector} (هيرجع يتحسب إنه مع القطاع)`, () => reject(h.id).unwrap()))}</td>
                </tr>
              ))}
              {body.captainPayments.map((p: any) => (
                <tr key={`p${p.id}`}>
                  <td>{fmtDate(p.date)}</td><td>{p.camp}</td><td>{p.name} (قائد)</td><td>{money(p.amount)}</td>
                  <td>{delBtn(() => del(`دفعة ${p.amount} جنيه من ${p.name}`, () => deletePayment(p.id).unwrap()))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
