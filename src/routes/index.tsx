import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, MessageSquare, FileSearch, Quote, Sparkles, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ResearchAI — AI Research Paper Assistant" },
      {
        name: "description",
        content:
          "Upload research papers and chat with them. Get cited answers, summaries, methods, gaps, and APA/IEEE/BibTeX exports — powered by RAG.",
      },
      { property: "og:title", content: "ResearchAI — AI Research Paper Assistant" },
      {
        property: "og:description",
        content:
          "Conversational Q&A over your PDFs with page-level citations and one-click citation export.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="px-6 md:px-12 py-5 flex items-center justify-between border-b border-border bg-paper/70 backdrop-blur">
        <Link to="/" className="flex items-center gap-2 font-semibold serif text-xl">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <BookOpen className="h-4 w-4" />
          </span>
          ResearchAI
        </Link>
        <nav className="flex items-center gap-3">
          <Link to="/auth" className="text-sm text-muted-foreground hover:text-foreground">
            Sign in
          </Link>
          <Link
            to="/auth"
            className="text-sm rounded-md bg-primary text-primary-foreground px-4 py-2 hover:opacity-90"
          >
            Get started
          </Link>
        </nav>
      </header>

      <section className="px-6 md:px-12 py-20 md:py-28 max-w-5xl mx-auto">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          Retrieval-augmented research, with citations you can verify
        </div>
        <h1 className="serif text-4xl md:text-5xl font-semibold mt-6 leading-[1.1]">
          ResearchAI: An Intelligent Research Paper Assistant Using
          Retrieval-Augmented Generation (RAG) and Large Language Models
        </h1>
        <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-2xl">
          Upload PDFs and chat with your library. ResearchAI answers from your papers with
          page-level citations, generates summaries and method digests, and exports clean
          APA, IEEE, and BibTeX entries.
        </p>
        <div className="mt-8 flex gap-3">
          <Link
            to="/auth"
            className="rounded-md bg-primary text-primary-foreground px-5 py-3 font-medium hover:opacity-90"
          >
            Get Started
          </Link>
          <a
            href="#features"
            className="rounded-md border border-border bg-card px-5 py-3 font-medium hover:bg-secondary"
          >
            See features
          </a>
        </div>
      </section>

      <section id="features" className="px-6 md:px-12 py-16 max-w-6xl mx-auto grid md:grid-cols-3 gap-6">
        {[
          {
            icon: MessageSquare,
            title: "Cited conversations",
            body: "Ask anything across one paper or your whole library. Every claim links back to the source page.",
          },
          {
            icon: FileSearch,
            title: "Summaries & gap detection",
            body: "One-click executive summaries, method digests, and AI-surfaced research gaps.",
          },
          {
            icon: Quote,
            title: "APA · IEEE · BibTeX",
            body: "Export reference entries in the format your editor wants — copy or download instantly.",
          },
          {
            icon: ShieldCheck,
            title: "Private by default",
            body: "Your papers stay in your account. Row-level security isolates every library.",
          },
          {
            icon: BookOpen,
            title: "Multi-paper compare",
            body: "Scope a chat to several papers and compare findings, methods, or limitations side by side.",
          },
          {
            icon: Sparkles,
            title: "Semantic search",
            body: "Find the right passage by meaning, not keywords. Powered by vector embeddings.",
          },
        ].map((f) => (
          <div key={f.title} className="rounded-xl border border-border bg-card p-6">
            <f.icon className="h-5 w-5 text-accent" />
            <h3 className="serif text-xl mt-3">{f.title}</h3>
            <p className="text-sm text-muted-foreground mt-2">{f.body}</p>
          </div>
        ))}
      </section>

      <footer className="px-6 md:px-12 py-10 border-t border-border text-sm text-muted-foreground">
        © {new Date().getFullYear()} ResearchAI
      </footer>
    </div>
  );
}
