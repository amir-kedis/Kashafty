import Button from "../common/Button";
import PageTitle from "../common/PageTitle";
import "./CaptainProfile.scss";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { useState } from "react";
import { toast } from "react-toastify";
import TextInput from "../common/Inputs";
import PhotoUpload from "../common/PhotoUpload";
import { useGetCaptainByIdQuery, useUpdateMyProfileMutation } from "../../redux/slices/captainsApiSlice";

type SectorHistoryItem = {
  id: number;
  sectorBaseName: string;
  sectorSuffixName: string;
  termName?: string | null;
  role?: string | null;
};

const ROLE_TEXT: Record<string, string> = {
  general: "قائد / نائب قائد عام",
  regular: "قائد",
  unit: "قائد وحدة",
};

export default function CaptainProfile() {
  const userInfo: any = useAuthUser();
  // Fresh data from the server (login data can be outdated after changes)
  const { data } = useGetCaptainByIdQuery(userInfo?.captainId, {
    skip: !userInfo?.captainId,
  });
  const captain = { ...userInfo, ...(data?.body || {}) };
  const history: SectorHistoryItem[] = data?.body?.SectorHistory || [];

  // Edit own name / phone / email
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ firstName: "", middleName: "", lastName: "", phoneNumber: "", email: "" });
  const [updateMyProfile, { isLoading: isSaving }] = useUpdateMyProfileMutation();
  const startEdit = () => {
    setForm({
      firstName: captain.firstName || "",
      middleName: captain.middleName || "",
      lastName: captain.lastName || "",
      phoneNumber: captain.phoneNumber || "",
      email: captain.email || "",
    });
    setEditing(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateMyProfile(form).unwrap();
      toast.success("تم تعديل بياناتك");
      if (form.phoneNumber !== captain.phoneNumber) {
        toast.info("من دلوقتي ادخل على الموقع برقم الموبايل الجديد");
      }
      setEditing(false);
    } catch (err: any) {
      toast.error(err?.data?.arabicMessage || "حدث خطأ أثناء الحفظ");
    }
  };
  const field = (name: keyof typeof form, label: string, type = "text", required = true) => (
    <TextInput
      label={label}
      type={type}
      name={name}
      value={form[name]}
      onChange={(e: any) => setForm({ ...form, [name]: e.target.value })}
      required={required}
    />
  );

  return (
    <div className="captain-profile">
      <PageTitle title="الصفحة الشخصية" />
      {captain.captainId && (
        <PhotoUpload
          kind="captain"
          id={Number(captain.captainId)}
          version={captain.photoUpdatedAt}
          name={captain.firstName}
        />
      )}
      <h4 className="captain-profile__name">
        {captain.firstName} {captain.middleName} {captain.lastName}
      </h4>
      <h6 className="captain-profile__type">
        {captain.committee || ROLE_TEXT[captain.type]}
      </h6>
      <div className="captain-profile__info">
        <h4>وسائل التواصل</h4>
        <div className="captain-profile__info__item">
          <h6> رقم التليفون</h6>
          <p>{captain.phoneNumber}</p>
        </div>
        <div className="captain-profile__info__item">
          <h6>البريد الالكتروني</h6>
          <p>{captain.email}</p>
        </div>
        <div className="captain-profile__info__item">
          <h6>القطاع الحالي</h6>
          <p>
            {captain.rSectorBaseName
              ? `${captain.rSectorBaseName} ${captain.rSectorSuffixName || ""}`.trim()
              : captain.committee || "لا يوجد"}
          </p>
        </div>
        {history.length > 0 && (
          <div className="captain-profile__info__item">
            <h6>خدم قبل كده في</h6>
            {history.map((h) => (
              <p key={h.id}>
                {`${h.sectorBaseName} ${h.sectorSuffixName || ""}`.trim()}
                {h.role ? ` - ${h.role}` : ""}
                {h.termName ? ` (${h.termName})` : ""}
              </p>
            ))}
          </div>
        )}
        {!editing ? (
          <Button type="button" className="captain-profile__info__btn Button--medium Button--dark" onClick={startEdit}>
            تعديل بياناتي
          </Button>
        ) : (
          <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBlock: "1rem" }}>
            {field("firstName", "الاسم الأول")}
            {field("middleName", "الاسم الثاني")}
            {field("lastName", "الاسم الأخير (اختياري)", "text", false)}
            {field("phoneNumber", "رقم الموبايل", "tel")}
            {field("email", "البريد الإلكتروني (اختياري)", "email", false)}
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <Button type="submit" className="Button--medium Button--success" disabled={isSaving}>
                {isSaving ? "جاري الحفظ..." : "حفظ"}
              </Button>
              <Button type="button" className="Button--medium Button--dark" onClick={() => setEditing(false)}>
                إلغاء
              </Button>
            </div>
          </form>
        )}
        <Button
          linkTo="/edit-password"
          className="captain-profile__info__btn Button--medium Button--primary"
        >
          تعديل الرمز السري
        </Button>
      </div>
    </div>
  );
}
