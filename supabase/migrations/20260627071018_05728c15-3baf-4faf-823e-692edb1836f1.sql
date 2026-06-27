
DROP FUNCTION IF EXISTS public.match_chunks(vector, uuid, uuid[], int);

CREATE OR REPLACE FUNCTION public.match_chunks(
  query_embedding vector(1536),
  paper_filter uuid[] DEFAULT NULL,
  match_count int DEFAULT 8
)
RETURNS TABLE (
  id uuid,
  paper_id uuid,
  page int,
  content text,
  similarity float
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT c.id, c.paper_id, c.page, c.content,
         1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.paper_chunks c
  WHERE (paper_filter IS NULL OR c.paper_id = ANY(paper_filter))
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

REVOKE ALL ON FUNCTION public.match_chunks(vector, uuid[], int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_chunks(vector, uuid[], int) TO authenticated, service_role;

-- Move vector ext out of public
CREATE SCHEMA IF NOT EXISTS extensions;
ALTER EXTENSION vector SET SCHEMA extensions;
