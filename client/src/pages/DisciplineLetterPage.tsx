import { CSSProperties, ReactNode, useState } from "react";
import { useParams } from "react-router-dom";
import Button from "../components/common/Button";
import { useGetLetterQuery } from "../redux/slices/disciplineApiSlice";
import "./DisciplineLetterPage.scss";

// The group's official forms, served from client/public/forms.
// Everything written on them is placed in points on the A4 sheet (595.32 x 841.92).
// Fixed signatories for the whole group, printed on every warning/expulsion
const GENERAL_LEADER = "كسبان موسى";
const FATHER_IN_CHARGE = "أبونا هوشع";

const FORMS: Record<string, string> = {
  termExcuse: "/forms/term-excuse.svg",
  warning: "/forms/warning.svg",
  expel: "/forms/expel.svg",
};

const pt = (n: number) => `calc(var(--pt) * ${n})`;
const at = (x1: number, x2: number, y: number, h: number): CSSProperties => ({
  left: pt(x1),
  width: pt(x2 - x1),
  top: pt(y),
  height: pt(h),
});

const num = (n: number, pad = 0) =>
  n.toLocaleString("ar-EG", { minimumIntegerDigits: pad || 1, useGrouping: false });
const weekday = (d: Date) => d.toLocaleDateString("ar-EG", { weekday: "long" });

// Text written over a dotted line; can be corrected by hand before printing
function Field({ x, y, center, children }: { x: [number, number]; y: number; center?: boolean; children?: ReactNode }) {
  return (
    <div className={`letter__field${center ? " letter__field--center" : ""}`} style={at(x[0], x[1], y, 14.6)}>
      <span contentEditable suppressContentEditableWarning>{children}</span>
    </div>
  );
}

// day / month / year, each over its own dots
function DateFields({ date, y, day, month, year }: { date: Date; y: number; day: [number, number]; month: [number, number]; year: [number, number] }) {
  return (
    <>
      <Field x={day} y={y} center>{num(date.getDate(), 2)}</Field>
      <Field x={month} y={y} center>{num(date.getMonth() + 1, 2)}</Field>
      <Field x={year} y={y} center>{num(date.getFullYear())}</Field>
    </>
  );
}

// The reason, spread over the form's dotted lines; shrinks when it is too long for them
function Reason({ text, x, y, step, lines, indent = 0 }: { text: string; x: [number, number]; y: number; step: number; lines: number; indent?: number }) {
  if (!text) return null;
  const capacity = Math.floor(((x[1] - x[0]) * lines - indent) / 6.6);
  const scale = Math.min(1, Math.sqrt(capacity / text.length));
  return (
    <div
      className="letter__reason"
      style={{ ...at(x[0], x[1], y, step * lines), lineHeight: pt(step * scale), fontSize: pt(10.5 * scale), textIndent: pt(indent) }}
    >
      <span contentEditable suppressContentEditableWarning>{text}</span>
    </div>
  );
}

// Click to tick a box, or to circle one of the printed choices
function Mark({ x, y, h, kind, on = false, label }: { x: [number, number]; y: number; h: number; kind: "tick" | "circle"; on?: boolean; label: string }) {
  const [marked, setMarked] = useState(on);
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={marked}
      className={`letter__mark letter__mark--${kind}`}
      style={at(x[0], x[1], y, h)}
      onClick={() => setMarked(!marked)}
    >
      {kind === "tick" && marked ? "✓" : ""}
    </button>
  );
}

