# OneCamp Frontend i18n Rules

This file records the project's existing i18n contract, extracted from the
official implementation and its guard tests. It applies to every change under
`OneCamp-fe/`. Follow it before touching any user-visible copy.

## Previous mistakes: prohibited from being repeated

These mistakes were made during earlier i18n work. They are hard prohibitions,
not suggestions.

- **No DOM translation bridge, ever.** Do not add or restore `domTranslator.ts`,
  `LanguageRuntime.tsx`, `MutationObserver` translators, `textContent` or
  attribute rewriting, global translation overlays, or any runtime mechanism
  that translates already-rendered HTML. Earlier work did this; it is not the
  official i18n implementation and risks UI hangs.
- **No unofficial i18n helpers.** Do not add a `translate()` helper or any
  second translation runtime to `lib/utils/i18n/`. Use only the official
  `useTranslation()` / `t()` and `useWord()` APIs and keep the official i18n
  core implementation unchanged.
- **Do not edit other locales for this work.** Earlier work must not be
  repeated by adding Chinese strings to English source or modifying other
  language files. Add keys only to `locales/en/en.json` and
  `locales/zh-CN/zh-CN.json`.
- **Do not call a bulk codemod "strict" or "complete" by default.** A scripted
  AST replacement is not proof of compliance. Its hook placement, imports, key
  names, dynamic strings, server/client boundaries, and translations must be
  reviewed and the full guards plus a production build must pass before making
  that claim.
- **Do not hide guard failures.** Never bypass `app/firstLoad.test.ts`,
  `app/glossaryGuard.test.ts`, or other guards with a hidden import, lazy-load
  trick, or DOM workaround. If an official guard truly requires a budget or
  architecture change, make it explicit and measured.
- **Never misrepresent this file as upstream documentation.** This `AGENTS.md`
  was derived from the official code and tests; it is not an official OneCamp
  repository file.
- **Report facts separately from assumptions.** When giving a status update,
  explicitly distinguish: (1) whether the official API is being used,
  (2) whether coverage is complete, (3) which checks were actually run and
  passed, and (4) whether changes were committed, pushed, built, released, and
  deployed. Do not use "strict", "complete", "done", or "verified" for work
  that is only partially implemented or partially tested.
- **Do not commit, push, release, or deploy unverified translation work.** Do
  not present local uncommitted changes as shipped code.

## Non-negotiable rules

- Use the official module `lib/utils/i18n` for every translation. Do not add a
  second i18n library and do not import `i18next` or `react-i18next` directly
  outside `lib/utils/i18n/`.
- Translate in source code with `useTranslation()` / `t()` or `useWord()`.
  **Do not add global DOM text translation, MutationObserver-based translators,
  attribute rewriting, or any runtime overlay that changes rendered DOM.**
- Keep English as the default and fallback language. Never replace English
  source copy with Chinese and never make English depend on Chinese.
- Keep all existing locale files intact. Only add new translation keys to
  `locales/en/en.json` and `locales/zh-CN/zh-CN.json`; other languages fall back
  to English automatically. Do not edit another language's file to add Chinese
  work.
- Every new key must exist in both `en.json` and `zh-CN.json` with the same key
  name. `lib/utils/i18n/languages.test.ts` enforces exact key parity.
- Do not translate logic identifiers, API fields, routes, storage keys, CSS
  classes, event names, enum values, user content, or backend data. Translate
  only copy a person reads or hears.
- A translation must never change application behavior, permissions, IDs,
  sorting keys, URLs, email addresses, API payloads, or analytics names.

## Official architecture (read before editing)

- `lib/utils/i18n/index.ts`
  - Initializes the single i18next instance with English synchronously.
  - Exports `useTranslation()` which subscribes through
    `useSyncExternalStore` and returns `{ t }`, where `t` is the shared
    `i18n.t`.
  - Exports `useWord(key, fallback)` for components that already receive a
    display fallback and only need to translate a known key.
  - Uses `fallbackLng: "en"`, `returnEmptyString: false`, and
    `parseMissingKeyHandler`. An empty translation falls back to English.
- `lib/utils/i18n/languages.ts`
  - `LANGUAGE_LOADERS` maps each non-English locale code to a dynamic JSON
    import. English is the only statically imported locale.
  - `loadLanguage(lng)` lazily loads the JSON chunk, registers it, calls
    `i18n.changeLanguage(lng)`, and sets `document.documentElement.lang`.
  - Adding a language requires `locales/<code>/<code>.json`, a loader entry,
    and the official tests. `languages.test.ts` checks that every directory on
    disk has a loader and that non-English files are not statically imported.
- `components/language/LanguageSync.tsx`
  - Reads `user_app_lang` from the signed-in member's profile and calls
    `loadLanguage`. The profile is the source of truth for a member's language.
- `locales/en/en.json`
  - Source copy and fallback. Keep existing keys and values unchanged unless
    the English copy itself is intentionally being fixed.
- `locales/zh-CN/zh-CN.json`
  - Simplified Chinese translations. Keys must match `en.json` exactly.

## Component integration pattern

Use the hook only in a React component/custom hook (client-side code), at the
top level of the component, never conditionally:

