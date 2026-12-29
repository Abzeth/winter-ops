import { streamResponse } from "@lovable.dev/ai-gateway";

import type { LanguageCode } from "./api-schemas/assistant";
import { LANGUAGES, bytesToBase64, speak } from "./assistant.server";
import { liveAlertText, type LiveSpeech } from "./live-text";

export interface SpokenAlert {
  text: string;
  // Base64 audio in audioMime's format; null when no voice could be made.
  audioBase64: string | null;
  audioMime: string;
}

async function translate(english: string, language: LanguageCode): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    reasoning: { effort: "low" },
    instructions: `Translate this travel alert into ${LANGUAGES[language].name}, in its own script. It will be read aloud: plain words, no symbols, no markdown. Keep every time, number and price exactly. Reply with the translation only.`,
    input: [{ role: "user", content: english }],
  });
  let out = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") out += event.delta;
  }
  const text = out.trim();
  if (!text) throw new Error("alert translation came back empty");
  return text;
}

// A live two-train check read aloud: worded here from the checked result's fields, not from free text.
export async function makeSpokenLiveResult(
  result: LiveSpeech,
  language: LanguageCode,
): Promise<SpokenAlert> {
  return voiced(liveAlertText(result), language);
}

async function voiced(english: string, language: LanguageCode): Promise<SpokenAlert> {
  const text = language === "en" ? english : await translate(english, language);
  const audio = await speak(text, language);
  return {
    text,
    audioBase64: audio ? bytesToBase64(audio.bytes) : null,
    audioMime: audio?.mime ?? "audio/wav",
  };
}
