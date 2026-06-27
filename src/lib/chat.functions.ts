import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Citation = {
  paper_id: string;
  paper_title: string;
  page: number;
  snippet: string;
};

export const listConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("conversations")
      .select("id,title,paper_ids,updated_at")
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ conversation_id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: msgs, error } = await context.supabase
      .from("messages")
      .select("id,role,content,citations,created_at")
      .eq("conversation_id", data.conversation_id)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return msgs ?? [];
  });

export const createConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      title: z.string().min(1).max(120).default("New chat"),
      paper_ids: z.array(z.string().uuid()).default([]),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase
      .from("conversations")
      .insert({ user_id: context.userId, title: data.title, paper_ids: data.paper_ids })
      .select("id")
      .single();
    if (error || !row) throw new Error(error?.message ?? "Insert failed");
    return { id: row.id };
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("conversations").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      conversation_id: z.string().uuid(),
      content: z.string().min(1).max(4000),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;

    // Load conv
    const { data: conv, error: convErr } = await supabase
      .from("conversations")
      .select("paper_ids,title")
      .eq("id", data.conversation_id)
      .single();
    if (convErr || !conv) throw new Error("Conversation not found");

    // Insert user message
    await supabase.from("messages").insert({
      conversation_id: data.conversation_id,
      user_id: userId,
      role: "user",
      content: data.content,
    });

    // Retrieve relevant chunks
    const { embed, chatComplete } = await import("./ai.server");
    const [qvec] = await embed(data.content);
    const paperFilter = (conv.paper_ids?.length ?? 0) > 0 ? conv.paper_ids : undefined;
    const { data: matches, error: matchErr } = await supabase.rpc("match_chunks", {
      query_embedding: `[${qvec.join(",")}]` as unknown as string,
      paper_filter: paperFilter as string[] | undefined,
      match_count: 8,
    });
    if (matchErr) throw new Error(matchErr.message);

    const chunkRows = (matches ?? []) as { id: string; paper_id: string; page: number; content: string }[];
    // Hydrate paper titles
    const paperIds = Array.from(new Set(chunkRows.map((c) => c.paper_id)));
    const { data: papers } = await supabase
      .from("papers")
      .select("id,title")
      .in("id", paperIds.length > 0 ? paperIds : ["00000000-0000-0000-0000-000000000000"]);
    const titleById = new Map((papers ?? []).map((p) => [p.id, p.title]));

    const citations: Citation[] = chunkRows.map((c) => ({
      paper_id: c.paper_id,
      paper_title: titleById.get(c.paper_id) ?? "Untitled",
      page: c.page,
      snippet: c.content.slice(0, 240),
    }));

    // Load recent history
    const { data: history } = await supabase
      .from("messages")
      .select("role,content")
      .eq("conversation_id", data.conversation_id)
      .order("created_at", { ascending: true })
      .limit(20);

    const context_block = chunkRows
      .map(
        (c, i) =>
          `[${i + 1}] (Paper: "${titleById.get(c.paper_id) ?? "?"}", p.${c.page})\n${c.content}`,
      )
      .join("\n\n");

    const system = `You are a research assistant for academic papers. Answer using ONLY the provided context. Cite sources inline as [n] matching the numbered context items. If the context does not contain the answer, say so clearly. Be concise, accurate, and structured using markdown.

CONTEXT:
${context_block || "(no relevant passages found)"}`;

    const messages = [
      { role: "system" as const, content: system },
      ...((history ?? []) as { role: "user" | "assistant" | "system"; content: string }[]),
    ];

    const answer = await chatComplete(messages);

    // Persist assistant message
    const { data: asst, error: aerr } = await supabase
      .from("messages")
      .insert({
        conversation_id: data.conversation_id,
        user_id: userId,
        role: "assistant",
        content: answer,
        citations: citations as unknown as never,
      })
      .select("id,role,content,citations,created_at")
      .single();
    if (aerr) throw new Error(aerr.message);

    await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", data.conversation_id);

    return asst;
  });
