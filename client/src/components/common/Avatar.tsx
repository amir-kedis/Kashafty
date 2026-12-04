import { useEffect, useState } from "react";
import type { PhotoKind } from "../../redux/slices/photoApiSlice";

const baseUrl = import.meta.env.VITE_API_URL as string;

// Photos need the login token, which an <img src> can't send, so fetch them and
// keep one object URL per photo version for the whole session.
const cache = new Map<string, Promise<string | null>>();

function loadPhoto(kind: PhotoKind, id: number, version: string): Promise<string | null> {
  const key = `${kind}/${id}?v=${encodeURIComponent(version)}`;
  let p = cache.get(key);
  if (!p) {
    const token = localStorage.getItem("token");
    p = fetch(`${baseUrl}/api/photo/${key}`, {
      credentials: "include",
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? URL.createObjectURL(b) : null))
      .catch(() => null);
    p.then((url) => { if (!url) cache.delete(key); });
    cache.set(key, p);
  }
  return p;
}

type Props = {
  kind: PhotoKind;
  id: number;
  /** photoUpdatedAt from the API; empty means no photo. */
  version?: string | Date | null;
  name?: string;
  size?: number;
  onClick?: () => void;
};

const Avatar = ({ kind, id, version, name = "", size = 34, onClick }: Props) => {
  const v = version ? String(version) : "";
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSrc(null);
    if (v && id) loadPhoto(kind, id, v).then((url) => alive && setSrc(url));
    return () => { alive = false; };
  }, [kind, id, v]);

  const style: React.CSSProperties = {
    width: size,
    height: size,
    minWidth: size,
    borderRadius: "50%",
    overflow: "hidden",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#3b2a5c",
    color: "#e9ddff",
    fontSize: size * 0.42,
    fontWeight: 600,
    border: "1px solid rgba(167,139,250,.35)",
    cursor: onClick ? "pointer" : undefined,
    flexShrink: 0,
  };

  return (
    <span style={style} onClick={onClick} title={name} aria-label={name}>
      {src ? (
        <img src={src} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        name.trim().charAt(0)
      )}
    </span>
  );
};

export default Avatar;
