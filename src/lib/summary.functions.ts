import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const KIND = z.enum(["summary", "key_findings", "methods", "gaps"]);

export const summarizePaper = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      paper_id: z.string().uuid(),
      kind: KIND.default("summary"),
      refresh: z.boolean().default(false),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase } = context;

    if (!data.refresh) {
      const { data: existing } = await supabase
        .from("summaries")
        .select("content")
        .eq("paper_id", data.paper_id)
        .eq("kind", data.kind)
        .maybeSingle();
      if (existing?.content) return { content: existing.content, cached: true };
    }

    const { data: paper } = await supabase
      .from("papers")
      .select("title,authors,year")
      .eq("id", data.paper_id)
      .single();

    const { data: chunks } = await supabase
      .from("paper_chunks")
      .select("page,content")
      .eq("paper_id", data.paper_id)
      .order("chunk_index", { ascending: true })
      .limit(60);

    const corpus = (chunks ?? [])
      .map((c) => `(p.${c.page}) ${c.content}`)
      .join("\n\n")
      .slice(0, 60000);

    const prompts: Record<z.infer<typeof KIND>, string> = {
      summary:
        "Write a structured executive summary in markdown: Background, Methods, Results, Conclusions. Include inline (p.N) page references.",
      key_findings:
        "List the 5-8 most important findings as a markdown bullet list, each with an inline (p.N) page reference.",
      methods:
        "Summarize the methodology: study design, data, techniques, evaluation. Markdown, with (p.N) references.",
      gaps:
        "Identify research gaps, limitations, and promising directions for future work raised by or implied in this paper. Markdown, with (p.N) references where applicable.",
    };

    const { chatComplete } = await import("./ai.server");
    const answer = await chatComplete([
      {
        role: "system",
        content:
          "You are an expert research analyst. Use ONLY the provided paper text. Be precise and cite page numbers like (p.12).",
      },
      {
        role: "user",
        content: `Paper: "${paper?.title ?? "Untitled"}"\n\n${prompts[data.kind]}\n\nPAPER TEXT:\n${corpus}`,
      },
    ]);

    await supabase
      .from("summaries")
      .upsert(
        {
          paper_id: data.paper_id,
          user_id: context.userId,
          kind: data.kind,
          content: answer,
        },
        { onConflict: "paper_id,kind" },
      );

    return { content: answer, cached: false };
  });

export const updatePaperMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1).max(300).optional(),
      authors: z.string().max(500).optional(),
      year: z.number().int().min(1800).max(2100).nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { id, ...rest } = data;
    const { error } = await context.supabase.from("papers").update(rest).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
