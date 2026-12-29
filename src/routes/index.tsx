import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Bus, Car, CircleX, Clock, RotateCcw, TrainFront, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { Evaluation } from "@/components/evaluation";
import { LiveCheck } from "@/components/live-check";
import { Talk } from "@/components/talk";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { speakAlert } from "@/lib/alerts.functions";
import { getMyTrip, saveMyTrip } from "@/lib/trip-store.functions";
import type { LanguageCode } from "@/lib/api-schemas/assistant";
import {
  DEMO_TRIPS,
  alertKey,
  alertText,
  findTrip,
  formatTime,
  rankBackups,
  tripStatus,
  type Colour,
  type DemoTrip,
  type Mode,
  type RankedBackup,
  type Simulation,
} from "@/lib/trips";
import { cn } from "@/lib/utils";
import { WEB_LANGUAGES } from "@/lib/web-languages";

// The whole trip lives in the address, so a link reopens the same state.
const Search = z.object({
  trip: z.string().default("").catch(""),
  delay: z.number().default(0).catch(0),
  cancelled: z.boolean().default(false).catch(false),
  change: z.number().default(20).catch(20),
  lang: z.string().default("en").catch("en"),
  // talk | trips | live | accuracy
  view: z.string().default("talk").catch("talk"),
});

const TITLE = "Raahi — connection watch for two-leg trips";
const DESCRIPTION =
  "Set up a two-leg trip, see at a glance if your change is safe, and hear ranked backup routes in Indian languages.";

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
  component: TripBoard,
});

const VIEWS = [
  { id: "talk", label: "Talk" },
  { id: "trips", label: "Trips" },
  { id: "live", label: "Live check" },
  { id: "accuracy", label: "Accuracy" },
] as const;

const CHANGE_CHOICES = [10, 15, 20, 30];
const DELAY_STEP = 25;
const MAX_DELAY = 600;

const STATUS: Record<Colour, { label: string; pill: string; dot: string; edge: string }> = {
  green: {
    label: "Green",
    pill: "bg-safe/15 text-safe border-safe/40",
    dot: "bg-safe",
    edge: "border-safe/50",
  },
  amber: {
    label: "Amber",
    pill: "bg-risk/15 text-risk border-risk/40",
    dot: "bg-risk",
    edge: "border-risk/50",
  },
  red: {
    label: "Red",
    pill: "bg-broken/15 text-broken border-broken/40",
    dot: "bg-broken",
    edge: "border-broken/50",
  },
};

function ModeIcon({ mode, className }: { mode: Mode; className?: string }) {
  const Icon = mode === "train" ? TrainFront : mode === "bus" ? Bus : Car;
  return <Icon aria-hidden className={cn("size-4 shrink-0", className)} />;
}

