"use client"
import { useTranslation } from "@/lib/utils/i18n"

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxField, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox"
import { appLangList, appLanguage } from "@/types/appLanguages"

/** The languages by their names, as people look for them ("English (US)" beside "English (Australia)"). */
const LANGUAGES = Object.values(appLangList).sort((a, b) => a.name.localeCompare(b.name))

const LANGUAGE_NAME_KEYS: Record<string, string> = {
    ar: "languageArabic",
    be: "languageBelarusian",
    bg: "languageBulgarian",
    ca: "languageCatalan",
    cs: "languageCzech",
    da: "languageDanish",
    de: "languageGerman",
    el: "languageGreek",
    "en-AU": "languageEnglishAustralia",
    en: "languageEnglishUS",
    es: "languageSpanish",
    et: "languageEstonian",
    eu: "languageBasque",
    fi: "languageFinnish",
    fr: "languageFrench",
    he: "languageHebrew",
    hi: "languageHindi",
    it: "languageItalian",
    ja: "languageJapanese",
    nl: "languageDutch",
    pt: "languagePortuguese",
    ru: "languageRussian",
    sv: "languageSwedish",
    "zh-CN": "languageChineseSimplified",
}

interface AppLanguageComboboxProps {
    userLang?: string;
    onLangChange: (c: string) => void;
    /** From <FormControl>: ties the field's label, help and error to the trigger. */
    id?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
}

/**
 * The language field. It sits in a grid of text inputs, so it is the
 * combobox's field (components/ui/combobox): an input's height (44px on a
 * phone, 32px from md up), surface and halo, with the value in the field's
 * normal weight.
 */
export function AppLanguageCombobox({ userLang, onLangChange, ...control }: AppLanguageComboboxProps) {
    const { t: i18nT } = useTranslation()
    const current = appLanguage(userLang)
    const nameOf = (code: string, fallback: string) => {
        const key = LANGUAGE_NAME_KEYS[code]
        return key ? i18nT(key, { defaultValue: fallback }) : fallback
    }

    return (
        <Combobox>
            <ComboboxField {...control} placeholder={i18nT("chooseALanguage")}>
                {current ? nameOf(current.code, current.name) : null}
            </ComboboxField>
            <ComboboxContent label={i18nT("language")} selected={current?.code}>
                <ComboboxInput placeholder={i18nT("findALanguage")} />
                <ComboboxList>
                    <ComboboxEmpty>{i18nT("noLanguageByThatNamePeriod")}</ComboboxEmpty>
                    {LANGUAGES.map((e) => {
                        const name = nameOf(e.code, e.name)
                        return (
                            <ComboboxItem key={e.code} value={e.code} keywords={[e.name, name]} checked={current?.code === e.code} onSelect={onLangChange}>
                                {name}
                            </ComboboxItem>
                        )
                    })}
                </ComboboxList>
            </ComboboxContent>
        </Combobox>
    )
}
