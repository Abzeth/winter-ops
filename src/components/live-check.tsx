import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Radio } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LanguageCode } from "@/lib/api-schemas/assistant";
import { checkLiveConnection, speakLiveResult } from "@/lib/live-check.functions";
import { liveVerdictSentence } from "@/lib/live-text";
import type { LiveConnectionResult, LiveTrainLine } from "@/lib/railcore.server";
import { cn } from "@/lib/utils";

const LOOKS = {
  safe: {
    label: "Green",
    pill: "border-safe/50 bg-safe/10 text-safe",
    dot: "bg-safe",
    edge: "border-safe/60",
  },
  at_risk: {
    label: "Amber",
    pill: "border-risk/50 bg-risk/10 text-risk",
    dot: "bg-risk",
    edge: "border-risk/60",
  },
  broken: {
    label: "Red",
    pill: "border-broken/50 bg-broken/10 text-broken",
    dot: "bg-broken",
    edge: "border-broken/60",
  },
  cancelled: {
    label: "Red",
    pill: "border-broken/50 bg-broken/10 text-broken",
    dot: "bg-broken",
    edge: "border-broken/60",
  },
} as const;

function TrainLine({ title, train }: { title: string; train: LiveTrainLine | undefined }) {
  if (!train) return null;
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-sm">{title}</dt>
      <dd className="truncate font-medium">
        {train.number} {train.name}
      </dd>
      <dd className="text-muted-foreground text-sm">
        {train.lateByMinutes === undefined
          ? (train.statusText ?? "No delay reported")
          : train.lateByMinutes > 0
            ? `${train.lateByMinutes} min late`
            : "On time"}
        {train.lastReported ? ` · reported ${train.lastReported}` : ""}
      </dd>
    </div>
  );
}

