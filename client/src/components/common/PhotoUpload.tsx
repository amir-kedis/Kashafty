import { useRef, useState } from "react";
import { toast } from "react-toastify";
import Avatar from "./Avatar";
import { PhotoKind, useDeletePhotoMutation, useSetPhotoMutation } from "../../redux/slices/photoApiSlice";

const SIDE = 360; // stored photos are SIDE×SIDE JPEGs

// Crop the middle square of the picture and shrink it, so uploads stay small
// even straight from a phone camera.
async function toSquareJpeg(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, SIDE, SIDE);
    let q = 0.85;
    let data = canvas.toDataURL("image/jpeg", q);
    while (data.length > 150_000 && q > 0.4) {
      q -= 0.15;
      data = canvas.toDataURL("image/jpeg", q);
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Props = {
  kind: PhotoKind;
  id: number;
  version?: string | Date | null;
  name?: string;
  canEdit?: boolean;
};

const PhotoUpload = ({ kind, id, version, name, canEdit = true }: Props) => {
  const input = useRef<HTMLInputElement>(null);
  const [setPhoto, { isLoading: saving }] = useSetPhotoMutation();
  const [deletePhoto, { isLoading: deleting }] = useDeletePhotoMutation();
  const busy = saving || deleting;

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const image = await toSquareJpeg(file);
      await setPhoto({ kind, id, image }).unwrap();
      toast.success("تم حفظ الصورة");
    } catch (e: any) {
      toast.error(e?.data?.arabicMessage || "تعذر رفع الصورة، جرّب صورة تانية");
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  const onDelete = async () => {
    if (!window.confirm("حذف الصورة؟")) return;
    try {
      await deletePhoto({ kind, id }).unwrap();
      toast.success("تم حذف الصورة");
    } catch (e: any) {
      toast.error(e?.data?.arabicMessage || "تعذر حذف الصورة");
    }
  };

  const btn: React.CSSProperties = {
    background: "transparent",
    color: "#c4b5fd",
    border: "1px solid rgba(167,139,250,.5)",
    borderRadius: 8,
    padding: "4px 12px",
    cursor: busy ? "wait" : "pointer",
    fontSize: 14,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, margin: "0.5rem 0 1rem" }}>
      <Avatar kind={kind} id={id} version={version} name={name} size={120} />
      {canEdit && (
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={btn} disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "جاري الحفظ..." : version ? "تغيير الصورة" : "رفع صورة"}
          </button>
          {version && (
            <button type="button" style={{ ...btn, color: "#fca5a5", borderColor: "rgba(252,165,165,.5)" }} disabled={busy} onClick={onDelete}>
              حذف
            </button>
          )}
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      )}
    </div>
  );
};

export default PhotoUpload;
