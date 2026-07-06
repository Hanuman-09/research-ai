import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPaper } from "@/lib/papers.functions";
import { summarizePaper, updatePaperMeta } from "@/lib/summary.functions";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { toAPA, toIEEE, toBibTeX, downloadText } from "@/lib/citations";
import { ChevronLeft, Copy, Download, Loader2, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/papers/$id")({
  head: () => ({ meta: [{ title: "Paper · ResearchAI" }] }),
  component: PaperPage,
});

const TABS = [
  { kind: "summary", label: "Summary" },
  { kind: "key_findings", label: "Key findings" },
  { kind: "methods", label: "Methods" },
  { kind: "gaps", label: "Research gaps" },
] as const;

function PaperPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const getFn = useServerFn(getPaper);
  const sumFn = useServerFn(summarizePaper);
  const metaFn = useServerFn(updatePaperMeta);

  const { data: paper, isLoading } = useQuery({
    queryKey: ["paper", id],
    queryFn: () => getFn({ data: { id } }),
  });

  const [tab, setTab] = useState<(typeof TABS)[number]["kind"]>("summary");

  const sum = useQuery({
    queryKey: ["summary", id, tab],
    queryFn: () => sumFn({ data: { paper_id: id, kind: tab, refresh: false } }),
    enabled: paper?.status === "ready",
  });

  const refresh = useMutation({
    mutationFn: () => sumFn({ data: { paper_id: id, kind: tab, refresh: true } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["summary", id, tab] }),
  });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: "", authors: "", year: "" });

  function openEdit() {
    setForm({
      title: paper?.title ?? "",
      authors: paper?.authors ?? "",
      year: paper?.year ? String(paper.year) : "",
    });
    setEditing(true);
  }

  const save = useMutation({
    mutationFn: () =>
      metaFn({
        data: {
          id,
          title: form.title || undefined,
          authors: form.authors || undefined,
          year: form.year ? Number(form.year) : null,
        },
      }),
    onSuccess: () => {
      toast.success("Saved.");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["paper", id] });
      qc.invalidateQueries({ queryKey: ["papers"] });
    },
  });

  if (isLoading || !paper) {
    return (
      <div className="p-10 text-muted-foreground inline-flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading paper…
      </div>
    );
  }

  return (
    <div className="p-8 md:p-10 max-w-5xl">
      <Link to="/app" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ChevronLeft className="h-4 w-4" /> Library
      </Link>

      <div className="mt-4 flex items-start justify-between gap-6 flex-wrap">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="space-y-2">
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-lg serif"
              />
              <input
                value={form.authors}
                onChange={(e) => setForm({ ...form, authors: e.target.value })}
                placeholder="Authors (separate with ; or ,)"
                className="w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm"
              />
              <input
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                placeholder="Year"
                inputMode="numeric"
                className="w-32 rounded-md border border-input bg-card px-3 py-1.5 text-sm"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => save.mutate()}
                  disabled={save.isPending}
                  className="rounded-md bg-primary text-primary-foreground px-3 py-1.5 text-sm"
                >
                  Save
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="rounded-md border border-border px-3 py-1.5 text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="serif text-3xl font-semibold leading-tight">{paper.title}</h1>
              <p className="text-sm text-muted-foreground mt-2">
                {paper.authors ?? "Unknown author"} {paper.year ? `· ${paper.year}` : ""}{" "}
                {paper.page_count ? `· ${paper.page_count} pages` : ""}
              </p>
              <button
                onClick={openEdit}
                className="text-xs text-primary hover:underline mt-1"
              >
                Edit metadata
              </button>
            </>
          )}

          {paper.abstract && (
            <p className="mt-5 text-sm text-muted-foreground leading-relaxed border-l-2 border-accent/60 pl-4 italic">
              {paper.abstract}
            </p>
          )}
        </div>

        <CitationCard paper={paper} />
      </div>

      <div className="mt-10 border-b border-border flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.kind}
            onClick={() => setTab(t.kind)}
            className={
              "px-4 py-2 text-sm border-b-2 -mb-px transition-colors " +
              (tab === t.kind
                ? "border-accent text-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto py-1">
          <button
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1"
          >
            <RefreshCw className={"h-3.5 w-3.5 " + (refresh.isPending ? "animate-spin" : "")} />
            Regenerate
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border bg-card p-6 min-h-[200px]">
        {paper.status !== "ready" ? (
          <p className="text-sm text-muted-foreground">
            {paper.status === "processing"
              ? "Paper still processing…"
              : paper.status === "error"
                ? `Error: ${paper.error ?? "unknown"}`
                : "Not ready."}
          </p>
        ) : sum.isLoading || refresh.isPending ? (
          <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Generating…
          </div>
        ) : sum.data ? (
          <article className="prose-paper max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{sum.data.content}</ReactMarkdown>
          </article>
        ) : (
          <p className="text-sm text-muted-foreground">No content.</p>
        )}
      </div>
    </div>
  );
}

function CitationCard({
  paper,
}: {
  paper: { id: string; title: string; authors: string | null; year: number | null };
}) {
  const [fmt, setFmt] = useState<"apa" | "ieee" | "bibtex">("apa");
  const text =
    fmt === "apa" ? toAPA(paper) : fmt === "ieee" ? toIEEE(paper) : toBibTeX(paper);

  return (
    <div className="w-full md:w-96 shrink-0 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Cite this paper</h3>
        <div className="flex gap-1 text-xs">
          {(["apa", "ieee", "bibtex"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFmt(f)}
              className={
                "px-2 py-1 rounded-md " +
                (fmt === f ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-secondary/60")
              }
            >
              {f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <pre className="mt-3 whitespace-pre-wrap text-xs bg-muted rounded-md p-3 font-mono leading-relaxed max-h-44 overflow-auto">
        {text}
      </pre>
      <div className="mt-3 flex gap-2">
        <button
          onClick={() => {
            navigator.clipboard.writeText(text);
            toast.success("Copied");
          }}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-secondary"
        >
          <Copy className="h-3.5 w-3.5" /> Copy
        </button>
        <button
          onClick={() =>
            downloadText(
              `${paper.title.slice(0, 40)}.${fmt === "bibtex" ? "bib" : "txt"}`,
              text,
            )
          }
          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-secondary"
        >
          <Download className="h-3.5 w-3.5" /> Download
        </button>
      </div>
    </div>
  );
}