export function LiveCheck({
  signedIn,
  changeMinutes,
  language,
}: {
  signedIn: boolean;
  changeMinutes: number;
  language: LanguageCode;
}) {
  const [arriving, setArriving] = useState("");
  const [departing, setDeparting] = useState("");
  const [station, setStation] = useState("");
  const check = useServerFn(checkLiveConnection);
  const speakNowRef = useRef<(r: LiveConnectionResult) => void>(() => {});
  const run = useMutation({
    mutationFn: (input: {
      arrivingTrain: string;
      departingTrain: string;
      station: string;
      changeMinutes: number;
    }) => check({ data: input }),
    onSuccess: (data) => {
      if (data.ok) speakNowRef.current(data);
    },
  });
  // The result is read aloud as soon as it arrives, in the alert language chosen above.
  const say = useServerFn(speakLiveResult);
  const voice = useMutation({
    mutationFn: (input: { result: LiveConnectionResult; language: LanguageCode }) =>
      say({
        data: {
          language: input.language,
          result: { ...input.result, verdict: input.result.verdict ?? "cancelled" },
        },
      }),
  });
  const { mutate: speakNow, reset: resetVoice } = voice;
  speakNowRef.current = (r) => speakNow({ result: r, language });
  const result = run.data;
  const clip = voice.data;
  const look = result?.ok && result.verdict ? LOOKS[result.verdict] : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    resetVoice();
    run.mutate({
      arrivingTrain: arriving.trim(),
      departingTrain: departing.trim(),
      station: station.trim(),
      changeMinutes,
    });
  }

  return (
    <section
      aria-labelledby="live-title"
      className={cn(
        "bg-card mt-6 rounded-2xl border-2 p-5 sm:p-6",
        look ? look.edge : "border-border",
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="text-primary flex items-center gap-2 text-sm font-medium">
            <Radio aria-hidden className="size-4 shrink-0" /> Live from RailCore
          </p>
          <h2 id="live-title" className="text-xl font-semibold">
            Check two real trains
          </h2>
        </div>
        {look ? (
          <span
            data-testid="live-status"
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold",
              look.pill,
            )}
          >
            <span aria-hidden className={cn("size-2.5 rounded-full", look.dot)} />
            {look.label}
          </span>
        ) : null}
      </div>
      <p className="text-muted-foreground mt-1 text-sm">
        Real train times, checked when you press the button. Trains only: there are no live bus or
        cab backups. The result is read aloud in the alert language set above. It uses the change
        time set above ({changeMinutes} minutes).
      </p>

      {signedIn ? (
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="live-arriving">Train you arrive on</Label>
            <Input
              id="live-arriving"
              inputMode="numeric"
              placeholder="e.g. 12637"
              required
              pattern="[0-9A-Za-z]{4,6}"
              value={arriving}
              onChange={(e) => setArriving(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="live-station">Station where you change</Label>
            <Input
              id="live-station"
              placeholder="e.g. Tiruchirappalli or TPJ"
              required
              minLength={2}
              maxLength={40}
              value={station}
              onChange={(e) => setStation(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="live-departing">Train you want to catch</Label>
            <Input
              id="live-departing"
              inputMode="numeric"
              placeholder="e.g. 12635"
              required
              pattern="[0-9A-Za-z]{4,6}"
              value={departing}
              onChange={(e) => setDeparting(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" disabled={run.isPending}>
              {run.isPending ? "Checking…" : "Check live"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 text-sm">
          <Link to="/auth" className="text-primary underline underline-offset-4">
            Sign in
          </Link>{" "}
          to check real trains.
        </p>
      )}

      {run.isError ? (
        <p role="alert" className="text-broken mt-4 text-sm">
          The live check could not run just now. Please try again.
        </p>
      ) : null}

      {result && !result.ok ? (
        <p role="alert" className="text-risk mt-4 text-sm" data-testid="live-problem">
          Could not check: {result.problem}.
        </p>
      ) : null}

      {result?.ok ? (
        <div className="mt-5">
          <p className="text-lg font-medium" role="status">
            {liveVerdictSentence(result)}
          </p>
          {result.laterRun ? (
            <p className="text-muted-foreground mt-1 text-sm">
              Today's run of the second train leaves before you arrive, so this is the next day's
              run.
            </p>
          ) : null}
          <div className="mt-4" data-testid="live-voice">
            {voice.isPending ? (
              <p className="text-muted-foreground text-sm">Making the voice…</p>
            ) : voice.isError ? (
              <p role="alert" className="text-risk text-sm">
                The result couldn't be read aloud just now. Press Check live to try again.
              </p>
            ) : clip?.audioBase64 ? (
              <>
                {language !== "en" ? (
                  <p className="text-muted-foreground mb-2" lang={language}>
                    {clip.text}
                  </p>
                ) : null}
                <audio
                  controls
                  autoPlay
                  src={`data:${clip.audioMime};base64,${clip.audioBase64}`}
                  className="w-full"
                >
                  <track kind="captions" />
                </audio>
              </>
            ) : clip ? (
              <p className="text-muted-foreground text-sm">
                A voice couldn't be made for this language, so the result is shown as text:{" "}
                <span lang={language}>{clip.text}</span>
              </p>
            ) : null}
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <TrainLine title="Arriving train" train={result.arriving} />
            <TrainLine title="Onward train" train={result.departing} />
            {result.expectedArrival ? (
              <div>
                <dt className="text-muted-foreground text-sm">
                  Expected at {result.station ?? "the station"}
                </dt>
                <dd className="font-medium">
                  {result.expectedArrival}
                  {result.arrivalPlatform ? ` · platform ${result.arrivalPlatform}` : ""}
                </dd>
              </div>
            ) : null}
            {result.expectedDeparture ? (
              <div>
                <dt className="text-muted-foreground text-sm">Onward train leaves</dt>
                <dd className="font-medium">
                  {result.expectedDeparture}
                  {result.departurePlatform ? ` · platform ${result.departurePlatform}` : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </section>
  );
}
