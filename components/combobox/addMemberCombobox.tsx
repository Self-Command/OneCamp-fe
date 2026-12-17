"use client"
import { useTranslation } from "@/lib/utils/i18n";

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxField, ComboboxInput, ComboboxList } from "@/components/ui/combobox"
import { UserComboboxItem } from "@/components/combobox/userComboboxItem"
import { useFetch } from "@/hooks/useFetch"
import { displayNameOf } from "@/lib/personName"
import type { UserListInterfaceResp } from "@/types/user"

interface AddMemberComboboxProps {
    /** Who can be added (those not in it yet). */
    url: string
    onAdd: (userUuid: string) => void | Promise<void>
    /** The filter's words, for who is offered ("Find someone in the team…"). */
    searchPlaceholder?: string
    empty?: string
    /** Inside a dialog or a sheet: the list draws in it, so it scrolls. */
    portalled?: boolean
}

/** Add someone to a project, a team or a channel: choose them, then Add member. */
export function AddMemberCombobox({ url, onAdd, searchPlaceholder, empty, portalled = true }: AddMemberComboboxProps) {
      const { t: i18nT } = useTranslation();
    
    const [chosen, setChosen] = React.useState("")
    const people = useFetch<UserListInterfaceResp>(url)
    const users = people.data?.users ?? []
    const person = users.find((u) => u.user_uuid === chosen)

    const add = async () => {
        if (!chosen) return
        await onAdd(chosen)
        setChosen("")
        void people.mutate()
    }

    return (
        <div className="flex items-center gap-2">
            <Combobox>
                <ComboboxField aria-label={i18nT("personToAdd")} placeholder={i18nT("addAPerson")} className="min-w-0 flex-1 sm:max-w-[16rem]">
                    {person ? displayNameOf(person) : undefined}
                </ComboboxField>
                <ComboboxContent label={i18nT("peopleToAdd")} portalled={portalled} selected={chosen || undefined}>
                    <ComboboxInput placeholder={searchPlaceholder ?? i18nT("findSomeone")} />
                    <ComboboxList>
                        <ComboboxEmpty>{people.isLoading ? i18nT("loadingPeople") : empty ?? i18nT("nobodyByThatName")}</ComboboxEmpty>
                        {users.map((user) => (
                            <UserComboboxItem
                                key={user.user_uuid}
                                userUuid={user.user_uuid}
                                userName={displayNameOf(user)}
                                userFullName={user.user_full_name}
                                userHandle={user.user_handle}
                                userEmail={user.user_email_id}
                                userProfileObjectKey={user.user_profile_object_key}
                                isBot={user.is_bot}
                                isSelected={chosen === user.user_uuid}
                                onSelect={(id) => setChosen(id === chosen ? "" : id)}
                            />
                        ))}
                    </ComboboxList>
                </ComboboxContent>
            </Combobox>
            <Button className="h-11 shrink-0 md:h-8" onClick={() => void add()} disabled={!chosen}>
                {i18nT("addMember2")}</Button>
        </div>
    )
}
