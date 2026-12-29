import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChartNoAxesColumn } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import type { ConnectionVerdict } from "@/lib/connection";
import { VERDICTS, VERDICT_LABELS, type CheckLog } from "@/lib/evaluation";
import { fillCheckOutcomes, getEvaluation } from "@/lib/evaluation.functions";
import { cn } from "@/lib/utils";

const PILLS: Record<ConnectionVerdict, string> = {
  safe: "border-safe/50 bg-safe/10 text-safe",
  at_risk: "border-risk/50 bg-risk/10 text-risk",
  broken: "border-broken/50 bg-broken/10 text-broken",
  cancelled: "border-broken/50 bg-broken/10 text-broken",
};

function Verdict({ verdict }: { verdict: ConnectionVerdict }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        PILLS[verdict],
      )}
    >
      {VERDICT_LABELS[verdict]}
    </span>
  );
}

function Tile({
  id,
  label,
  value,
  detail,
}: {
  id: string;
  label: string;
  value: number | null;
  detail: string;
}) {
  return (
    <div className="bg-secondary/50 rounded-xl p-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd data-testid={id} className="mt-1 text-3xl font-semibold tabular-nums">
        {value === null ? "—" : `${value}%`}
      </dd>
      <dd className="text-muted-foreground mt-1 text-sm">{detail}</dd>
    </div>
  );
}

const indianTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const gap = (minutes: number | null | undefined) =>
  typeof minutes === "number" ? `${minutes} min` : "";

function Outcome({ log }: { log: CheckLog }) {
  if (log.outcome === "known" && log.actual) {
    return (
      <>
        <Verdict verdict={log.actual} />
        <span className="text-muted-foreground ml-2 text-xs">{gap(log.actualGap)}</span>
      </>
    );
  }
  return (
    <span className="text-muted-foreground text-sm">
      {log.outcome === "unknown" ? "Real times never reported" : "Waiting for the trains"}
    </span>
  );
}

