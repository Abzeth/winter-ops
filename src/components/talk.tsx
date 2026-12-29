import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, Globe, Keyboard, LoaderCircle, Mic, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Input } from "@/components/ui/input";
import type { LanguageCode } from "@/lib/api-schemas/assistant";
import { askRaahi } from "@/lib/assistant.functions";
import { cn } from "@/lib/utils";
import { WEB_LANGUAGES } from "@/lib/web-languages";

type Said = { text: string } | { audioBase64: string; audioMime: string };
type Phase = "idle" | "listening" | "thinking" | "speaking";

interface Turn {
  id: number;
  heard: string;
  reply: string;
  src: string | null;
}

const MAX_LISTEN_MS = 25_000;

const STARTERS = [
  "Where is train 12637 right now?",
  "Which trains go from Chennai to Madurai tomorrow?",
  "Can I change from 12637 to 12635 at Tiruchirappalli?",
];

const STATUS: Record<Phase, string> = {
  idle: "Tap and speak",
  listening: "Listening. Tap when you're done",
  thinking: "Working it out",
  speaking: "Tap to stop",
};

const PROBLEMS = {
  unreadable: "The recording couldn't be read. Try again, or type instead.",
  too_short: "That was too short to hear. Speak a little longer, or type instead.",
  not_heard: "I didn't catch that. Try again, or type instead.",
} as const;

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("recording could not be read"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
}

