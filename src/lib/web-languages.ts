// Alert languages offered on the web page; codes match api-schemas/assistant.ts.
import type { LanguageCode } from "./api-schemas/assistant";

export const WEB_LANGUAGES: { code: LanguageCode; own: string; english: string }[] = [
  { code: "en", own: "English", english: "English" },
  { code: "hi", own: "हिन्दी", english: "Hindi" },
  { code: "bn", own: "বাংলা", english: "Bengali" },
  { code: "mr", own: "मराठी", english: "Marathi" },
  { code: "te", own: "తెలుగు", english: "Telugu" },
  { code: "ta", own: "தமிழ்", english: "Tamil" },
  { code: "gu", own: "ગુજરાતી", english: "Gujarati" },
  { code: "ur", own: "اردو", english: "Urdu" },
  { code: "kn", own: "ಕನ್ನಡ", english: "Kannada" },
  { code: "or", own: "ଓଡ଼ିଆ", english: "Odia" },
  { code: "ml", own: "മലയാളം", english: "Malayalam" },
  { code: "pa", own: "ਪੰਜਾਬੀ", english: "Punjabi" },
  { code: "as", own: "অসমীয়া", english: "Assamese" },
  { code: "mai", own: "मैथिली", english: "Maithili" },
  { code: "sat", own: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali" },
  { code: "ks", own: "کٲشُر", english: "Kashmiri" },
  { code: "ne", own: "नेपाली", english: "Nepali" },
  { code: "sd", own: "سنڌي", english: "Sindhi" },
  { code: "kok", own: "कोंकणी", english: "Konkani" },
  { code: "doi", own: "डोगरी", english: "Dogri" },
  { code: "mni", own: "মৈতৈলোন্", english: "Manipuri" },
  { code: "brx", own: "बड़ो", english: "Bodo" },
  { code: "sa", own: "संस्कृतम्", english: "Sanskrit" },
];
