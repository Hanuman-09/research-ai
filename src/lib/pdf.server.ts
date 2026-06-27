// PDF parsing and chunking utilities (server-only).
import { extractText, getDocumentProxy } from "unpdf";

export type ParsedPage = { page: number; text: string };

export async function parsePdf(bytes: Uint8Array): Promise<{
  pages: ParsedPage[];
  pageCount: number;
}> {
  const pdf = await getDocumentProxy(bytes);
  const { text, totalPages } = await extractText(pdf, { mergePages: false });
  const arr = (Array.isArray(text) ? text : [String(text)]).map((t, i) => ({
    page: i + 1,
    text: (t ?? "").replace(/\s+/g, " ").trim(),
  }));
  return { pages: arr, pageCount: totalPages };
}

// Semantic-ish chunking: split by paragraphs, then pack into ~1000-char windows
// with ~150-char overlap, preserving the source page number.
export type Chunk = { page: number; content: string };
export function chunkPages(pages: ParsedPage[], maxChars = 1100, overlap = 150): Chunk[] {
  const out: Chunk[] = [];
  for (const { page, text } of pages) {
    if (!text) continue;
    let i = 0;
    while (i < text.length) {
      const end = Math.min(text.length, i + maxChars);
      // Try to break on sentence boundary
      let cut = end;
      if (end < text.length) {
        const slice = text.slice(i, end);
        const lastPeriod = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
        if (lastPeriod > maxChars * 0.6) cut = i + lastPeriod + 1;
      }
      const piece = text.slice(i, cut).trim();
      if (piece.length > 40) out.push({ page, content: piece });
      if (cut >= text.length) break;
      i = Math.max(cut - overlap, i + 1);
    }
  }
  return out;
}

// Lightweight metadata heuristic: first non-empty line of page 1 as title,
// look for "Abstract" section text.
export function guessMetadata(pages: ParsedPage[]): {
  title: string;
  abstract: string | null;
} {
  const first = pages[0]?.text ?? "";
  const lines = first.split(/(?<=[\.!?])\s+/);
  const title = (lines[0] ?? "Untitled paper").slice(0, 200).trim() || "Untitled paper";
  const all = pages
    .slice(0, 2)
    .map((p) => p.text)
    .join(" ");
  const m = all.match(/abstract[\s\-:]+(.{50,1500}?)(?:\s+(?:1\.|introduction|keywords|index terms))/i);
  const abstract = m ? m[1].trim() : null;
  return { title, abstract };
}
