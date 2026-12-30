export type Section = { title: string; lines: string[] };

/**
 * Lays out the complaint so the worker's account, quoted documents and the
 * app's own comparison stay visibly apart. Empty sections are left out.
 */
export function layoutDraft(
  heading: string[],
  sections: Section[],
  closing: string,
  n: (v: number) => string,
) {
  return [
    ...heading,
    ...sections
      .map((s) => ({ ...s, lines: s.lines.filter(Boolean) }))
      .filter((s) => s.lines.length)
      .map((s, i) => [`${n(i + 1)}. ${s.title}`, ...s.lines].join("\n")),
    closing,
  ]
    .filter(Boolean)
    .join("\n\n");
}
