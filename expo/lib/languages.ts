import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import type { AskAssistantInput } from "./api.gen";

export type LanguageCode = AskAssistantInput["language"];

export interface Language {
  code: LanguageCode;
  /** The language's name in its own script. */
  own: string;
  english: string;
  /** A greeting in its own script, shown large on the first screen. */
  greeting: string;
}

// English and India's 22 scheduled languages, most spoken first.
export const LANGUAGES: Language[] = [
  { code: "hi", own: "हिन्दी", english: "Hindi", greeting: "नमस्ते" },
  { code: "en", own: "English", english: "English", greeting: "Hello" },
  { code: "bn", own: "বাংলা", english: "Bengali", greeting: "নমস্কার" },
  { code: "mr", own: "मराठी", english: "Marathi", greeting: "नमस्कार" },
  { code: "te", own: "తెలుగు", english: "Telugu", greeting: "నమస్కారం" },
  { code: "ta", own: "தமிழ்", english: "Tamil", greeting: "வணக்கம்" },
  { code: "gu", own: "ગુજરાતી", english: "Gujarati", greeting: "નમસ્તે" },
  { code: "ur", own: "اردو", english: "Urdu", greeting: "آداب" },
  { code: "kn", own: "ಕನ್ನಡ", english: "Kannada", greeting: "ನಮಸ್ಕಾರ" },
  { code: "or", own: "ଓଡ଼ିଆ", english: "Odia", greeting: "ନମସ୍କାର" },
  { code: "ml", own: "മലയാളം", english: "Malayalam", greeting: "നമസ്കാരം" },
  { code: "pa", own: "ਪੰਜਾਬੀ", english: "Punjabi", greeting: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ" },
  { code: "as", own: "অসমীয়া", english: "Assamese", greeting: "নমস্কাৰ" },
  { code: "mai", own: "मैथिली", english: "Maithili", greeting: "प्रणाम" },
  { code: "sat", own: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali", greeting: "ᱡᱚᱦᱟᱨ" },
  { code: "ks", own: "کٲشُر", english: "Kashmiri", greeting: "آداب" },
  { code: "ne", own: "नेपाली", english: "Nepali", greeting: "नमस्ते" },
  { code: "sd", own: "سنڌي", english: "Sindhi", greeting: "سلام" },
  { code: "kok", own: "कोंकणी", english: "Konkani", greeting: "नमस्कार" },
  { code: "doi", own: "डोगरी", english: "Dogri", greeting: "नमस्कार" },
  { code: "mni", own: "মৈতৈলোন্", english: "Manipuri", greeting: "খুরুমজরি" },
  { code: "brx", own: "बड़ो", english: "Bodo", greeting: "खुलुमबाय" },
  { code: "sa", own: "संस्कृतम्", english: "Sanskrit", greeting: "नमस्ते" },
];

const KEY = "raahi.language";
let current: LanguageCode = "hi";
const listeners = new Set<() => void>();

AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (saved && LANGUAGES.some((l) => l.code === saved)) {
      current = saved as LanguageCode;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export function setLanguage(code: LanguageCode) {
  current = code;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, code).catch(() => {});
}

export function useLanguage(): Language {
  const code = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;
}
