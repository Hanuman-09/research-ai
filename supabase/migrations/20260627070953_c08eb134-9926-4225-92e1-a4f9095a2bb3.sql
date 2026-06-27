
-- Extensions
CREATE EXTENSION IF NOT EXISTS vector;

-- Papers
CREATE TABLE public.papers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  title text NOT NULL,
  authors text,
  year int,
  abstract text,
  page_count int,
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.papers TO authenticated;
GRANT ALL ON public.papers TO service_role;
ALTER TABLE public.papers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own papers" ON public.papers FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX papers_user_idx ON public.papers(user_id, created_at DESC);

-- Chunks with embeddings (1536 dims = openai/text-embedding-3-small)
CREATE TABLE public.paper_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  page int NOT NULL,
  chunk_index int NOT NULL,
  content text NOT NULL,
  embedding vector(1536) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.paper_chunks TO authenticated;
GRANT ALL ON public.paper_chunks TO service_role;
ALTER TABLE public.paper_chunks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own chunks" ON public.paper_chunks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX paper_chunks_paper_idx ON public.paper_chunks(paper_id);
CREATE INDEX paper_chunks_embedding_idx ON public.paper_chunks USING hnsw (embedding vector_cosine_ops);

-- Conversations
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  paper_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own conv" ON public.conversations FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX conversations_user_idx ON public.conversations(user_id, updated_at DESC);

-- Messages
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own msg" ON public.messages FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX messages_conv_idx ON public.messages(conversation_id, created_at);

-- Summaries cache
CREATE TABLE public.summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  paper_id uuid NOT NULL REFERENCES public.papers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  kind text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (paper_id, kind)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.summaries TO authenticated;
GRANT ALL ON public.summaries TO service_role;
ALTER TABLE public.summaries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own sum" ON public.summaries FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Similarity search function (RLS-scoped via user_id)
CREATE OR REPLACE FUNCTION public.match_chunks(
  query_embedding vector(1536),
  match_user_id uuid,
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
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT c.id, c.paper_id, c.page, c.content,
         1 - (c.embedding <=> query_embedding) AS similarity
  FROM public.paper_chunks c
  WHERE c.user_id = match_user_id
    AND (paper_filter IS NULL OR c.paper_id = ANY(paper_filter))
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Storage policies: each user owns a folder named by their uid
CREATE POLICY "users read own paper files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'papers' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "users upload own paper files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'papers' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "users delete own paper files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'papers' AND (storage.foldername(name))[1] = auth.uid()::text);
