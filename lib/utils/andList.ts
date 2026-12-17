type AndWord = (key: string, options?: { defaultValue?: string; value0?: string; value1?: string }) => string

/** "Ana, Ben and Cleo". */
export const andList = (items: readonly string[], t?: AndWord) => {
  const prefix = items.slice(0, -1).join(", ")
  const last = items.at(-1) ?? ""
  if (items.length <= 1) return items.join("")
  if (!t) return `${prefix} and ${last}`
  return t("andListJoin", {
    defaultValue: `${prefix} and ${last}`,
    value0: items.slice(0, -1).join(t("andListSeparator", { defaultValue: ", " })),
    value1: last,
  })
}
