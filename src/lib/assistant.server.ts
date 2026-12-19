import { generateSpeech, streamResponse, transcribeAudio } from "@lovable.dev/ai-gateway";

import type { AskAssistantInput, LanguageCode } from "./api-schemas/assistant";
import type { z } from "zod/v4";
import { pollySpeak, pollySpeaks } from "./aws.server";
import { RAIL_TOOLS, runRailLookup } from "./railcore.server";
import { savedTripLookup } from "./trip-store.server";

// The traveller's own saved trip, kept in AWS DynamoDB.
const SAVED_TRIP_TOOL = {
  type: "function" as const,
  name: "my_saved_trip",
  description:
    "Read the trip this traveller saved on the Raahi web page: its two legs, whether the change is safe, at risk, missed or cancelled, and ranked backup routes. Use when they ask about my trip, my journey, my connection or my backups without naming a train.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
  strict: false as const,
};

interface Language {
  name: string;
  // Speech voice locale.
  speech: string;
  // Hint for the listening model, only where it knows the code.
  hint?: string;
}

export const LANGUAGES: Record<LanguageCode, Language> = {
  en: { name: "English (Indian)", speech: "en-IN", hint: "en" },
  hi: { name: "Hindi", speech: "hi-IN", hint: "hi" },
  bn: { name: "Bengali", speech: "bn-IN", hint: "bn" },
  te: { name: "Telugu", speech: "te-IN", hint: "te" },
  mr: { name: "Marathi", speech: "mr-IN", hint: "mr" },
  ta: { name: "Tamil", speech: "ta-IN", hint: "ta" },
  ur: { name: "Urdu", speech: "ur-IN", hint: "ur" },
  gu: { name: "Gujarati", speech: "gu-IN", hint: "gu" },
  kn: { name: "Kannada", speech: "kn-IN", hint: "kn" },
  ml: { name: "Malayalam", speech: "ml-IN", hint: "ml" },
  or: { name: "Odia", speech: "or-IN" },
  pa: { name: "Punjabi (Gurmukhi script)", speech: "pa-IN", hint: "pa" },
  as: { name: "Assamese", speech: "as-IN", hint: "as" },
  mai: { name: "Maithili (Devanagari script)", speech: "mai-IN" },
  sa: { name: "Sanskrit", speech: "sa-IN", hint: "sa" },
  ne: { name: "Nepali", speech: "ne-IN", hint: "ne" },
  kok: { name: "Konkani (Devanagari script)", speech: "kok-IN" },
  sd: { name: "Sindhi", speech: "sd-IN", hint: "sd" },
  doi: { name: "Dogri (Devanagari script)", speech: "doi-IN" },
  ks: { name: "Kashmiri", speech: "ks-IN" },
  mni: { name: "Manipuri (Meitei)", speech: "mni-IN" },
  brx: { name: "Bodo (Devanagari script)", speech: "brx-IN" },
  sat: { name: "Santali (Ol Chiki script)", speech: "sat-IN" },
};

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function extensionFor(mime: string): string {
  if (mime.includes("webm")) return "webm";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("ogg")) return "ogg";
  return "m4a";
}

export async function listen(
  audio: Uint8Array<ArrayBuffer>,
  mime: string,
  language: LanguageCode,
): Promise<string> {
  const file = new File([audio], `speech.${extensionFor(mime)}`, { type: mime });
  const hint = LANGUAGES[language].hint;
  const result = await transcribeAudio({
    model: "openai/gpt-transcribe",
    file,
    ...(hint ? { language: hint } : {}),
  });
  return (typeof result === "string" ? result : result.text).trim();
}

function nowInIndia(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

function instructions(language: LanguageCode): string {
  return [
    "You are a spoken travel companion for people in India whose journey has connections: one train or bus, then another.",
    `Reply only in ${LANGUAGES[language].name}, in its own script, however the traveller wrote or spoke. Say station and train names in that script too.`,
    "Your reply is read aloud. Use two or three short sentences, plain words, no lists, no symbols, no markdown. Say times the way people say them.",
    `It is now ${nowInIndia()} in India. All train times are Indian time.`,
    "What you can do now: look up live Indian Railways trains (where a train is, how late it is, its expected time and platform at a station), find trains between two stations, work out whether a connection can still be caught, and talk through what to do next.",
    "Use the lookups for anything about a real train; never answer such a question from memory. Translate station and train names to English letters for the lookups. If the traveller names a train without its number, find the number first; if several trains match, ask which one.",
    "For a change between two trains with known numbers, use check_connection and report its verdict and gap. If the traveller only tells you times, work it out yourself: the gap is the next departure minus the new arrival of the earlier leg. A cancelled leg means the connection is cancelled. A gap below zero is broken. A gap smaller than the time the traveller needs to change (assume 20 minutes if they do not say, and tell them you assumed it) is at risk. Otherwise it is safe. Say the gap in minutes.",
    "When you give a live time or delay, say it is the expected time, and mention when the train last reported if that was more than 30 minutes ago. Times from trains_between are booked times, not live; say so. If a lookup reports a problem, say plainly that you could not get live information right now, and do not guess.",
    "If something you need is missing, ask one short question for it.",
    "The traveller may have one saved trip, chosen on the Raahi web page. Read it with my_saved_trip. It is a demo trip: its times, prices, delay and backup routes are made up, so always say it is a demo trip and never present it as live train information.",
    "What you cannot do, and must say plainly when it comes up: you have no live bus timings, no real fares or seat availability; you cannot save or change a journey yourself or keep watching it in the background; you cannot send alerts or book tickets. Never invent a train, bus, departure time, platform, delay or price: state only what a lookup returned or the traveller told you.",
    "Do not discuss anything unrelated to travel; steer back kindly in one sentence.",
  ].join("\n");
}

// A spoken answer has to come quickly and every lookup round counts against the RailCore plan.
const MAX_LOOKUP_ROUNDS = 3;

type Stream = Awaited<ReturnType<typeof streamResponse>>;
type Input = Extract<NonNullable<Parameters<typeof streamResponse>[0]["input"]>, unknown[]>;

async function readStream(stream: Stream) {
  let reply = "";
  const calls: { call_id: string; name: string; arguments: string }[] = [];
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") reply += event.delta;
    if (event.type === "response.output_item.done" && event.item.type === "function_call") {
      calls.push({
        call_id: event.item.call_id,
        name: event.item.name,
        arguments: event.item.arguments,
      });
    }
  }
  return { reply: reply.trim(), calls };
}