export function Evaluation({ signedIn, email }: { signedIn: boolean; email: string | null }) {
  const queryClient = useQueryClient();
  const load = useServerFn(getEvaluation);
  const fill = useServerFn(fillCheckOutcomes);
  const key = ["evaluation", email];
  const query = useQuery({
    queryKey: key,
    queryFn: () => load(),
    enabled: signedIn,
    staleTime: 0,
  });
  const filling = useMutation({
    mutationFn: () => fill(),
    onSuccess: (data) => queryClient.setQueryData(key, data),
  });

  // Opening the section completes the checks whose trains have run, once.
  const filledOnOpen = useRef(false);
  const due = query.data?.due ?? 0;
  const fillNow = filling.mutate;
  useEffect(() => {
    if (due > 0 && !filledOnOpen.current) {
      filledOnOpen.current = true;
      fillNow();
    }
  }, [due, fillNow]);

  const data = query.data;
  const stats = data?.stats;

  return (
    <section aria-labelledby="accuracy-title" className="bg-card border-border rounded-2xl border-2 p-5 sm:p-6">
      <p className="text-primary flex items-center gap-2 text-sm font-medium">
        <ChartNoAxesColumn aria-hidden className="size-4 shrink-0" /> Research log
      </p>
      <h2 id="accuracy-title" className="text-xl font-semibold">
        How often Live check was right
      </h2>
      <p className="text-muted-foreground mt-1 text-sm">
        Every Live check you run while signed in is saved with its time and verdict. After both
        trains have passed the station, Raahi fills in their real arrival and departure times from
        RailCore and compares.
      </p>

      {!signedIn ? (
        <p className="mt-4 text-sm">
          <Link to="/auth" className="text-primary underline underline-offset-4">
            Sign in
          </Link>{" "}
          to see your log.
        </p>
      ) : null}

      {query.isError ? (
        <p role="alert" className="text-broken mt-4 text-sm">
          The log could not be read just now. Please try again.
        </p>
      ) : null}
      {signedIn && query.isPending ? (
        <p className="text-muted-foreground mt-4 text-sm">Reading your log…</p>
      ) : null}

      {stats && data ? (
        <>
          <dl className="mt-5 grid gap-3 sm:grid-cols-3">
            <Tile
              id="accuracy"
              label="Accuracy"
              value={stats.accuracy}
              detail={`${stats.correct} of ${stats.known} verdicts matched what happened`}
            />
            <Tile
              id="missed-caught"
              label="Missed connections caught"
              value={stats.missedCaught}
              detail={`${stats.caught} of ${stats.missed} missed connections had a warning`}
            />
            <Tile
              id="false-alarms"
              label="False-alarm rate"
              value={stats.falseAlarmRate}
              detail={`${stats.falseAlarms} of ${stats.made} safe connections had a warning`}
            />
          </dl>

          <p className="mt-4 text-sm" role="status" data-testid="log-counts">
            {stats.total} checks logged: {stats.known} with a known outcome, {stats.pending}{" "}
            waiting for the trains, {stats.unknown} where RailCore never reported real times.
          </p>
          <p className="text-muted-foreground mt-2 text-sm">
            A connection counts as missed when the real gap was shorter than the change time, or a
            train was cancelled. A warning is any verdict other than Safe. Only checks with a known
            outcome count in the percentages.
          </p>

          {data.due > 0 || filling.isPending ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={filling.isPending}
                onClick={() => filling.mutate()}
              >
                {filling.isPending ? "Filling in real times…" : "Fill in real times now"}
              </Button>
              <span className="text-muted-foreground text-sm">
                {data.due} {data.due === 1 ? "check is" : "checks are"} ready. Up to 5 are filled
                in at a time to stay inside RailCore's daily limit.
              </span>
            </div>
          ) : null}
          {filling.isError ? (
            <p role="alert" className="text-broken mt-3 text-sm">
              The real times could not be fetched just now. Please try again.
            </p>
          ) : null}

          {stats.known > 0 ? (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-112 text-sm">
                <caption className="text-muted-foreground mb-2 text-left">
                  Verdict given (rows) against what happened (columns)
                </caption>
                <thead>
                  <tr className="text-muted-foreground text-left">
                    <th scope="col" className="py-1.5 pr-3 font-medium">
                      Verdict
                    </th>
                    {VERDICTS.map((v) => (
                      <th key={v} scope="col" className="px-3 py-1.5 text-right font-medium">
                        {VERDICT_LABELS[v]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {VERDICTS.map((predicted) => (
                    <tr key={predicted} className="border-border border-t">
                      <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                        {VERDICT_LABELS[predicted]}
                      </th>
                      {VERDICTS.map((actual) => (
                        <td key={actual} className="px-3 py-1.5 text-right tabular-nums">
                          {stats.counts[predicted][actual]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {data.checks.length > 0 ? (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-160 text-sm" data-testid="check-log">
                <caption className="text-muted-foreground mb-2 text-left">
                  Latest checks, newest first (Indian time)
                </caption>
                <thead>
                  <tr className="text-muted-foreground text-left">
                    <th scope="col" className="py-1.5 pr-3 font-medium">
                      Checked
                    </th>
                    <th scope="col" className="px-3 py-1.5 font-medium">
                      Trains and station
                    </th>
                    <th scope="col" className="px-3 py-1.5 font-medium">
                      Verdict
                    </th>
                    <th scope="col" className="py-1.5 pl-3 font-medium">
                      What happened
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.checks.map((log) => (
                    <tr key={log.id} className="border-border border-t align-top">
                      <td className="py-2 pr-3 whitespace-nowrap">{indianTime(log.checkedAt)}</td>
                      <td className="px-3 py-2">
                        {log.arrivingTrain} → {log.departingTrain}
                        <span className="text-muted-foreground block text-xs">
                          {log.stationName ?? log.station}, change time {log.changeMinutes} min
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <Verdict verdict={log.predicted} />
                        <span className="text-muted-foreground ml-2 text-xs">
                          {gap(log.predictedGap)}
                        </span>
                      </td>
                      <td className="py-2 pl-3 whitespace-nowrap">
                        <Outcome log={log} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground mt-6 text-sm">
              Nothing logged yet. Run a check in Live check and it will appear here.
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}