```tsx
import { useTranslation } from "@/lib/utils/i18n"

export function Example({ count }: { count: number }) {
  const { t } = useTranslation()
  return <button>{t("saveChanges")}</button>
}
```

- Wrap static JSX text with `{t("key")}`.
- Wrap visible attributes and placeholders with `t("key")`, for example
  `placeholder={t("searchPlaceholder")}` and `aria-label={t("close")}`.
- For a status or enum whose label is supplied by a map, use the official
  pattern:
  `useWord(isKnownStatus ? status.value : "", status.label ?? "")`.
- For interpolation use i18next placeholders in the JSON value and pass the
  values from code:
  - JSON: `"inviteCount": "Invited {{count}} people"`
  - Code: `t("inviteCount", { count })`
  - Never concatenate translated fragments to assemble a sentence.
- Event handlers, `toast(...)` calls, validation messages and modal copy inside
  a component can use the same `t` from that component's hook.
- Do not call `t()` at module top level. Module-level label/config tables must
  keep stable keys or resolve labels during render; otherwise they freeze the
  language at import time.
- Do not add hooks to server-only route modules containing `metadata`,
  `generateMetadata` or async server logic. Extract copy into a client child
  component or handle that route separately.
- Nested helper components that render their own UI should get their own
  `useTranslation()` call. Helpers that are plain functions should receive
  already-translated strings or resolve keys at the component that renders them.

## Key and value conventions

- Keys are flat camelCase identifiers, matching the existing `en.json` style
  (for example `saveChanges`, `searchPlaceholder`, `inviteCount`). Keep them
  stable and descriptive; do not use English sentences, paths, or dots as keys.
- Add the English source value to `en.json` and the Chinese value to
  `zh-CN.json` in the same change. The English value must remain the exact
  original English wording.
- Use `{{name}}` interpolation tokens, never `%s` or manual string splitting.
- Do not render a translation key as visible text. A string that looks like a
  key must be passed through `t(...)`; bare `("key")` expressions are rejected
  by `lib/utils/i18n/rawKeys.test.ts` and `app/translationKeys.test.ts`.
- Keep punctuation and whitespace natural in each language. English copy must
  pass the existing English copy guards; Chinese copy should not contain
  leftover English fragments unless the term is a product/brand name.

## Existing English copy guards

Run these guards after changing copy or locale JSON:

- `app/copyRules.test.ts`: no version numbers in user-visible copy; never
  "compliant", "compliance" or "certified".
- `app/visibleCopy.test.ts`: no em dash (`—`) or spaced double hyphen (` -- `)
  as sentence punctuation. A lone `—` in an empty value is allowed.
- `app/britishSpelling.test.ts`: English copy uses the project's British/Indian
  spelling (summarise, colour, cancelled, organise, favourite, etc.), while
  identifiers and API keys keep their technical spelling.
- `app/glossaryGuard.test.ts`: use the current term from `lib/glossary.ts` and
  `lib/glossaryAi.ts`; retired synonyms fail. Do not reintroduce retired words
  in English or Chinese copy.
- `app/translationKeys.test.ts`: keys must never be rendered as raw strings.

## Performance and bundle guards

- `app/firstLoad.test.ts` currently treats `i18next` as a heavy dependency of
  the signed-in first screen (`app/layout.tsx`, `app/app/layout.tsx`,
  `app/app/home/page.tsx`). Official i18n is deliberately loaded by the task
  views/profile card, not by the whole shell.
- Do not bypass these guards with DOM tricks. If complete translation genuinely
  requires i18n on the first screen, make that a deliberate, documented budget
  change with the guard/ceiling update and measure the bundle, rather than
  hiding the import or mutating rendered DOM.
- `lib/lazy/lazyStaticGuard` and `scripts/fluidity/route-ceilings.json` protect
  chunk boundaries and route size. Keep locale JSON lazy and do not import all
  locales statically.

## Required validation before a translation change is complete

Run the i18n and copy guards (on Linux/CI, where the official build runs):

```bash
pnpm vitest run lib/utils/i18n types/userLanguages.test.ts app/translationKeys.test.ts app/copyRules.test.ts app/visibleCopy.test.ts app/britishSpelling.test.ts app/glossaryGuard.test.ts
```

Also run the production build (`pnpm build`) or the GitHub Actions build before
deploying. Do not claim a translation is complete while source copy remains
hardcoded, while `en.json` / `zh-CN.json` keys differ, or while any existing
language's file was overwritten.

## Translation workflow

1. Locate the visible strings in the component/module. Exclude identifiers,
   data, user content and backend values.
2. Add the same new key to `en.json` (original English) and `zh-CN.json`
   (Simplified Chinese), using interpolation for dynamic values.
3. Refactor the source to read through `useTranslation()` / `t()` or `useWord()`.
   Keep hooks unconditional and inside client components.
4. Check that English still renders exactly as before when language is `en`,
   and that `zh-CN` switches immediately when the profile language changes.
5. Run the guards above and a production build. Update documentation/tests only
   when the change requires it; never work around a failing guard with a
   runtime DOM translator.
