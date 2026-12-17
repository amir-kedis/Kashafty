import { useParams } from "react-router-dom";
import Button from "../components/common/Button";
import { useGetLetterQuery } from "../redux/slices/disciplineApiSlice";
import "./DisciplineLetterPage.scss";

const ORDINAL = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];

const fullDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });

export default function DisciplineLetterPage() {
  const { id } = useParams();
  const { data, isFetching, error }: any = useGetLetterQuery(Number(id), { skip: !id });
  const l = data?.body;

  if (isFetching) return <div className="container" style={{ direction: "rtl" }}><p>جاري التحميل...</p></div>;
  if (error || !l) {
    return (
      <div className="container" style={{ direction: "rtl" }}>
        <p>{error?.data?.arabicMessage || "الجواب غير موجود"}</p>
      </div>
    );
  }

  const girl = l.scoutGender === "female";
  const child = girl ? "كريمتكم" : "نجلكم";
  const scoutWord = girl ? "الكشافة" : "الكشاف";
  const isExpel = l.type === "expel";
  const ordinal = ORDINAL[l.number - 1] ?? `رقم ${l.number}`;
  const reason = l.note?.trim();
  const leader = (gender: string | null) => (gender === "female" ? "قائدة" : "قائد");

  return (
    <div className="container letter-page" style={{ direction: "rtl" }}>
      <div className="letter-actions">
        <Button type="button" className="Button--success" onClick={() => window.print()}>
          طباعة / حفظ PDF
        </Button>
        <span>تقدر تعدّل نص الجواب قبل الطباعة بالضغط عليه (التعديل ده للطباعة بس ومش بيتحفظ).</span>
      </div>

      <div className="letter">
        <header className="letter__head">
          {/* The group's scout logo, served from client/public */}
          <img src="/scout-logo.png" alt="" onError={(e) => (e.currentTarget.style.display = "none")} />
          <div>
            <h2>مجموعة جورجيوس الكشفية</h2>
            <p>{l.sector}</p>
          </div>
          <div className="letter__meta">
            <p>التاريخ: {fullDate(l.createdAt)}</p>
            <p>رقم: {l.id}</p>
          </div>
        </header>

        <h1 className="letter__title">{isExpel ? "قرار رفد" : `الإنذار ${ordinal}`}</h1>

        <div className="letter__body" contentEditable suppressContentEditableWarning>
          <p>السيد/ ولي أمر {scoutWord}: <strong>{l.scoutName}</strong></p>
          <p>تحية كشفية طيبة، وبعد،</p>
          {isExpel ? (
            <p>
              نحيط سيادتكم علماً بأنه قد تقرر رفد {child} <strong>{l.scoutName}</strong> من قطاع {l.sector} بمجموعة
              جورجيوس الكشفية، وذلك اعتباراً من تاريخ {fullDate(l.createdAt)}
              {reason ? <>، وذلك بسبب: <strong>{reason}</strong>.</> : "."}
            </p>
          ) : (
            <p>
              نحيط سيادتكم علماً بأنه قد تقرر توجيه الإنذار {ordinal} إلى {child} <strong>{l.scoutName}</strong> بقطاع{" "}
              {l.sector}
              {reason ? <>، وذلك بسبب: <strong>{reason}</strong>.</> : "."}
            </p>
          )}
          {isExpel ? (
            <p>ونشكر سيادتكم على تعاونكم معنا طوال الفترة الماضية.</p>
          ) : (
            <p>
              ونرجو من سيادتكم التعاون معنا ومتابعة {child}، علماً بأن تكرار ذلك قد يعرّض {scoutWord} لإجراءات أشد قد
              تصل إلى الرفد من المجموعة.
            </p>
          )}
          <p>وتفضلوا بقبول فائق الاحترام،</p>
        </div>

        <footer className="letter__signs">
          <div>
            <p>{leader(l.captainGender)} القطاع</p>
            <p className="name">{l.captain || ""}</p>
            <p className="line">التوقيع: ....................</p>
          </div>
          <div>
            <p>{leader(l.unitCaptainGender)} الوحدة</p>
            <p className="name">{l.unitCaptain || ""}</p>
            <p className="line">التوقيع: ....................</p>
          </div>
          <div>
            <p>القائد العام</p>
            <p className="name">&nbsp;</p>
            <p className="line">التوقيع: ....................</p>
          </div>
        </footer>

        <div className="letter__parent">
          <p>علم ولي الأمر — الاسم: ................................ التوقيع: .................... التاريخ: ..........</p>
        </div>
      </div>
    </div>
  );
}