export async function think(
  language: LanguageCode,
  history: { role: "user" | "assistant"; text: string }[],
  said: string,
  userId: string,
): Promise<string> {
  const input: Input = [
    ...history.map((turn) => ({ role: turn.role, content: turn.text })),
    { role: "user" as const, content: said },
  ];
  for (let round = 0; ; round++) {
    const lookupsAllowed = round < MAX_LOOKUP_ROUNDS;
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: instructions(language),
      // A spoken reply has to come quickly; the sums here are small.
      reasoning: { effort: "low" },
      input,
      tools: [...RAIL_TOOLS, SAVED_TRIP_TOOL],
      // The last round must answer in words from what it already has.
      tool_choice: lookupsAllowed ? "auto" : "none",
    });
    const { reply, calls } = await readStream(stream);
    if (calls.length === 0 || !lookupsAllowed) return reply;

    const outputs = await Promise.all(
      calls.map((call) =>
        call.name === SAVED_TRIP_TOOL.name
          ? savedTripLookup(userId)
          : runRailLookup(call.name, call.arguments),
      ),
    );
    calls.forEach((call, i) => {
      input.push({
        type: "function_call",
        call_id: call.call_id,
        name: call.name,
        arguments: call.arguments,
      });
      input.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: outputs[i] ?? "{}",
      });
    });
  }
}

async function speakOnce(text: string, languageCode: string | null): Promise<Uint8Array> {
  const audio = await generateSpeech({
    model: "google/gemini-3.8-flash-tts",
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        ...(languageCode ? { languageCode } : {}),
        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
      },
    },
  });
  const blob = await audio.blob();
  return new Uint8Array(await blob.arrayBuffer());
}

export interface Speech {
  bytes: Uint8Array;
  mime: string;
}

// Amazon Polly where it has the language (English and Hindi), the Gemini voice for every other
// language and whenever Polly fails. Null when no voice could be made.
export async function speak(text: string, language: LanguageCode): Promise<Speech | null> {
  if (pollySpeaks(language)) {
    try {
      return { bytes: await pollySpeak(text, language), mime: "audio/mpeg" };
    } catch (error) {
      console.error("Polly speech failed, using the other voice", language, error);
    }
  }
  try {
    return { bytes: await speakOnce(text, LANGUAGES[language].speech), mime: "audio/wav" };
  } catch (error) {
    console.error("speech with locale failed", language, error);
  }
  try {
    // Some locales are unknown to the voice; it can still read the script on its own.
    return { bytes: await speakOnce(text, null), mime: "audio/wav" };
  } catch (error) {
    console.error("speech without locale failed", language, error);
    return null;
  }
}

export type Conversation =
  | { ok: true; heard: string; reply: string; audioBase64: string | null; audioMime: string }
  | { ok: false; problem: "unreadable" | "too_short" | "not_heard" };

// One turn with the traveller: hear (or read) them, work out the answer, speak it. Used by the phone and the web page.
export async function converse(
  input: z.output<typeof AskAssistantInput>,
  userId: string,
): Promise<Conversation> {
  let heard = input.text ?? "";
  if (input.audioBase64) {
    let audio: Uint8Array<ArrayBuffer>;
    try {
      audio = base64ToBytes(input.audioBase64);
    } catch {
      return { ok: false, problem: "unreadable" };
    }
    if (audio.length < 1024) return { ok: false, problem: "too_short" };
    heard = await listen(audio, input.audioMime ?? "audio/m4a", input.language);
    if (!heard) return { ok: false, problem: "not_heard" };
  }
  const reply = await think(input.language, input.history, heard, userId);
  if (!reply) throw new Error("assistant returned an empty reply");
  const speech = await speak(reply, input.language);
  return {
    ok: true,
    heard,
    reply,
    audioBase64: speech ? bytesToBase64(speech.bytes) : null,
    audioMime: speech?.mime ?? "audio/wav",
  };
}
