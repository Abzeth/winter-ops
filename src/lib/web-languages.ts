// Alert languages offered on the web page; codes match api-schemas/assistant.ts.
import type { LanguageCode } from "./api-schemas/assistant";

export const WEB_LANGUAGES: {
  code: LanguageCode;
  own: string;
  english: string;
  greeting: string;
}[] = [
  { code: "en", own: "English", english: "English", greeting: "Hello" },
  { code: "hi", own: "हिन्दी", english: "Hindi", greeting: "नमस्ते" },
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