// The voice assistant, laid out like the phone app: the conversation above, the mic docked below.
export function Talk({
  signedIn,
  language,
  onLanguage,
}: {
  signedIn: boolean;
  language: LanguageCode;
  onLanguage: (code: LanguageCode) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const player = useRef<HTMLAudioElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const own = WEB_LANGUAGES.find((l) => l.code === language) ?? WEB_LANGUAGES[0]!;

  function play(src: string) {
    const audio = player.current;
    if (!audio) return;
    audio.src = src;
    audio.play().then(
      () => setSpeaking(true),
      () => setNotice("Your browser blocked the sound. Press the speaker to hear the answer."),
    );
  }

  function quiet() {
    player.current?.pause();
    setSpeaking(false);
  }

  const ask = useServerFn(askRaahi);
  const turn = useMutation({
    mutationFn: (said: Said) =>
      ask({
        data: {
          language,
          history: turns.slice(-3).flatMap((t) => [
            { role: "user" as const, text: t.heard.slice(0, 2000) },
            { role: "assistant" as const, text: t.reply.slice(0, 2000) },
          ]),
          ...said,
        },
      }),
    onSuccess: (answer) => {
      if (!answer.ok) {
        setNotice(PROBLEMS[answer.problem]);
        return;
      }
      const src = answer.audioBase64
        ? `data:${answer.audioMime};base64,${answer.audioBase64}`
        : null;
      setTurns((prev) => [
        ...prev,
        { id: Date.now(), heard: answer.heard, reply: answer.reply, src },
      ]);
      if (src) play(src);
      else setNotice("This answer couldn't be spoken aloud, so it's written above.");
    },
    onError: () => setNotice("Raahi couldn't be reached just now. Please try again."),
  });
  const { mutate: say } = turn;

  const phase: Phase = listening
    ? "listening"
    : turn.isPending
      ? "thinking"
      : speaking
        ? "speaking"
        : "idle";

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, turn.isPending]);

  // Leaving the page lets go of the microphone.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  function stopListening() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function startListening() {
    quiet();
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const next = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      next.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setListening(false);
        const blob = new Blob(chunks, { type: next.mimeType || "audio/webm" });
        if (blob.size < 1500) {
          setNotice("I didn't hear anything. Tap and speak again.");
          return;
        }
        toBase64(blob)
          .then((audioBase64) =>
            say({ audioBase64, audioMime: (blob.type || "audio/webm").slice(0, 60) }),
          )
          .catch(() => setNotice(PROBLEMS.unreadable));
      };
      recorder.current = next;
      next.start();
      setListening(true);
      timer.current = setTimeout(stopListening, MAX_LISTEN_MS);
    } catch {
      setNotice("The microphone isn't available. Allow it in your browser, or type instead.");
      setTyping(true);
    }
  }

  function onMic() {
    if (phase === "idle") void startListening();
    else if (phase === "listening") stopListening();
    else if (phase === "speaking") quiet();
  }

  function askText(text: string) {
    if (phase === "listening" || phase === "thinking") return;
    quiet();
    setNotice(null);
    say({ text: text.slice(0, 500) });
  }

  function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || phase === "thinking" || phase === "listening") return;
    setDraft("");
    askText(text);
  }

  const last = turns[turns.length - 1];

  return (
    <section
      aria-label="Talk to Raahi"
      className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-xl flex-col"
    >
      <div className="flex-1 pb-6">
        {turns.length === 0 && !turn.isPending ? (
          <div>
            <p className="pt-6 text-5xl leading-tight font-extrabold sm:text-6xl" lang={language}>
              {own.greeting}
            </p>
            <p className="text-muted-foreground mt-4 text-lg">
              Tell me your journey and where you change. I'll answer aloud in {own.english}.
            </p>
            <p className="text-muted-foreground mt-3 text-sm">
              I check live Indian Railways trains. I don't have bus timings or fares yet.
            </p>
            {signedIn ? (
              <div className="mt-8">
                <p className="text-muted-foreground text-sm font-semibold">Try saying</p>
                <ul className="divide-border mt-1 divide-y">
                  {STARTERS.map((line) => (
                    <li key={line}>
                      <button
                        type="button"
                        onClick={() => askText(line)}
                        disabled={phase === "listening" || phase === "thinking"}
                        className="hover:text-primary w-full py-3.5 text-left text-lg transition-colors"
                      >
                        {line}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <ol className="space-y-8 pt-2" data-testid="talk-turns">
            {turns.map((t) => (
              <li key={t.id}>
                <p className="text-muted-foreground text-[15px] leading-snug">{t.heard}</p>
                <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <p className="text-[22px] leading-8" lang={language}>
                    {t.reply}
                  </p>
                  {t.src && t.id === last?.id && phase === "idle" ? (
                    <button
                      type="button"
                      aria-label="Hear again"
                      onClick={() => t.src && play(t.src)}
                      className="text-muted-foreground hover:bg-secondary flex size-11 items-center justify-center rounded-full"
                    >
                      <Volume2 aria-hidden className="size-5" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
            {turn.isPending ? (
              <li aria-hidden className="space-y-2">
                <div className="bg-muted h-3.5 w-2/5 rounded-full" />
                <div className="bg-muted h-5 w-full rounded-full" />
                <div className="bg-muted h-5 w-4/5 rounded-full" />
              </li>
            ) : null}
          </ol>
        )}
        <div ref={end} />
      </div>

      <div className="bg-background sticky bottom-0 pt-3 pb-5">
        {notice ? (
          <p role="alert" className="pb-3 text-center text-[15px]" data-testid="talk-notice">
            {notice}
          </p>
        ) : null}

        {typing && signedIn ? (
          <form
            onSubmit={send}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pb-4"
          >
            <Input
              ref={field}
              aria-label="Type your journey or question"
              placeholder="Type your journey or question"
              maxLength={500}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="h-11 rounded-full px-4"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={!draft.trim() || phase === "thinking" || phase === "listening"}
              className="bg-primary text-primary-foreground flex size-11 items-center justify-center rounded-full disabled:opacity-40"
            >
              <ArrowUp aria-hidden className="size-5" />
            </button>
          </form>
        ) : null}

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <label className="bg-secondary text-secondary-foreground relative flex h-13 w-fit max-w-full items-center gap-2 justify-self-start rounded-full px-4 text-[15px] font-semibold">
            <Globe aria-hidden className="text-muted-foreground size-4.5 shrink-0" />
            <span className="truncate" lang={language}>
              {own.own}
            </span>
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguage(e.target.value as LanguageCode)}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {WEB_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.own} ({l.english})
                </option>
              ))}
            </select>
          </label>

          {signedIn ? (
            <button
              type="button"
              aria-label={STATUS[phase]}
              disabled={phase === "thinking"}
              onClick={onMic}
              className="relative flex size-24 items-center justify-center rounded-full transition-transform focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden active:scale-95"
            >
              {phase === "listening" ? (
                <span
                  aria-hidden
                  className="bg-primary/40 absolute inset-0 animate-ping rounded-full"
                />
              ) : null}
              <span className="bg-primary text-primary-foreground border-border relative flex size-24 items-center justify-center rounded-full border">
                {phase === "thinking" ? (
                  <LoaderCircle aria-hidden className="size-8 animate-spin" />
                ) : phase === "idle" ? (
                  <Mic aria-hidden className="size-10" />
                ) : (
                  <Square aria-hidden className="size-7" />
                )}
              </span>
            </button>
          ) : (
            <Link
              to="/auth"
              aria-label="Sign in to start talking"
              className="bg-primary text-primary-foreground border-border flex size-24 items-center justify-center rounded-full border"
            >
              <Mic aria-hidden className="size-10" />
            </Link>
          )}

          <button
            type="button"
            aria-label={typing ? "Hide keyboard" : "Type instead"}
            aria-pressed={typing}
            disabled={!signedIn}
            onClick={() => {
              setTyping((on) => !on);
              if (!typing) setTimeout(() => field.current?.focus(), 50);
            }}
            className={cn(
              "flex size-13 items-center justify-center justify-self-end rounded-full disabled:opacity-40",
              typing ? "bg-primary/25" : "bg-secondary",
            )}
          >
            <Keyboard aria-hidden className="size-5.5" />
          </button>
        </div>

        <p
          role="status"
          className="text-muted-foreground pt-3 text-center text-[15px]"
          data-testid="talk-status"
        >
          {signedIn ? STATUS[phase] : "Sign in to start talking"}
        </p>
      </div>

      <audio
        ref={player}
        className="hidden"
        onEnded={() => setSpeaking(false)}
        onPause={() => setSpeaking(false)}
      >
        <track kind="captions" />
      </audio>
    </section>
  );
}
