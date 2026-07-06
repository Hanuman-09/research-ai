import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listConversations,
  createConversation,
  getMessages,
  sendMessage,
  deleteConversation,
  type Citation,
} from "@/lib/chat.functions";
import { listPapers } from "@/lib/papers.functions";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Loader2, Plus, Send, Trash2, MessageSquare } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/app/chat")({
  head: () => ({ meta: [{ title: "Chat · ResearchAI" }] }),
  component: Chat,
});

function Chat() {
  const qc = useQueryClient();
  const listConvFn = useServerFn(listConversations);
  const createConvFn = useServerFn(createConversation);
  const deleteConvFn = useServerFn(deleteConversation);
  const getMsgsFn = useServerFn(getMessages);
  const sendFn = useServerFn(sendMessage);
  const listPapersFn = useServerFn(listPapers);

  const { data: convs } = useQuery({ queryKey: ["convs"], queryFn: () => listConvFn() });
  const { data: papers } = useQuery({ queryKey: ["papers"], queryFn: () => listPapersFn() });

  const [activeId, setActiveId] = useState<string | null>(null);
  useEffect(() => {
    if (!activeId && convs && convs.length > 0) setActiveId(convs[0].id);
  }, [convs, activeId]);

  const { data: messages } = useQuery({
    queryKey: ["messages", activeId],
    queryFn: () => getMsgsFn({ data: { conversation_id: activeId! } }),
    enabled: !!activeId,
  });

  const [showNewDialog, setShowNewDialog] = useState(false);
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);

  const create = useMutation({
    mutationFn: () =>
      createConvFn({
        data: {
          title:
            selectedPaperIds.length === 0
              ? "New chat"
              : `Chat (${selectedPaperIds.length} ${selectedPaperIds.length === 1 ? "paper" : "papers"})`,
          paper_ids: selectedPaperIds,
        },
      }),
    onSuccess: (r) => {
      setActiveId(r.id);
      setShowNewDialog(false);
      setSelectedPaperIds([]);
      qc.invalidateQueries({ queryKey: ["convs"] });
    },
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteConvFn({ data: { id } }),
    onSuccess: () => {
      setActiveId(null);
      qc.invalidateQueries({ queryKey: ["convs"] });
    },
  });

  const [draft, setDraft] = useState("");
  const send = useMutation({
    mutationFn: async (content: string) => {
      const r = await sendFn({ data: { conversation_id: activeId!, content } });
      return r;
    },
    onMutate: async (content) => {
      const prev = qc.getQueryData<unknown[]>(["messages", activeId]);
      qc.setQueryData(["messages", activeId], [
        ...(Array.isArray(prev) ? prev : []),
        { id: "temp-u", role: "user", content, citations: [], created_at: new Date().toISOString() },
      ]);
      setDraft("");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["messages", activeId] });
      qc.invalidateQueries({ queryKey: ["convs"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Send failed");
      qc.invalidateQueries({ queryKey: ["messages", activeId] });
    },
  });

  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, send.isPending]);

  const activeConv = convs?.find((c) => c.id === activeId);

  return (
    <div className="h-screen grid grid-cols-[260px_1fr]">
      {/* Conversation sidebar */}
      <div className="border-r border-border bg-card flex flex-col">
        <div className="p-3">
          <button
            onClick={() => setShowNewDialog(true)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground py-2 text-sm font-medium hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> New chat
          </button>
        </div>
        <div className="flex-1 overflow-auto px-2 pb-3 space-y-1">
          {(convs ?? []).map((c) => (
            <div
              key={c.id}
              className={
                "group flex items-center justify-between rounded-md px-2 py-2 text-sm cursor-pointer " +
                (activeId === c.id ? "bg-secondary" : "hover:bg-secondary/60")
              }
              onClick={() => setActiveId(c.id)}
            >
              <div className="truncate flex-1">{c.title}</div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm("Delete chat?")) del.mutate(c.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {(convs?.length ?? 0) === 0 && (
            <p className="text-xs text-muted-foreground px-2 py-4">No chats yet.</p>
          )}
        </div>
      </div>

      {/* Main */}
      <div className="flex flex-col min-w-0">
        {activeId ? (
          <>
            <header className="border-b border-border px-6 py-4">
              <h2 className="serif text-lg font-medium truncate">{activeConv?.title}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {activeConv?.paper_ids?.length
                  ? `Scoped to ${activeConv.paper_ids.length} paper(s)`
                  : "Searching across all papers"}
              </p>
            </header>

            <div className="flex-1 overflow-auto px-6 py-6 space-y-6">
              {(messages ?? []).map((m) => (
                <Message key={m.id} msg={m as MessageRow} />
              ))}
              {send.isPending && (
                <div className="text-muted-foreground text-sm inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Thinking…
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) send.mutate(draft.trim());
              }}
              className="border-t border-border p-4 flex gap-2"
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (draft.trim()) send.mutate(draft.trim());
                  }
                }}
                placeholder="Ask your library a question…"
                rows={2}
                className="flex-1 resize-none rounded-md border border-input bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <button
                type="submit"
                disabled={send.isPending || !draft.trim()}
                className="rounded-md bg-primary text-primary-foreground px-4 self-stretch inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 grid place-items-center text-center px-8">
            <div>
              <MessageSquare className="h-8 w-8 text-accent mx-auto" />
              <h2 className="serif text-2xl mt-3">Start a new conversation</h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Ask questions across your library or scope to specific papers for tighter answers.
              </p>
              <button
                onClick={() => setShowNewDialog(true)}
                className="mt-5 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium"
              >
                New chat
              </button>
            </div>
          </div>
        )}
      </div>

      {showNewDialog && (
        <div
          className="fixed inset-0 bg-black/40 z-50 grid place-items-center p-4"
          onClick={() => setShowNewDialog(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card border border-border rounded-xl w-full max-w-md p-5"
          >
            <h3 className="serif text-lg font-medium">New chat</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Optionally scope to specific papers. Skip to search across everything.
            </p>
            <div className="mt-4 max-h-72 overflow-auto border border-border rounded-md divide-y divide-border">
              {(papers ?? [])
                .filter((p) => p.status === "ready")
                .map((p) => (
                  <label
                    key={p.id}
                    className="flex items-start gap-3 p-3 text-sm hover:bg-secondary/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPaperIds.includes(p.id)}
                      onChange={(e) =>
                        setSelectedPaperIds(
                          e.target.checked
                            ? [...selectedPaperIds, p.id]
                            : selectedPaperIds.filter((x) => x !== p.id),
                        )
                      }
                      className="mt-1"
                    />
                    <span className="line-clamp-2">{p.title}</span>
                  </label>
                ))}
              {(papers ?? []).filter((p) => p.status === "ready").length === 0 && (
                <p className="text-xs text-muted-foreground p-4">
                  No ready papers yet. Upload one from the library first.
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowNewDialog(false)}
                className="rounded-md border border-border px-3 py-1.5 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() => create.mutate()}
                disabled={create.isPending}
                className="rounded-md bg-primary text-primary-foreground px-3 py-1.5 text-sm"
              >
                {create.isPending ? "Creating…" : "Create chat"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type MessageRow = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations: Citation[] | null;
  created_at: string;
};

function Message({ msg }: { msg: MessageRow }) {
  const cites = Array.isArray(msg.citations) ? msg.citations : [];
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-2xl text-sm whitespace-pre-wrap">
          {msg.content}
        </div>
      </div>
    );
  }
  return (
    <div className="max-w-3xl">
      <div className="rounded-2xl rounded-tl-sm bg-card border border-border px-5 py-4">
        <article className="prose-paper text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
        </article>
        {cites.length > 0 && (
          <div className="mt-4 pt-3 border-t border-border">
            <p className="text-xs font-medium text-muted-foreground mb-2">Sources</p>
            <ol className="space-y-1.5 text-xs">
              {cites.map((c, i) => (
                <li key={i} className="text-muted-foreground">
                  <span className="text-foreground font-medium">[{i + 1}]</span>{" "}
                  <span className="text-foreground">{c.paper_title}</span>
                  <span> · p.{c.page}</span>
                  <span className="block pl-5 italic mt-0.5 line-clamp-2">{c.snippet}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
