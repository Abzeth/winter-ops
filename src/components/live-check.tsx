import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Radio } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkLiveConnection } from "@/lib/live-check.functions";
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

function sentence(result: LiveConnectionResult): string {
  const gap = result.gapMinutes ?? 0;
  switch (result.verdict) {
    case "safe":
      return `Your change is safe. You will have ${gap} minutes, and you need ${result.changeMinutes}.`;
    case "at_risk":
      return `Your change is at risk. You will have only ${gap} minutes, and you need ${result.changeMinutes}.`;
    case "broken":
      return `You will miss this connection. The second train leaves ${Math.abs(gap)} minutes before you arrive.`;
    default:
      return "One of these trains is cancelled.";
  }
}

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
}: {
  signedIn: boolean;
  changeMinutes: number;
}) {
  const [arriving, setArriving] = useState("");
  const [departing, setDeparting] = useState("");
  const [station, setStation] = useState("");
  const check = useServerFn(checkLiveConnection);
  const run = useMutation({
    mutationFn: (input: {
      arrivingTrain: string;
      departingTrain: string;
      station: string;
      changeMinutes: number;
    }) => check({ data: input }),
  });
  const result = run.data;
  const look = result?.ok && result.verdict ? LOOKS[result.verdict] : null;

  function submit(event: FormEvent) {
    event.preventDefault();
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
        cab backups. It uses the change time set above ({changeMinutes} minutes).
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
            {sentence(result)}
          </p>
          {result.laterRun ? (
            <p className="text-muted-foreground mt-1 text-sm">
              Today's run of the second train leaves before you arrive, so this is the next day's
              run.
            </p>
          ) : null}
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
