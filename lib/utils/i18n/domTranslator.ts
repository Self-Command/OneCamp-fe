// Applies the supplemental Chinese phrase catalog to rendered DOM text and
// user-facing attributes. Only active while zh-CN is selected: English, other
// locales and all application state remain untouched.

import { translateUiText, type UiDictionary } from "./uiLanguage"

export interface DomTranslationHandle {
  deactivate(): void
}

const TEXT_SKIP_SELECTOR = [
  "script",
  "style",
  "noscript",
  "template",
  "code",
  "pre",
  "kbd",
  "samp",
  "textarea",
  "input",
  '[contenteditable]:not([contenteditable="false"])',
  ".ProseMirror",
  ".cm-editor",
  ".monaco-editor",
  ".excalidraw",
  "[data-no-translate]",
].join(",")

const ATTR_SKIP_SELECTOR = [
  "script",
  "style",
  "noscript",
  "template",
  "code",
  "pre",
  ".monaco-editor",
  "[data-no-translate]",
].join(",")

const TRANSLATED_ATTRS = [
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "aria-description",
  "aria-placeholder",
  "aria-valuetext",
  "aria-roledescription",
]

interface TextRecord {
  original: string
  translated: string
}

interface AttrRecord {
  original: string
  translated: string
}

const CJK_START = /^[\u3400-\u9fff]/
const CJK_END = /[\u3400-\u9fff]$/
const ASCII_ALNUM = /[A-Za-z0-9]/
const INLINE_TAGS = new Set(["SPAN", "A", "STRONG", "B", "EM", "I", "U", "SMALL", "MARK", "SUB", "SUP", "BUTTON", "LABEL"])

function excludedTextParent(element: Element | null): boolean {
  if (!element) return true
  const head = element.closest("head")
  if (head && !element.closest("title")) return true
  return Boolean(element.closest(TEXT_SKIP_SELECTOR))
}

function excludedAttrElement(element: Element): boolean {
  if (element.closest("head")) return true
  return Boolean(element.closest(ATTR_SKIP_SELECTOR))
}