const Box = ({ x, y, label }: { x: number; y: number; label: string }) => (
  <Mark kind="tick" x={[x, x + 11]} y={y + 2} h={11} label={label} />
);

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

  const date = new Date(l.createdAt);
  const reason = (l.note ?? "").trim().replace(/\s*\n\s*/g, " - ");
  // The الاعتمادات signature row, filled under each printed heading
  const names = (y: number) => (
    <>
      <Field x={[448, 522]} y={y} center>{l.sectorCaptain}</Field>
      <Field x={[328, 402]} y={y} center>{l.unitCaptain}</Field>
      <Field x={[207, 279]} y={y} center>{GENERAL_LEADER}</Field>
      <Field x={[70, 159]} y={y} center>{FATHER_IN_CHARGE}</Field>
    </>
  );

  return (
    <div className="container letter-page" style={{ direction: "rtl" }}>
      <div className="letter-actions">
        <Button type="button" className="Button--success" onClick={() => window.print()}>
          طباعة / حفظ PDF
        </Button>
        <span>
          اضغط على أي مربع عشان تعلّم عليه، أو على أي اختيار بين القوسين عشان تحط عليه دايرة، وتقدر تعدّل الكلام
          المكتوب. العلامات والتعديلات دي للطباعة بس ومش بتتحفظ.
        </span>
      </div>

      <div className="letter" key={l.id}>
        <div className="letter__sheet">
          <img className="letter__form" src={FORMS[l.type]} alt="" />

          {l.type === "termExcuse" && (
            <>
              <Field x={[439, 495]} y={242} center>{weekday(date)}</Field>
              <DateFields date={date} y={242} day={[367, 388]} month={[343, 362]} year={[312, 338]} />
              {l.termEnd && (
                <>
                  <Field x={[210, 266]} y={242} center>{weekday(new Date(l.termEnd))}</Field>
                  <DateFields date={new Date(l.termEnd)} y={242} day={[138, 159]} month={[114, 133]} year={[83, 109]} />
                </>
              )}
              <Box x={531} y={328.6} label="ظروف دراسية" />
              <Box x={531} y={347} label="ظروف مرضية" />
              <Box x={531} y={365.3} label="ظروف عائلية / سفر" />
              <Box x={531} y={383.7} label="أخرى" />
              <Reason text={reason} x={[55, 505]} y={400} step={17.3} lines={2} />
              <Field x={[249, 417]} y={587}>{l.scoutName}</Field>
              <DateFields date={date} y={587} day={[126, 147]} month={[98, 121]} year={[60, 92]} />
            </>
          )}

          {l.type === "warning" && (
            <>
              <DateFields date={date} y={174.8} day={[483, 503]} month={[456, 477]} year={[419, 451]} />
              <Field x={[285, 464]} y={191.6}>{l.scoutName}</Field>
              <Field x={[75, 240]} y={191.6}>{l.sector}</Field>
              <Mark kind="circle" x={[358, 392]} y={242} h={18} label="مجلس شرف" />
              <Mark kind="circle" x={[324, 354.5]} y={242} h={18} label="مجلس إدارة" />
              <Box x={531} y={332.8} label="غياب متكرر بدون إذن" />
              <Box x={272.5} y={332.8} label="عدم الالتزام بالزي الكشفي الكامل" />
              <Box x={531} y={351.2} label="سلوك غير لائق مع الزملاء أو القادة" />
              <Box x={272} y={351.2} label="تقصير في المهام الموكلة" />
              <Reason text={reason} x={[67, 541]} y={367} step={16.9} lines={3} indent={34} />
              <Mark kind="circle" x={[437.5, 486]} y={485.5} h={18} on={l.number === 1} label="إنذار أول" />
              <Mark kind="circle" x={[381, 433]} y={485.5} h={18} on={l.number === 2} label="إنذار ثاني" />
              {names(622)}
            </>
          )}

          {l.type === "expel" && (
            <>
              <DateFields date={date} y={182} day={[483, 503]} month={[456, 477]} year={[419, 451]} />
              <Mark kind="circle" x={[505, 538]} y={230.5} h={18} label="مجلس شرف" />
              <Mark kind="circle" x={[471, 501]} y={230.5} h={18} label="مجلس إدارة" />
              <Field x={[242, 461]} y={299}>{l.scoutName}</Field>
              <Field x={[58, 203]} y={299}>{l.sector}</Field>
              <Reason text={reason} x={[55, 505]} y={362} step={17.25} lines={5} />
              {names(635)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
