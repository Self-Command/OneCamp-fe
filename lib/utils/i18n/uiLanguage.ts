// Supplemental UI phrase catalog for languages whose upstream JSON only covers
// part of the interface (zh-CN). The catalog is fetched only when that language
// is active, and is applied to rendered text without changing component logic.

export const UI_LANGUAGE_STORAGE_KEY = "onecamp.uiLang"
export const CHINESE_UI_LANGUAGE = "zh-CN"

interface RawDictionary {
  version?: number
  phrases?: Record<string, string>
  templates?: Array<{ en: string; zh: string }>
}

type Token = { text: string } | { slot: number }

interface CompiledTemplate {
  regex: RegExp
  slots: number[]
  zhTokens: Token[]
  literalLength: number
}

export interface UiDictionary {
  phrases: Map<string, string>
  templatesByWord: Map<string, CompiledTemplate[]>
}

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

function tokensOf(text: string): Token[] {
  const parts = text.split(/\{\{(\d+)\}\}/g)
  const tokens: Token[] = []
  for (let index = 0; index < parts.length; index++) {
    if (index % 2 === 0) {
      if (parts[index]) tokens.push({ text: parts[index] })
    } else {
      tokens.push({ slot: Number(parts[index]) })
    }
  }
  return tokens
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function wordsOf(text: string): string[] {
  const words = new Set<string>()
  for (const match of text.matchAll(/[A-Za-z][A-Za-z']*/g)) {
    const word = match[0].toLowerCase()
    if (word.length >= 2) words.add(word)
  }
  return [...words]
}

function compileTemplate(en: string, zh: string): CompiledTemplate | null {
  const enTokens = tokensOf(en)
  const zhTokens = tokensOf(zh)
  let source = "^"
  const slots: number[] = []
  let literalLength = 0
  for (const token of enTokens) {
    if ("text" in token) {
      source += escapeRegExp(token.text)
      literalLength += token.text.length
    } else {
      source += "(.+?)"
      slots.push(token.slot)
    }
  }
  source += "$"
  if (literalLength < 2 || slots.length === 0) return null
  try {
    return { regex: new RegExp(source), slots, zhTokens, literalLength }
  } catch {
    return null
  }
}

export function compileUiDictionary(raw: RawDictionary): UiDictionary {
  const phrases = new Map<string, string>()
  for (const [key, value] of Object.entries(raw.phrases ?? {})) {
    if (typeof value === "string" && value) phrases.set(normalize(key), value)
  }
  const compiled: CompiledTemplate[] = []
  const templateWords = new Map<CompiledTemplate, string[]>()
  for (const item of raw.templates ?? []) {
    if (!item || typeof item.en !== "string" || typeof item.zh !== "string") continue
    const en = normalize(item.en)
    const template = compileTemplate(en, item.zh)
    if (!template) continue
    compiled.push(template)
    templateWords.set(template, wordsOf(en))
  }
  compiled.sort((a, b) => b.literalLength - a.literalLength)
  const templatesByWord = new Map<string, CompiledTemplate[]>()
  for (const template of compiled) {
    for (const word of templateWords.get(template) ?? []) {
      const bucket = templatesByWord.get(word) ?? []
      bucket.push(template)
      templatesByWord.set(word, bucket)
    }
  }
  return { phrases, templatesByWord }
}

function renderTemplate(template: CompiledTemplate, match: RegExpExecArray): string {
  const values = new Map<number, string>()
  template.slots.forEach((slot, index) => {
    if (!values.has(slot)) values.set(slot, match[index + 1] ?? "")
  })
  return template.zhTokens
    .map((token) => ("text" in token ? token.text : values.get(token.slot) ?? ""))
    .join("")
}

export function translateUiText(text: string, dictionary: UiDictionary): string | null {
  const normalized = normalize(text)
  if (!normalized) return null
  const exact = dictionary.phrases.get(normalized)
  if (exact !== undefined) return exact
  const candidateSet = new Set<CompiledTemplate>()
  for (const word of wordsOf(normalized)) {
    for (const template of dictionary.templatesByWord.get(word) ?? []) candidateSet.add(template)
  }
  if (candidateSet.size === 0) return null
  const candidates = candidateSet.size === 1 ? [...candidateSet] : [...candidateSet].sort((a, b) => b.literalLength - a.literalLength)
  for (const template of candidates) {
    const match = template.regex.exec(normalized)
    if (match) return renderTemplate(template, match)
  }
  return null
}

let dictionaryPromise: Promise<UiDictionary | null> | null = null
let profileLanguageRequested = false

export function markProfileLanguageRequested(): void {
  profileLanguageRequested = true
}

export function profileLanguageWasRequested(): boolean {
  return profileLanguageRequested
}

export function loadUiDictionary(language: string): Promise<UiDictionary | null> {
  if (language !== CHINESE_UI_LANGUAGE) return Promise.resolve(null)
  if (!dictionaryPromise) {
    dictionaryPromise = import("./locales/zh-CN/ui.json")
      .then((module) => compileUiDictionary(module.default as RawDictionary))
      .catch((error) => {
        dictionaryPromise = null
        throw error
      })
  }
  return dictionaryPromise
}
