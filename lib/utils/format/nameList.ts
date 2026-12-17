/**
 * People's names as a sentence reads them: "Maya", "Maya and Jonas", "Maya,
 * Jonas and Sam", then "Maya, Jonas and 2 others" once there are more than
 * `max` + 1 (all are named when only one more would be left out). total counts
 * the unnamed too (a call's guests): "2 people". Shared by the typing
 * indicator, read receipts and components/ui/peopleLine.
 */
type NameListWord = (
  key: string,
  options?: { defaultValue?: string; value0?: string | number; value1?: string | number },
) => string

export function nameList(names: string[], max = 2, total = 0, t?: NameListWord): string {
  const [shown, rest] = nameParts(names, max, total)
  const separator = t ? t("listSeparator", { defaultValue: ", " }) : ", "
  if (!shown.length) {
    if (!rest) return ""
    if (!t) return `${rest} ${rest === 1 ? "person" : "people"}`
    return rest === 1
      ? t("personCountOne", { defaultValue: "1 person" })
      : t("personCountMany", { defaultValue: `${rest} people`, value0: rest })
  }
  if (!rest) {
    if (shown.length === 1) return shown[0]
    const joined = shown.slice(0, -1).join(separator)
    return t
      ? t("listAnd", { defaultValue: `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`, value0: joined, value1: shown[shown.length - 1] })
      : `${joined} and ${shown[shown.length - 1]}`
  }
  const joined = shown.join(separator)
  if (!t) return `${joined} and ${rest} ${rest === 1 ? "other" : "others"}`
  return rest === 1
    ? t("nameListOthersOne", { defaultValue: `${joined} and 1 other`, value0: joined })
    : t("nameListOthersMany", { defaultValue: `${joined} and ${rest} others`, value0: joined, value1: rest })
}

/** The names nameList writes, and how many it counts instead. Pure. */
export function nameParts(names: string[], max = 2, total = 0): [string[], number] {
  const list = names.filter(Boolean)
  const all = Math.max(total, list.length)
  const shown = all <= max + 1 ? list : list.slice(0, max)
  return [shown, all - shown.length]
}
