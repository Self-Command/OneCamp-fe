import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { cleanup, render, waitFor } from "@testing-library/react"

const state = vi.hoisted(() => ({
  profile: undefined as unknown,
  keys: [] as string[],
  loaded: [] as string[],
}))

vi.mock("swr", () => ({
  default: (key: string | null) => {
    state.keys.push(key ?? "")
    return { data: key ? state.profile : undefined }
  },
}))

vi.mock("@/lib/utils/i18n/languages", () => ({
  loadLanguage: async (lng: string) => {
    state.loaded.push(lng)
    return true
  },
}))

beforeAll(async () => {
  await import("@/components/language/LanguageSync")
})

afterEach(() => {
  cleanup()
  state.profile = undefined
  state.keys.length = 0
  state.loaded.length = 0
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function mount() {
  const { LanguageSync } = await import("@/components/language/LanguageSync")
  return { view: render(<LanguageSync />), LanguageSync }
}

describe("the saved app language", () => {
  it("is loaded from the profile cache and follows a saved change", async () => {
    state.profile = { data: { user_app_lang: "zh-CN" } }
    const { view, LanguageSync } = await mount()
    await waitFor(() => expect(state.loaded).toEqual(["zh-CN"]))

    state.profile = { data: { user_app_lang: "en" } }
    view.rerender(<LanguageSync />)
    await waitFor(() => expect(state.loaded).toEqual(["zh-CN", "en"]))
  })

  it("is ignored on the shared demo account", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "true")
    state.profile = { data: { user_app_lang: "zh-CN" } }
    await mount()
    expect(state.keys.every((key) => key === "")).toBe(true)
    expect(state.loaded).toEqual([])
  })
})
