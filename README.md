# ResearchAI — Local Setup

AI-powered research paper assistant. Upload PDFs, get AI summaries, and chat across your library with citations.

## Run it locally in 5 minutes

You need:
- [Node.js 20+](https://nodejs.org) and [Bun](https://bun.sh) (`curl -fsSL https://bun.sh/install | bash`)
- An [OpenAI API key](https://platform.openai.com/api-keys) (pay-as-you-go, ~$0.01 per paper)
- Internet connection (auth, database, and AI all run against hosted services)

### Steps

```bash
# 1. Install dependencies
bun install

# 2. Create your .env from the template
cp .env.example .env

# 3. Open .env and paste your OpenAI key into OPENAI_API_KEY=""

# 4. Start the dev server
bun run dev
```

Open http://localhost:8080 — sign up, upload a PDF, and you're in.

## What's using what

| Concern             | Runs on                                   | Needs from you        |
| ------------------- | ----------------------------------------- | --------------------- |
| Frontend + backend  | Your machine (TanStack Start + Vite)      | `bun install`         |
| Database + auth     | Hosted Lovable Cloud (Supabase)           | nothing — pre-filled  |
| File storage (PDFs) | Hosted Lovable Cloud                      | nothing — pre-filled  |
| AI (embeddings/chat)| OpenAI API (direct)                       | `OPENAI_API_KEY`      |

No local Postgres, no Docker, no Lovable account required.

## How the AI switch works

`src/lib/ai.server.ts` picks a provider at runtime:
- If `OPENAI_API_KEY` is set → talks directly to `api.openai.com` (local mode).
- Otherwise → falls back to Lovable AI Gateway using `LOVABLE_API_KEY` (only works inside the Lovable-hosted deployment).

For your review demo, use OpenAI mode — it's fully self-contained.

## Cost estimate

Using `text-embedding-3-small` + `gpt-4o-mini`:
- Processing a 20-page paper: ~$0.005
- Chatting for an hour: ~$0.05

Set a spend cap at https://platform.openai.com/account/limits to be safe.

## Tech stack

TanStack Start v1 · React 19 · Vite 7 · Tailwind v4 · shadcn/ui · Supabase (Postgres + pgvector + Storage) · OpenAI · unpdf
