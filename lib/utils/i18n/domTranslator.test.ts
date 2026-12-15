import { afterEach, describe, expect, it } from "vitest"
import { activateDomTranslation, type DomTranslationHandle } from "./domTranslator"
import { compileUiDictionary } from "./uiLanguage"
import realDictionary from "./locales/zh-CN/ui.json"

const dictionary = compileUiDictionary({
  phrases: {
    "Save changes": "保存更改",
    "Search messages…": "搜索消息…",
    "Sign in to": "登录到",
    "Continue": "继续",
    "or": "或",
    "Email": "邮箱地址",
    "of": "/",
  },
  templates: [
    { en: "{{0}} members", zh: "{{0}} 名成员" },
    { en: "Hello {{0}}, welcome", zh: "你好，{{0}}，欢迎" },
  ],
})

let handle: DomTranslationHandle | null = null

function flushMutations() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}

afterEach(() => {
  handle?.deactivate()
  handle = null
  document.body.innerHTML = ""
})

describe("activateDomTranslation", () => {
  it("translates text, templates and attributes, and leaves code and editors alone", async () => {
    document.body.innerHTML = `
      <button id="save">Save changes</button>
      <p id="count">12 members</p>
      <p id="hello">Hello Sam, welcome</p>
      <span id="search" title="Search messages…" aria-label="Search messages…"></span>
      <code id="code">Save changes</code>
      <pre id="pre">Save changes</pre>
      <div id="editor" contenteditable="true">Save changes</div>
      <p id="plain">Unrelated interface text</p>
    `
    handle = activateDomTranslation(dictionary)

    expect(document.getElementById("save")?.textContent).toBe("保存更改")
    expect(document.getElementById("count")?.textContent).toBe("12 名成员")
    expect(document.getElementById("hello")?.textContent).toBe("你好，Sam，欢迎")
    expect(document.getElementById("search")?.getAttribute("title")).toBe("搜索消息…")
    expect(document.getElementById("search")?.getAttribute("aria-label")).toBe("搜索消息…")
    expect(document.getElementById("code")?.textContent).toBe("Save changes")
    expect(document.getElementById("pre")?.textContent).toBe("Save changes")
    expect(document.getElementById("editor")?.textContent).toBe("Save changes")
    expect(document.getElementById("plain")?.textContent).toBe("Unrelated interface text")
  })

  it("translates newly added nodes and updates after a component writes fresh text", async () => {
    handle = activateDomTranslation(dictionary)
    const added = document.createElement("p")
    added.textContent = "Hello Ada, welcome"
    document.body.appendChild(added)
    await flushMutations()
    expect(added.textContent).toBe("你好，Ada，欢迎")

    added.firstChild!.nodeValue = "Save changes"
    await flushMutations()
    expect(added.textContent).toBe("保存更改")

    added.firstChild!.nodeValue = "Another English sentence"
    await flushMutations()
    expect(added.textContent).toBe("Another English sentence")
  })

  it("restores the original English text and attributes when deactivated", async () => {
    document.body.innerHTML = `<button id="save">Save changes</button><span id="search" title="Search messages…"></span>`
    handle = activateDomTranslation(dictionary)
    expect(document.getElementById("save")?.textContent).toBe("保存更改")
    handle.deactivate()
    handle = null
    expect(document.getElementById("save")?.textContent).toBe("Save changes")
    expect(document.getElementById("search")?.getAttribute("title")).toBe("Search messages…")
  })

  it("covers the shipped zh-CN catalog, including templates used by the interface", () => {
    const dict = compileUiDictionary(realDictionary)
    document.body.innerHTML = `
      <h1 id="title">Sign in</h1>
      <button id="google">Continue with Google</button>
      <p id="account">Already have an account?</p>
      <p id="count">12 members</p>
      <span id="settings" aria-label="Settings"></span>
    `
    handle = activateDomTranslation(dict)
    expect(document.getElementById("title")?.textContent).toBe("登录")
    expect(document.getElementById("google")?.textContent).toBe("使用 Google 继续")
    expect(document.getElementById("account")?.textContent).toBe("已有账户？")
    expect(document.getElementById("count")?.textContent).toBe("12 名成员")
    expect(document.getElementById("settings")?.getAttribute("aria-label")).toBe("设置")
  })

  it("keeps spaces beside Latin brands and numbers while joining Chinese fragments", () => {
    document.body.innerHTML = `
      <p id="brand"><span>Sign in to </span><span>OneCamp</span></p>
      <p id="inline"><span>Continue </span><span>or</span><span> Email</span></p>
      <p id="count"><span>10 </span><span>of</span><span> 25</span></p>
    `
    handle = activateDomTranslation(dictionary)
    expect(document.getElementById("brand")?.textContent).toBe("登录到 OneCamp")
    expect(document.getElementById("inline")?.textContent).toBe("继续或邮箱地址")
    expect(document.getElementById("count")?.textContent).toBe("10 / 25")
  })
})
