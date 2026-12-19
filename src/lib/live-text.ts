// Wording for a live two-train check: the line on the web page and the sentence that is read aloud.
// Every time, delay and platform here comes from a RailCore lookup.

export interface LiveSpeechTrain {
  number: string;
  name?: string | undefined;
  lateByMinutes?: number | undefined;
}

export interface LiveSpeech {
  verdict?: "safe" | "at_risk" | "broken" | "cancelled" | undefined;
  gapMinutes?: number | null | undefined;
  changeMinutes?: number | undefined;
  station?: string | undefined;
  expectedArrival?: string | undefined;
  arrivalPlatform?: string | undefined;
  expectedDeparture?: string | undefined;
  departurePlatform?: string | undefined;
  laterRun?: boolean | undefined;
  arriving?: LiveSpeechTrain | undefined;
  departing?: LiveSpeechTrain | undefined;
}

// 918 -> "15 hours and 18 minutes"; 12 -> "12 minutes".
export function span(minutes: number): string {
  const total = Math.abs(Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const h = hours === 1 ? "1 hour" : `${hours} hours`;
  const m = rest === 1 ? "1 minute" : `${rest} minutes`;
  if (hours === 0) return m;
  return rest === 0 ? h : `${h} and ${m}`;
}

export function liveVerdictSentence(result: LiveSpeech): string {
  const gap = result.gapMinutes ?? 0;
  const need = `you need ${result.changeMinutes ?? 20} minutes`;
  switch (result.verdict) {
    case "safe":
      return `Your change is safe. You will have ${span(gap)}, and ${need}.`;
    case "at_risk":
      return `Your change is at risk. You will have only ${span(gap)}, and ${need}.`;
    case "broken":
      return `You will miss this connection. The second train leaves ${span(gap)} before you arrive.`;
    default:
      return "One of these trains is cancelled.";
  }
}

// "2026-12-20 02:51" -> "02:51"
const clock = (stamp: string) => stamp.slice(-5);
const called = (train: LiveSpeechTrain | undefined, fallback: string) =>
  train ? `the ${train.name ?? `train ${train.number}`}` : fallback;

export function liveAlertText(result: LiveSpeech): string {
  const parts: string[] = [];
  const first = called(result.arriving, "your first train");
  const second = called(result.departing, "your second train");
  const late = result.arriving?.lateByMinutes;
  if (result.verdict !== "cancelled") {
    if (late !== undefined) {
      parts.push(
        late > 0 ? `${cap(first)} is running ${span(late)} late.` : `${cap(first)} is on time.`,
      );
    }
    if (result.expectedArrival) {
      parts.push(
        `It is expected at ${result.station ?? "the station"} at ${clock(result.expectedArrival)}${
          result.arrivalPlatform ? `, on platform ${result.arrivalPlatform}` : ""
        }.`,
      );
    }
    if (result.expectedDeparture) {
      parts.push(
        `${cap(second)} leaves at ${clock(result.expectedDeparture)}${
          result.departurePlatform ? `, from platform ${result.departurePlatform}` : ""
        }${result.laterRun ? ", and that is the next day's run" : ""}.`,
      );
    }
  }
  parts.push(liveVerdictSentence(result));
  return parts.join(" ");
}

function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
