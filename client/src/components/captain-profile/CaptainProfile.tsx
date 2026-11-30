import Button from "../common/Button";
import PageTitle from "../common/PageTitle";
import "./CaptainProfile.scss";
import useAuthUser from "react-auth-kit/hooks/useAuthUser";
import { useGetCaptainByIdQuery } from "../../redux/slices/captainsApiSlice";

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

  return (
    <div className="captain-profile">
      <PageTitle title="الصفحة الشخصية" />
      <div className="captain-profile__avatar">
        <img src="./avatar.png" alt="captain avatar" />
      </div>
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
