import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listPapers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("papers")
      .select("id,title,authors,year,page_count,status,error,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getPaper = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: paper, error } = await context.supabase
      .from("papers")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    return paper;
  });

export const deletePaper = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: paper } = await context.supabase
      .from("papers")
      .select("storage_path")
      .eq("id", data.id)
      .single();
    if (paper?.storage_path) {
      await context.supabase.storage.from("papers").remove([paper.storage_path]);
    }
    const { error } = await context.supabase.from("papers").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Kick off processing: parse PDF, chunk, embed, store.
export const processPaper = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      storage_path: z.string().min(1),
      original_name: z.string().min(1),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;

    // Insert paper row in pending state
    const { data: inserted, error: insErr } = await supabase
      .from("papers")
      .insert({
        user_id: userId,
        title: data.original_name.replace(/\.pdf$/i, ""),
        storage_path: data.storage_path,
        status: "processing",
      })
      .select("id")
      .single();
    if (insErr || !inserted) throw new Error(insErr?.message ?? "Insert failed");
    const paperId = inserted.id;

    try {
      // Download from storage
      const dl = await supabase.storage.from("papers").download(data.storage_path);
      if (dl.error || !dl.data) throw new Error(dl.error?.message ?? "Download failed");
      const bytes = new Uint8Array(await dl.data.arrayBuffer());

      const { parsePdf, chunkPages, guessMetadata } = await import("./pdf.server");
      const { pages, pageCount } = await parsePdf(bytes);
      const meta = guessMetadata(pages);
      const chunks = chunkPages(pages);
      if (chunks.length === 0) throw new Error("No text extracted from PDF");

      // Embed in batches of 32
      const { embed } = await import("./ai.server");
      const batchSize = 32;
      const rows: {
        paper_id: string;
        user_id: string;
        page: number;
        chunk_index: number;
        content: string;
        embedding: string;
      }[] = [];
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize);
        const vectors = await embed(batch.map((c) => c.content));
        batch.forEach((c, idx) => {
          rows.push({
            paper_id: paperId,
            user_id: userId,
            page: c.page,
            chunk_index: i + idx,
            content: c.content,
            embedding: `[${vectors[idx].join(",")}]`,
          });
        });
      }

      // Insert chunks
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from("paper_chunks").insert(rows.slice(i, i + 200));
        if (error) throw new Error(error.message);
      }

      await supabase
        .from("papers")
        .update({
          title: meta.title.slice(0, 200) || data.original_name,
          abstract: meta.abstract,
          page_count: pageCount,
          status: "ready",
          updated_at: new Date().toISOString(),
        })
        .eq("id", paperId);

      return { id: paperId, status: "ready", page_count: pageCount };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Processing failed";
      await supabase
        .from("papers")
        .update({ status: "error", error: msg.slice(0, 500) })
        .eq("id", paperId);
      throw new Error(msg);
    }
  });
