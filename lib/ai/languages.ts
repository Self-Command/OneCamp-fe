/** The languages the AI offers first, by their English names: a doc's Translate (any other can be typed) and captions (meet-06). */
export const AI_LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Italian",
  "Dutch",
  "Hindi",
  "Japanese",
  "Korean",
  "Chinese (Simplified)",
  "Arabic",
] as const

export const AI_LANGUAGE_KEYS: Record<(typeof AI_LANGUAGES)[number], string> = {
  English: "languageEnglish",
  Spanish: "languageSpanish",
  French: "languageFrench",
  German: "languageGerman",
  Portuguese: "languagePortuguese",
  Italian: "languageItalian",
  Dutch: "languageDutch",
  Hindi: "languageHindi",
  Japanese: "languageJapanese",
  Korean: "languageKorean",
  "Chinese (Simplified)": "languageChineseSimplified",
  Arabic: "languageArabic",
}
