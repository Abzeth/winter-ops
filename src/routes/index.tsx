import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { Evaluation } from "@/components/evaluation";
import { LiveCheck } from "@/components/live-check";
import { Talk } from "@/components/talk";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { LanguageCode } from "@/lib/api-schemas/assistant";
import { cn } from "@/lib/utils";
import { WEB_LANGUAGES } from "@/lib/web-languages";

// The section, language and change time live in the address, so a link reopens the same state.
const Search = z.object({
  change: z.number().default(20).catch(20),
  lang: z.string().default("en").catch("en"),
  // talk | live | accuracy
  view: z.string().default("talk").catch("talk"),
});

const TITLE = "Raahi — voice assistant for train connections";
const DESCRIPTION =
  "Ask aloud in English or any of 22 Indian languages whether you will make your connecting train, checked against live train times.";

export const Route = createFileRoute("/")({
  validateSearch: Search,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const VIEWS = [
  { id: "talk", label: "Talk" },
  { id: "live", label: "Live check" },
  { id: "accuracy", label: "Accuracy" },
] as const;

const CHANGE_CHOICES = [10, 15, 20, 30];

function Home() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();

  const changeMinutes = CHANGE_CHOICES.includes(search.change) ? search.change : 20;
  const language: LanguageCode = WEB_LANGUAGES.find((l) => l.code === search.lang)?.code ?? "en";
  const view = VIEWS.find((v) => v.id === search.view)?.id ?? "talk";

  const session = useQuery({
    queryKey: ["session"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user.email ?? null,
  });
  const email = session.data ?? null;

  function update(patch: Partial<z.infer<typeof Search>>) {
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
  }

  async function signOut() {
    await queryClient.cancelQueries();
    await supabase.auth.signOut();
    // The page stays open after sign-out, so update the session in place rather than clearing the cache.
    queryClient.setQueryData(["session"], null);
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pb-16 sm:px-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-5">
        <div className="min-w-0">
          <p className="text-primary text-sm font-semibold tracking-wide">RAAHI</p>
          <h1 className="truncate text-xl font-semibold sm:text-2xl">Voice travel assistant</h1>
        </div>
        {email ? (
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground hidden max-w-48 truncate text-sm sm:inline">
              {email}
            </span>
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to="/auth">Sign in</Link>
          </Button>
        )}
      </header>

      <nav aria-label="Sections" className="mb-6 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            to="/"
            search={(prev) => ({ ...prev, view: v.id })}
            aria-current={view === v.id ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              view === v.id
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {view === "talk" ? (
        <Talk
          signedIn={Boolean(email)}
          language={language}
          onLanguage={(lang) => update({ lang })}
        />
      ) : null}

      {view === "live" ? (
        <LiveCheck
          signedIn={Boolean(email)}
          changeMinutes={changeMinutes}
          changeChoices={CHANGE_CHOICES}
          onChangeMinutes={(change) => update({ change })}
          language={language}
        />
      ) : null}

      {view === "accuracy" ? <Evaluation signedIn={Boolean(email)} email={email} /> : null}
    </div>
  );
}