function TripBoard() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();

  const trip = findTrip(search.trip);
  const delayMinutes = Math.min(MAX_DELAY, Math.max(0, Math.round(search.delay)));
  const changeMinutes = CHANGE_CHOICES.includes(search.change) ? search.change : 20;
  const language: LanguageCode = WEB_LANGUAGES.find((l) => l.code === search.lang)?.code ?? "en";
  const sim: Simulation = { delayMinutes, cancelled: search.cancelled };
  const view = VIEWS.find((v) => v.id === search.view)?.id ?? "talk";

  const session = useQuery({
    queryKey: ["session"],
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user.email ?? null,
  });
  const email = session.data ?? null;

  // Signed-in travellers get their trip kept in their account and brought back on the next visit.
  const loadTrip = useServerFn(getMyTrip);
  const saved = useQuery({
    queryKey: ["my-trip", email],
    queryFn: () => loadTrip(),
    enabled: Boolean(email),
    staleTime: Infinity,
  });
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !saved.data || search.trip !== "") return;
    restored.current = true;
    const data = saved.data;
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => ({
        ...prev,
        trip: data.tripId,
        delay: data.delayMinutes,
        cancelled: data.cancelled,
        change: data.changeMinutes,
        lang: data.language,
      }),
    });
  }, [saved.data, search.trip, navigate]);

  const saveTrip = useServerFn(saveMyTrip);
  const save = useMutation({
    mutationFn: (data: {
      tripId: string;
      delayMinutes: number;
      cancelled: boolean;
      changeMinutes: number;
      language: LanguageCode;
    }) => saveTrip({ data }),
  });
  const { mutate: saveNow } = save;
  const lastSaved = useRef("");
  const tripId = trip?.id;
  const signature = `${email}|${tripId}|${delayMinutes}|${search.cancelled}|${changeMinutes}|${language}`;
  useEffect(() => {
    // Wait for the saved trip to load, so opening the page never overwrites it.
    if (!email || !tripId || !saved.isFetched || lastSaved.current === signature) return;
    lastSaved.current = signature;
    saveNow({ tripId, delayMinutes, cancelled: search.cancelled, changeMinutes, language });
  }, [
    email,
    tripId,
    saved.isFetched,
    signature,
    delayMinutes,
    search.cancelled,
    changeMinutes,
    language,
    saveNow,
  ]);
  const saveNote = !email
    ? "Sign in to keep this trip in your account."
    : save.isError
      ? "This trip couldn't be saved to your account just now."
      : save.isPending
        ? "Saving…"
        : save.isSuccess
          ? saveNoteFor(
              save.data.newAlert,
              Boolean(trip) && tripStatus(trip as DemoTrip, sim, changeMinutes).verdict !== "safe",
            )
          : "";

  function update(patch: Partial<z.infer<typeof Search>>) {
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
  }

  async function signOut() {
    await queryClient.cancelQueries();
    await supabase.auth.signOut();
    // The page stays open after sign-out, so update the session in place rather than clearing the cache.
    queryClient.setQueryData(["session"], null);
    queryClient.removeQueries({ queryKey: ["my-trip"] });
    lastSaved.current = "";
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

      {view === "trips" ? (
        <>
          <p className="border-risk/40 bg-risk/10 text-risk rounded-lg border px-4 py-3 text-sm">
            <strong className="font-semibold">Demo data.</strong> The trips, times and prices in
            this part are made up to show how Raahi works. For real trains, open Live check or ask
            Raahi in Talk.
          </p>

          <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <div className="space-y-6">
              <section
                aria-labelledby="setup-title"
                className="bg-card border-border rounded-2xl border p-5"
              >
                <h2 id="setup-title" className="text-lg font-semibold">
                  Set up your trip
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">Pick a two-leg trip to watch.</p>
                <div role="radiogroup" aria-label="Demo trip" className="mt-4 space-y-2">
                  {DEMO_TRIPS.map((t) => {
                    const selected = t.id === trip?.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => update({ trip: t.id, delay: 0, cancelled: false })}
                        className={cn(
                          "w-full cursor-pointer rounded-xl border px-4 py-3 text-left transition-colors",
                          selected
                            ? "border-primary bg-primary/15"
                            : "border-border hover:bg-accent/60",
                        )}
                      >
                        <span className="block font-medium">
                          {t.from} → {t.to}
                        </span>
                        <span className="text-muted-foreground block text-sm">
                          Change at {t.via} · leaves {formatTime(t.leg1.departs)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 space-y-2">
                  <Label htmlFor="change-time">Time you need to change</Label>
                  <Select
                    value={String(changeMinutes)}
                    onValueChange={(v) => update({ change: Number(v) })}
                  >
                    <SelectTrigger id="change-time" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHANGE_CHOICES.map((m) => (
                        <SelectItem key={m} value={String(m)}>
                          {m} minutes
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="mt-4 space-y-2">
                  <Label htmlFor="alert-language">Spoken alert language</Label>
                  <Select value={language} onValueChange={(v) => update({ lang: v })}>
                    <SelectTrigger id="alert-language" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEB_LANGUAGES.map((l) => (
                        <SelectItem key={l.code} value={l.code}>
                          {l.own}
                          {l.own === l.english ? "" : ` · ${l.english}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </section>

              <section
                aria-labelledby="simulator-title"
                className="bg-card border-border rounded-2xl border border-dashed p-5"
              >
                <h2 id="simulator-title" className="text-lg font-semibold">
                  Demo Simulator
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Pretend something goes wrong on leg 1 and watch the trip react.
                </p>
                <div className="mt-4 grid gap-2">
                  <Button
                    variant="secondary"
                    disabled={!trip || sim.cancelled || delayMinutes + DELAY_STEP > MAX_DELAY}
                    onClick={() => update({ delay: delayMinutes + DELAY_STEP })}
                  >
                    <Clock aria-hidden /> Delay Leg 1 by 25 min
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={!trip || sim.cancelled}
                    onClick={() => update({ cancelled: true })}
                  >
                    <CircleX aria-hidden /> Cancel Leg 1
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={!trip || (!sim.cancelled && delayMinutes === 0)}
                    onClick={() => update({ delay: 0, cancelled: false })}
                  >
                    <RotateCcw aria-hidden /> Reset to on time
                  </Button>
                </div>
                {trip ? (
                  <p className="text-muted-foreground mt-3 text-sm" role="status">
                    {sim.cancelled
                      ? "Simulating: leg 1 cancelled."
                      : delayMinutes > 0
                        ? `Simulating: leg 1 running ${delayMinutes} minutes late.`
                        : "Simulating: everything on time."}
                  </p>
                ) : null}
              </section>
            </div>

            {trip ? (
              <ActiveTrip
                trip={trip}
                sim={sim}
                changeMinutes={changeMinutes}
                language={language}
                signedIn={Boolean(email)}
                saveNote={saveNote}
              />
            ) : (
              <section className="border-border text-muted-foreground flex min-h-64 items-center justify-center rounded-2xl border border-dashed p-8 text-center">
                <p>
                  Your active trip will show here. Pick a trip on the left to start watching it.
                </p>
              </section>
            )}
          </div>
        </>
      ) : null}

      {view === "live" ? (
        <LiveCheck signedIn={Boolean(email)} changeMinutes={changeMinutes} language={language} />
      ) : null}

      {view === "accuracy" ? <Evaluation signedIn={Boolean(email)} email={email} /> : null}
    </div>
  );
}

// newAlert is only true the first time a risky state is saved.
function saveNoteFor(newAlert: boolean, risky: boolean) {
  if (newAlert) return "Saved to your account. New alert for this change.";
  return risky
    ? "Saved to your account. You were already alerted about this, so it isn't repeated."
    : "Saved to your account.";
}

function headline(trip: DemoTrip, gap: number | null, verdict: string, changeMinutes: number) {
  switch (verdict) {
    case "safe":
      return `Safe: ${gap} minutes to change at ${trip.via}`;
    case "at_risk":
      return `At risk: only ${gap} minutes to change, you need ${changeMinutes}`;
    case "broken":
      return `Missed: leg 2 leaves ${Math.abs(gap ?? 0)} minutes before you arrive`;
    default:
      return "Leg 1 is cancelled";
  }
}

interface Clip {
  text: string;
  src: string | null;
}

function ActiveTrip(props: {
  trip: DemoTrip;
  sim: Simulation;
  changeMinutes: number;
  language: LanguageCode;
  signedIn: boolean;
  saveNote: string;
}) {
  const { trip, sim, changeMinutes, language, signedIn, saveNote } = props;
  const status = tripStatus(trip, sim, changeMinutes);
  const backups = rankBackups(trip, sim, changeMinutes);
  const look = STATUS[status.colour];
  const english = alertText(trip, sim, changeMinutes);

  // One spoken alert per state and language: the same delay is never made twice.
  const clipKey = `${alertKey(trip, sim, changeMinutes)}:${language}`;
  const [clips, setClips] = useState<Record<string, Clip>>({});
  const clip = clips[clipKey];

  const speak = useServerFn(speakAlert);
  const alert = useMutation({
    mutationFn: (key: string) =>
      speak({
        data: {
          tripId: trip.id,
          delayMinutes: sim.delayMinutes,
          cancelled: sim.cancelled,
          changeMinutes,
          language,
        },
      }).then((result) => ({ key, result })),
    onSuccess: ({ key, result }) => {
      setClips((prev) => ({
        ...prev,
        [key]: {
          text: result.text,
          src: result.audioBase64 ? `data:${result.audioMime};base64,${result.audioBase64}` : null,
        },
      }));
    },
  });
  const failed = alert.isError && alert.variables === clipKey;
  const making = alert.isPending && alert.variables === clipKey;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="route-title"
        className={cn("bg-card rounded-2xl border-2 p-5 sm:p-6", look.edge)}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="text-muted-foreground text-sm">Active trip</p>
            <h2 id="route-title" className="text-xl font-semibold sm:text-2xl">
              {trip.from} → {trip.to}
            </h2>
          </div>
          <span
            data-testid="buffer-status"
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold",
              look.pill,
            )}
          >
            <span aria-hidden className={cn("size-2.5 rounded-full", look.dot)} />
            {look.label}
          </span>
        </div>

        <p className="mt-4 text-lg font-medium" role="status">
          {headline(trip, status.gapMinutes, status.verdict, changeMinutes)}
        </p>

        {saveNote ? (
          <p className="text-muted-foreground mt-1 text-sm" data-testid="save-note">
            {saveNote}
          </p>
        ) : null}

        <ol className="mt-5 space-y-3">
          <li className="border-border rounded-xl border p-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ModeIcon mode={trip.leg1.mode} className="text-primary" />
              <span className="min-w-0 truncate">Leg 1 · {trip.leg1.name}</span>
            </div>
            <p className="mt-1">
              {trip.from} {formatTime(trip.leg1.departs)} → {trip.via}{" "}
              {sim.cancelled ? (
                <span className="text-broken font-semibold">cancelled</span>
              ) : sim.delayMinutes > 0 ? (
                <>
                  <s className="text-muted-foreground">{formatTime(trip.leg1.arrives)}</s>{" "}
                  <span className="text-risk font-semibold">
                    {formatTime(status.leg1Arrives)} (+{sim.delayMinutes} min)
                  </span>
                </>
              ) : (
                formatTime(trip.leg1.arrives)
              )}
            </p>
          </li>
          <li className="text-muted-foreground pl-4 text-sm">
            Change at {trip.via}
            {status.gapMinutes === null
              ? ""
              : status.gapMinutes >= 0
                ? ` · ${status.gapMinutes} min buffer, you need ${changeMinutes}`
                : ` · ${Math.abs(status.gapMinutes)} min too late`}
          </li>
          <li className="border-border rounded-xl border p-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ModeIcon mode={trip.leg2.mode} className="text-primary" />
              <span className="min-w-0 truncate">Leg 2 · {trip.leg2.name}</span>
            </div>
            <p className="mt-1">
              {trip.via} {formatTime(trip.leg2.departs)} → {trip.to} {formatTime(trip.leg2.arrives)}
            </p>
          </li>
        </ol>
      </section>

      <section
        aria-labelledby="alert-title"
        className="bg-card border-border rounded-2xl border p-5 sm:p-6"
      >
        <h2 id="alert-title" className="text-lg font-semibold">
          Spoken alert
        </h2>
        <p className="mt-2" data-testid="alert-text">
          {english}
        </p>
        {clip && clip.text !== english ? (
          <p className="text-muted-foreground mt-2" lang={language}>
            {clip.text}
          </p>
        ) : null}

        <div className="mt-4">
          {clip?.src ? (
            <audio controls autoPlay src={clip.src} className="w-full">
              <track kind="captions" />
            </audio>
          ) : clip ? (
            <p className="text-muted-foreground text-sm">
              A voice couldn't be made for this language, so the alert is shown as text.
            </p>
          ) : signedIn ? (
            <Button disabled={making} onClick={() => alert.mutate(clipKey)}>
              <Volume2 aria-hidden /> {making ? "Making the alert…" : "Play spoken alert"}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/auth">
                <Volume2 aria-hidden /> Sign in to hear this alert
              </Link>
            </Button>
          )}
          {failed ? (
            <p role="alert" className="text-destructive mt-2 text-sm">
              The spoken alert couldn't be made. Press the button to try again.
            </p>
          ) : null}
        </div>
      </section>

      {backups.length > 0 ? (
        <section
          aria-labelledby="backups-title"
          className="bg-card border-border rounded-2xl border p-5 sm:p-6"
        >
          <h2 id="backups-title" className="text-lg font-semibold">
            Backup routes, best first
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {sim.cancelled
              ? `Other ways from ${trip.from} to ${trip.via}.`
              : `Other ways from ${trip.via} to ${trip.to} that you can still reach.`}{" "}
            Ranked by how late you'd arrive, counting every ₹10 as one minute.
          </p>
          <ol className="mt-4 space-y-3">
            {backups.map((option, index) => (
              <BackupRow key={option.backup.id} option={option} rank={index + 1} trip={trip} />
            ))}
          </ol>
        </section>
      ) : status.verdict !== "safe" ? (
        <section className="bg-card border-border text-muted-foreground rounded-2xl border p-5">
          None of the demo backups can still be reached for this trip.
        </section>
      ) : null}
    </div>
  );
}

function BackupRow({ option, rank, trip }: { option: RankedBackup; rank: number; trip: DemoTrip }) {
  const { backup } = option;
  return (
    <li
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-4",
        rank === 1 ? "border-primary bg-primary/10" : "border-border",
      )}
    >
      <span className="bg-secondary flex size-8 items-center justify-center rounded-full text-sm font-semibold">
        {rank}
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium">
          <ModeIcon mode={backup.mode} />
          <span className="min-w-0 truncate">{backup.name}</span>
        </p>
        <p className="text-muted-foreground text-sm">
          Leaves {formatTime(option.departs)}
          {backup.departs === null ? " (when you're ready)" : ""} · arrives{" "}
          {formatTime(option.arrives)}
          {option.keepsConnection === true
            ? ` · still catches ${trip.leg2.name}`
            : option.keepsConnection === false
              ? ` · misses ${trip.leg2.name}`
              : ""}
        </p>
      </div>
      <span className="shrink-0 font-semibold">₹{backup.priceRupees.toLocaleString("en-IN")}</span>
    </li>
  );
}
