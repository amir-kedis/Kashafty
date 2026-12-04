import React from "react";
// In mixed sectors (e.g. الجوالة، اعداد قادة) list boys first, then girls,
// each by name, with a heading per group. Single-gender lists keep one group.
const ORDER: Record<string, number> = { male: 0, female: 1 };
const TITLE: Record<string, string> = { male: "الولاد", female: "البنات" };

export function sortBoysFirst<T extends { gender?: string | null; name?: string }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      (ORDER[a.gender ?? ""] ?? 2) - (ORDER[b.gender ?? ""] ?? 2) ||
      String(a.name ?? "").localeCompare(String(b.name ?? ""), "ar"),
  );
}

export function isMixed(list: { gender?: string | null }[]): boolean {
  return list.some((s) => s.gender === "male") && list.some((s) => s.gender === "female");
}

// Heading to show before item i of an already-sorted list, or null
export function groupTitleAt(list: { gender?: string | null }[], i: number): string | null {
  if (!isMixed(list)) return null;
  const g = list[i]?.gender ?? "";
  if (i > 0 && (list[i - 1]?.gender ?? "") === g) return null;
  return TITLE[g] || "غير محدد";
}

// Sorts boys first and renders each item, inserting a group heading where the
// gender changes (only in mixed lists). `heading` lets tables use a <tr>.
export function withGenderHeadings<T extends { gender?: string | null; name?: string }>(
  list: T[],
  render: (item: T, index: number) => React.ReactNode,
  heading: (title: string, key: string) => React.ReactNode = (title, key) => (
    <h6 key={key} style={{ margin: "1rem 0 0.4rem", color: "#a78bfa" }}>
      {title}
    </h6>
  ),
): React.ReactNode[] {
  const sorted = sortBoysFirst(list);
  const out: React.ReactNode[] = [];
  sorted.forEach((item, i) => {
    const title = groupTitleAt(sorted, i);
    if (title) out.push(heading(title, `gender-heading-${title}-${i}`));
    out.push(render(item, i));
  });
  return out;
}
