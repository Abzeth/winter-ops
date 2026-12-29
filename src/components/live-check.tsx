import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Radio } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { LanguageCode } from "@/lib/api-schemas/assistant";
import type { z } from "zod/v4";

import type { CheckLiveTrainsInput, CheckLiveTrainsOutput } from "@/lib/api-schemas/trips";
import { checkLiveConnection } from "@/lib/live-check.functions";
import { cn } from "@/lib/utils";

const LOOKS = {
  green: {
    label: "Green",
    pill: "border-safe/50 bg-safe/10 text-safe",
    dot: "bg-safe",
    edge: "border-safe/60",
  },
  amber: {
    label: "Amber",
    pill: "border-risk/50 bg-risk/10 text-risk",
    dot: "bg-risk",
    edge: "border-risk/60",
  },
  red: {
    label: "Red",
    pill: "border-broken/50 bg-broken/10 text-broken",
    dot: "bg-broken",
    edge: "border-broken/60",
  },
} as const;

function TrainLine({
  title,
  train,
}: {
  title: string;
  train: z.input<typeof CheckLiveTrainsOutput>["arriving"];
}) {
  if (!train) return null;
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-sm">{title}</dt>
      <dd className="truncate font-medium">{train.title}</dd>
      <dd className="text-muted-foreground text-sm">{train.note}</dd>
    </div>
  );
}

export function LiveCheck({
  signedIn,
  changeMinutes,
  changeChoices,
  onChangeMinutes,
  language,
}: {
  signedIn: boolean;
  changeMinutes: number;
  changeChoices: number[];
  onChangeMinutes: (minutes: number) => void;
  language: LanguageCode;
}) {
  const [arriving, setArriving] = useState("");
  const [departing, setDeparting] = useState("");
  const [station, setStation] = useState("");
  const check = useServerFn(checkLiveConnection);
  const run = useMutation({
    mutationFn: (input: z.input<typeof CheckLiveTrainsInput>) => check({ data: input }),
  });
  const result = run.data;
  const look = result?.ok && result.colour ? LOOKS[result.colour] : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    run.mutate({
      arrivingTrain: arriving.trim(),
      departingTrain: departing.trim(),
      station: station.trim(),
      changeMinutes,
      language,
    });
  }

  return (
    <section
      aria-labelledby="live-title"
      className={cn("bg-card rounded-2xl border-2 p-5 sm:p-6", look ? look.edge : "border-border")}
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
        cab backups. The result is read aloud in the language chosen in Talk.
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
          <div className="space-y-1.5">
            <Label htmlFor="live-change">Time you need to change</Label>
            <Select value={String(changeMinutes)} onValueChange={(v) => onChangeMinutes(Number(v))}>
              <SelectTrigger id="live-change" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {changeChoices.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {m} minutes
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" disabled={run.isPending}>
              {run.isPending ? "Checking and making the voice…" : "Check live"}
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
            {result.summary}
          </p>
          <div className="mt-4" data-testid="live-voice">
            {result.audioBase64 ? (
              <>
                {language !== "en" ? (
                  <p className="text-muted-foreground mb-2" lang={language}>
                    {result.spokenText}
                  </p>
                ) : null}
                <audio
                  controls
                  autoPlay
                  src={`data:${result.audioMime};base64,${result.audioBase64}`}
                  className="w-full"
                >
                  <track kind="captions" />
                </audio>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                The result couldn't be read aloud just now. Press Check live to try again.
                {result.spokenText ? <span lang={language}> {result.spokenText}</span> : null}
              </p>
            )}
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <TrainLine title="Arriving train" train={result.arriving} />
            <TrainLine title="Onward train" train={result.departing} />
            {result.arrivalLine ? (
              <div>
                <dt className="text-muted-foreground text-sm">Expected arrival</dt>
                <dd className="font-medium">{result.arrivalLine}</dd>
              </div>
            ) : null}
            {result.departureLine ? (
              <div>
                <dt className="text-muted-foreground text-sm">Onward departure</dt>
                <dd className="font-medium">{result.departureLine}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </section>
  );
}
