import { generateSpeech, streamResponse, transcribeAudio } from "@lovable.dev/ai-gateway";

import type { LanguageCode } from "./api-schemas/assistant";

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

export async function listen(audio: Uint8Array<ArrayBuffer>, mime: string, language: LanguageCode): Promise<string> {
  const file = new File([audio], `speech.${extensionFor(mime)}`, { type: mime });
  const hint = LANGUAGES[language].hint;
  const result = await transcribeAudio({
    model: "openai/gpt-transcribe",
    file,
    ...(hint ? { language: hint } : {}),
  });
  return (typeof result === "string" ? result : result.text).trim();
}

function instructions(language: LanguageCode): string {
  return [
    "You are a spoken travel companion for people in India whose journey has connections: one train or bus, then another.",
    `Reply only in ${LANGUAGES[language].name}, in its own script, however the traveller wrote or spoke.`,
    "Your reply is read aloud. Use two or three short sentences, plain words, no lists, no symbols, no markdown. Say times the way people say them.",
    "What you can do now: listen to the journey the traveller describes, work out whether a connection can still be caught, and talk through what to do next.",
    "Working out a connection: the gap is the next departure time minus the new arrival time of the earlier leg. If the earlier leg is cancelled, the connection is cancelled. If the gap is below zero, the connection is broken. If the gap is smaller than the time the traveller needs to change (ask them; assume 20 minutes if they do not say, and tell them you assumed it), the connection is at risk. Otherwise it is safe. Say the gap in minutes.",
    "If a time you need is missing, ask one short question for it.",
    "What you cannot do yet, and must say plainly when it comes up: you have no live train or bus timings, delays or fares; you cannot save a journey or keep watching it in the background; you cannot send alerts or book tickets. Never invent a train, bus, departure time, platform, delay or price. If asked for another route, say you cannot look up real services yet and suggest they check the official enquiry, then offer to work out the new connection once they tell you its times.",
    "Do not discuss anything unrelated to travel; steer back kindly in one sentence.",
  ].join("\n");
}

export async function think(
  language: LanguageCode,
  history: { role: "user" | "assistant"; text: string }[],
  said: string,
): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: instructions(language),
    // A spoken reply has to come quickly; the sums here are small.
    reasoning: { effort: "low" },
    input: [
      ...history.map((turn) => ({ role: turn.role, content: turn.text })),
      { role: "user" as const, content: said },
    ],
  });
  let reply = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") reply += event.delta;
  }
  return reply.trim();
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

// Returns WAV bytes, or null when no voice could be made for this language.
export async function speak(text: string, language: LanguageCode): Promise<Uint8Array | null> {
  try {
    return await speakOnce(text, LANGUAGES[language].speech);
  } catch (error) {
    console.error("speech with locale failed", language, error);
  }
  try {
    // Some locales are unknown to the voice; it can still read the script on its own.
    return await speakOnce(text, null);
  } catch (error) {
    console.error("speech without locale failed", language, error);
    return null;
  }
}
