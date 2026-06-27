// Client-safe citation formatters (APA, IEEE, BibTeX).
export type CitationInput = {
  id: string;
  title: string;
  authors?: string | null;
  year?: number | null;
};

function authorList(authors?: string | null): string[] {
  if (!authors) return [];
  return authors
    .split(/[;,\n]| and /i)
    .map((a) => a.trim())
    .filter(Boolean);
}

export function toAPA(p: CitationInput): string {
  const authors = authorList(p.authors);
  const a = authors.length
    ? authors.length > 1
      ? authors.slice(0, -1).join(", ") + ", & " + authors[authors.length - 1]
      : authors[0]
    : "Unknown Author";
  const year = p.year ?? "n.d.";
  return `${a} (${year}). ${p.title}.`;
}

export function toIEEE(p: CitationInput, index = 1): string {
  const authors = authorList(p.authors);
  const a = authors.length ? authors.join(", ") : "Unknown";
  const year = p.year ?? "n.d.";
  return `[${index}] ${a}, "${p.title}," ${year}.`;
}

export function toBibTeX(p: CitationInput): string {
  const first = (authorList(p.authors)[0] ?? "unknown").split(/\s+/).pop() ?? "unknown";
  const key = `${first.toLowerCase()}${p.year ?? ""}${p.id.slice(0, 4)}`;
  const a = authorList(p.authors).join(" and ") || "Unknown Author";
  return `@article{${key},
  title   = {${p.title}},
  author  = {${a}},
  year    = {${p.year ?? ""}}
}`;
}

export function downloadText(filename: string, text: string, mime = "text/plain") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
