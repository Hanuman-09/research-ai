import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { listPapers, processPaper, deletePaper } from "@/lib/papers.functions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Loader2, Upload, Trash2, AlertCircle, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/")({
  head: () => ({ meta: [{ title: "Library · ResearchAI" }] }),
  component: Library,
});

function Library() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listFn = useServerFn(listPapers);
  const processFn = useServerFn(processPaper);
  const deleteFn = useServerFn(deletePaper);

  const { data: papers, isLoading } = useQuery({
    queryKey: ["papers"],
    queryFn: () => listFn(),
    refetchInterval: (q) =>
      (q.state.data ?? []).some((p) => p.status === "processing") ? 3000 : false,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    if (file.type !== "application/pdf") {
      toast.error("Please upload a PDF.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Max file size is 25 MB.");
      return;
    }
    setUploading(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const key = `${u.user.id}/${crypto.randomUUID()}.pdf`;
      const up = await supabase.storage.from("papers").upload(key, file, {
        contentType: "application/pdf",
      });
      if (up.error) throw up.error;
      toast.message("Processing paper…", { description: "Parsing, chunking, and embedding." });
      await processFn({ data: { storage_path: key, original_name: file.name } });
      toast.success("Paper added to your library.");
      qc.invalidateQueries({ queryKey: ["papers"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Removed.");
      qc.invalidateQueries({ queryKey: ["papers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Delete failed"),
  });

  return (
    <div className="p-8 md:p-10 max-w-6xl">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="serif text-3xl font-semibold">Your library</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {papers?.length ?? 0} {papers?.length === 1 ? "paper" : "papers"} indexed and ready
            to chat.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => navigate({ to: "/app/chat" })}
            className="rounded-md border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-secondary"
          >
            Open chat
          </button>
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 inline-flex items-center gap-2 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload PDF
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </div>
      </div>

      <div className="mt-10">
        {isLoading ? (
          <div className="text-muted-foreground text-sm">Loading…</div>
        ) : (papers?.length ?? 0) === 0 ? (
          <EmptyState onUpload={() => inputRef.current?.click()} />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {papers!.map((p) => (
              <article
                key={p.id}
                className="rounded-xl border border-border bg-card p-5 flex flex-col gap-3 hover:shadow-sm transition-shadow"
              >
                <div className="flex items-start justify-between gap-3">
                  <FileText className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                  <StatusBadge status={p.status} />
                </div>
                <Link
                  to="/app/papers/$id"
                  params={{ id: p.id }}
                  className="serif text-lg leading-snug font-medium line-clamp-3 hover:underline"
                >
                  {p.title}
                </Link>
                <div className="text-xs text-muted-foreground">
                  {p.authors ? p.authors.slice(0, 80) : "Unknown author"}
                  {p.year ? ` · ${p.year}` : ""}
                  {p.page_count ? ` · ${p.page_count}p` : ""}
                </div>
                {p.status === "error" && p.error && (
                  <p className="text-xs text-destructive line-clamp-2">{p.error}</p>
                )}
                <div className="mt-auto flex justify-between pt-2 text-xs">
                  <Link
                    to="/app/papers/$id"
                    params={{ id: p.id }}
                    className="text-primary hover:underline"
                  >
                    Open →
                  </Link>
                  <button
                    onClick={() => confirm("Delete this paper?") && del.mutate(p.id)}
                    className="text-muted-foreground hover:text-destructive inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "ready")
    return (
      <span className="inline-flex items-center gap-1 text-xs rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
        <CheckCircle2 className="h-3 w-3 text-accent" /> Ready
      </span>
    );
  if (status === "error")
    return (
      <span className="inline-flex items-center gap-1 text-xs rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
        <AlertCircle className="h-3 w-3" /> Error
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-xs rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
      <Loader2 className="h-3 w-3 animate-spin" /> Processing
    </span>
  );
}

function EmptyState({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
      <div className="mx-auto h-12 w-12 grid place-items-center rounded-full bg-secondary mb-4">
        <Upload className="h-5 w-5 text-accent" />
      </div>
      <h3 className="serif text-xl font-medium">Upload your first paper</h3>
      <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
        Drop a PDF and ResearchAI will parse, chunk, and embed it for citation-grounded chat.
      </p>
      <button
        onClick={onUpload}
        className="mt-5 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90"
      >
        Choose PDF
      </button>
    </div>
  );
}
