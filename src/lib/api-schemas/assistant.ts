import { z } from "zod/v4";

// Every language the assistant speaks: English plus India's 22 scheduled languages.
export const LANGUAGE_CODES = [
  "en", "hi", "bn", "te", "mr", "ta", "ur", "gu", "kn", "ml", "or", "pa",
  "as", "mai", "sa", "ne", "kok", "sd", "doi", "ks", "mni", "brx", "sat",
] as const;

export const LanguageCode = z.enum(LANGUAGE_CODES);
export type LanguageCode = z.infer<typeof LanguageCode>;

export const AssistantTurn = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(2000),
});

export const AskAssistantInput = z
  .object({
    language: LanguageCode,
    // A short recording, base64. About 30 seconds at most.
    audioBase64: z.string().min(1).max(4_000_000).optional(),
    audioMime: z.string().max(60).optional(),
    // Typed instead of spoken.
    text: z.string().trim().min(1).max(500).optional(),
    history: z.array(AssistantTurn).max(12).default([]),
  })
  .refine((v) => Boolean(v.audioBase64) !== Boolean(v.text), {
    message: "Send either a recording or typed text",
  });

export const AskAssistantOutput = z.object({
  // What the assistant understood the traveller to say.
  heard: z.string(),
  reply: z.string(),
  // Spoken reply, base64, in the format audioMime names (WAV or MP3); null when speech could not be made.
  audioBase64: z.string().nullable(),
  audioMime: z.string(),
});
