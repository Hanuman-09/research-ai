CREATE OR REPLACE FUNCTION public.match_chunks(query_embedding extensions.vector, paper_filter uuid[] DEFAULT NULL::uuid[], match_count integer DEFAULT 8)
 RETURNS TABLE(id uuid, paper_id uuid, page integer, content text, similarity double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  SELECT c.id, c.paper_id, c.page, c.content,
         1 - (c.embedding OPERATOR(extensions.<=>) query_embedding) AS similarity
  FROM public.paper_chunks c
  WHERE (paper_filter IS NULL OR c.paper_id = ANY(paper_filter))
  ORDER BY c.embedding OPERATOR(extensions.<=>) query_embedding
  LIMIT match_count;
$function$;