export function activateDomTranslation(dictionary: UiDictionary): DomTranslationHandle {
  if (typeof window === "undefined" || typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return { deactivate() {} }
  }

  const textRecords = new Map<Text, TextRecord>()
  const attrRecords = new Map<Element, Map<string, AttrRecord>>()
  let active = true

  function textOfSibling(node: Node, direction: "prev" | "next"): string {
    if (node.nodeType === Node.TEXT_NODE) return (node as Text).nodeValue?.trim() ?? ""
    if (node.nodeType !== Node.ELEMENT_NODE) return ""
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    const collected: string[] = []
    let current = walker.nextNode() as Text | null
    while (current) {
      const text = (current.nodeValue ?? "").trim()
      if (text) {
        collected.push(text)
        if (direction === "next") break
      }
      current = walker.nextNode() as Text | null
    }
    return collected.length ? (direction === "next" ? collected[0] : collected[collected.length - 1]) : ""
  }

  function adjacentText(node: Text, direction: "prev" | "next"): string {
    let current: Node = node
    while (true) {
      let sibling: ChildNode | null = direction === "prev" ? current.previousSibling : current.nextSibling
      while (sibling) {
        const text = textOfSibling(sibling, direction)
        if (text) return text
        sibling = direction === "prev" ? sibling.previousSibling : sibling.nextSibling
      }
      const parent = current.parentElement
      if (!parent || !INLINE_TAGS.has(parent.tagName)) return ""
      current = parent
    }
  }

  function adjacentChar(node: Text, direction: "prev" | "next"): string {
    const text = adjacentText(node, direction)
    if (!text) return ""
    return direction === "prev" ? text.slice(-1) : text.charAt(0)
  }

  function neighborBecomesCjk(node: Text, direction: "prev" | "next"): boolean {
    const raw = adjacentText(node, direction)
    if (!raw) return false
    const translated = translateUiText(raw, dictionary)
    if (!translated) return false
    return direction === "prev" ? CJK_END.test(translated) : CJK_START.test(translated)
  }

  function translateText(node: Text): void {
    if (!active) return
    const raw = node.nodeValue ?? ""
    const existing = textRecords.get(node)
    if (existing && existing.translated === raw) return
    if (existing) textRecords.delete(node)
    if (!raw.trim() || !/[A-Za-z]{2}/.test(raw)) return
    if (excludedTextParent(node.parentElement)) return
    const translated = translateUiText(raw, dictionary)
    if (!translated) return
    const leading = raw.match(/^\s*/)?.[0] ?? ""
    const trailing = raw.match(/\s*$/)?.[0] ?? ""
    const startsCjk = CJK_START.test(translated)
    const endsCjk = CJK_END.test(translated)
    // Keep a boundary space when a Chinese fragment meets a Latin brand or
    // number (e.g. "Sign in to " + "<span>OneCamp</span>"); drop it between
    // Chinese fragments so inline sentences read naturally.
    const keepLeft = !startsCjk || (!neighborBecomesCjk(node, "prev") && ASCII_ALNUM.test(adjacentChar(node, "prev")))
    const keepRight = !endsCjk || (!neighborBecomesCjk(node, "next") && ASCII_ALNUM.test(adjacentChar(node, "next")))
    const left = keepLeft ? leading : ""
    const right = keepRight ? trailing : ""
    const rendered = left + translated + right
    if (rendered === raw) return
    textRecords.set(node, { original: raw, translated: rendered })
    node.nodeValue = rendered
  }

  function translateAttr(element: Element, name: string): void {
    if (!active || excludedAttrElement(element)) return
    const raw = element.getAttribute(name)
    const existingMap = attrRecords.get(element)
    const existing = existingMap?.get(name)
    if (existing && existing.translated === raw) return
    if (existing) {
      existingMap?.delete(name)
      if (existingMap && existingMap.size === 0) attrRecords.delete(element)
    }
    if (!raw || !raw.trim() || !/[A-Za-z]{2}/.test(raw)) return
    const translated = translateUiText(raw, dictionary)
    if (!translated || translated === raw) return
    const leading = raw.match(/^\s*/)?.[0] ?? ""
    const trailing = raw.match(/\s*$/)?.[0] ?? ""
    const rendered = leading + translated + trailing
    if (rendered === raw) return
    const nextMap = attrRecords.get(element) ?? new Map<string, AttrRecord>()
    nextMap.set(name, { original: raw, translated: rendered })
    attrRecords.set(element, nextMap)
    element.setAttribute(name, rendered)
  }

  function translateElement(element: Element): void {
    for (const attr of TRANSLATED_ATTRS) {
      if (element.hasAttribute(attr)) translateAttr(element, attr)
    }
  }

  function translateTree(root: Element): void {
    if (!active) return
    if (root.tagName === "TITLE" && root.firstChild?.nodeType === Node.TEXT_NODE) {
      translateText(root.firstChild as Text)
    }
    translateElement(root)
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    let current = walker.nextNode()
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) translateText(current as Text)
      else if (current.nodeType === Node.ELEMENT_NODE) translateElement(current as Element)
      current = walker.nextNode()
    }
  }

  function cleanupTree(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      textRecords.delete(node as Text)
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    attrRecords.delete(node as Element)
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    let current = walker.nextNode()
    while (current) {
      if (current.nodeType === Node.TEXT_NODE) textRecords.delete(current as Text)
      else if (current.nodeType === Node.ELEMENT_NODE) attrRecords.delete(current as Element)
      current = walker.nextNode()
    }
  }

  function handleMutations(mutations: MutationRecord[]): void {
    if (!active) return
    for (const mutation of mutations) {
      if (mutation.type === "childList") {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) translateText(node as Text)
          else if (node.nodeType === Node.ELEMENT_NODE) translateTree(node as Element)
        }
        for (const node of mutation.removedNodes) cleanupTree(node)
      } else if (mutation.type === "characterData") {
        if (mutation.target.nodeType === Node.TEXT_NODE) translateText(mutation.target as Text)
      } else if (mutation.type === "attributes" && mutation.target.nodeType === Node.ELEMENT_NODE) {
        translateAttr(mutation.target as Element, mutation.attributeName ?? "")
      }
    }
  }

  if (document.body) translateTree(document.body)
  const title = document.querySelector("title")
  if (title) translateTree(title)

  const observer = new MutationObserver(handleMutations)
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATED_ATTRS,
  })

  return {
    deactivate() {
      if (!active) return
      active = false
      observer.disconnect()
      for (const [node, record] of textRecords) {
        if (node.nodeValue === record.translated) node.nodeValue = record.original
      }
      textRecords.clear()
      for (const [element, attrs] of attrRecords) {
        for (const [name, record] of attrs) {
          if (element.getAttribute(name) === record.translated) element.setAttribute(name, record.original)
        }
      }
      attrRecords.clear()
    },
  }
}
