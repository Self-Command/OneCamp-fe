"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { type ReactNode, useEffect, useMemo, useState } from "react"
import { useFetch } from "@/hooks/useFetch"
import { AdminGet, AdminPost } from "@/services/endpoints/admin"
import { usePost } from "@/hooks/usePost"
import { ErrorState } from "@/components/ui/error-state"
import { ExternalUserList, ExternalUserItem, matchesExternalUser } from "./ExternalUserList"
import { PeopleFirstRun, PeopleFrame, PeopleNoMatch, peopleCount, quoted } from "./PeopleFrame"

import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { apiErrorMessage } from "@/lib/utils/apiError"

interface ExternalUsersResponse {
  msg: string
  data: ExternalUserItem[]
  has_more: boolean
}

const ExternalUsersCard = () => {
    const { t: i18nT } = useTranslation();
  
  const { toast } = useToast()
  const [pageIndex, setPageIndex] = useState(0)
  const [allUsers, setAllUsers] = useState<ExternalUserItem[]>([])
  const [hasMore, setHasMore] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")

  const userList = useFetch<ExternalUsersResponse>(
    `${AdminGet.GetExternalUsers}?pageIndex=${pageIndex}&pageSize=20`
  )
  const post = usePost()
  const confirm = useConfirm()

  useEffect(() => {
    if (userList.data?.data) {
      if (pageIndex === 0) {
        setAllUsers(userList.data.data)
      } else {
        setAllUsers((prev) => {
          const newUsers = userList.data!.data.filter(
            (nu) => !prev.some((pu) => pu.user_uuid === nu.user_uuid)
          )
          return [...prev, ...newUsers]
        })
      }
      setHasMore(userList.data.has_more)
    }
  }, [userList.data, pageIndex])

  const handleLoadMore = () => {
    if (!userList.isLoading && hasMore) {
      setPageIndex((prev) => prev + 1)
    }
  }

  // Asked first, naming the person: unlinking went on one click of a small
  // icon, and the row vanished at once.
  const handleUnlink = (userUUID: string) => {
    if (!userUUID || post.isSubmitting) return
    const user = allUsers.find((u) => u.user_uuid === userUUID)
    const name = user?.display_name || user?.user_name || user?.user_email_id || "this person"
    confirm({
      title: i18nT("unlinkFromGitHub", { value0: (name) }),
      description:
        i18nT("theirWorkHereStaysBut"),
      confirmText: i18nT("unlinkFromGitHub2"),
      destructive: true,
      onConfirm: () => unlink(userUUID, name),
    })
  }

  const unlink = (userUUID: string, name: string) => {
    const previous = allUsers
    setAllUsers((prev) => prev.filter((u) => u.user_uuid !== userUUID))

    post
      .makeRequest<{ user_uuid: string }>({
        apiEndpoint: AdminPost.UnlinkExternalUser,
        payload: { user_uuid: userUUID },
      })
      .then(() => {
        toast({ title: i18nT("isUnlinkedFromGitHub", { value0: (name) }) })
      })
      .catch((e) => {
        setAllUsers(previous)
        toast({
          title: i18nT("couldnTUnlinkThemFrom"),
          description: apiErrorMessage(e, i18nT("tryAgainInAMoment")),
          variant: "destructive",
        })
      })
  }

  const filtering = !!searchQuery.trim()
  const filteredUsers = useMemo(
    () => (filtering ? allUsers.filter((u) => matchesExternalUser(u, searchQuery)) : allUsers),
    [allUsers, searchQuery, filtering],
  )
  const loaded = allUsers.length > 0 || !userList.isLoading
  let state: ReactNode = undefined
  // Before the empty branch: a failed request leaves the list empty too.
  if (allUsers.length === 0 && userList.isError) {
    state = <ErrorState subject="the external users" subjectKey="errorLoadTheExternalUsers" onRetry={() => void userList.mutate()} />
  } else if (loaded && filteredUsers.length === 0) {
    state = filtering ? (
      <PeopleNoMatch
        title={i18nT("noOneMatches", { value0: (quoted(searchQuery)) })}
        hint={i18nT("searchByNameGitHubLogin")}
        onClear={() => setSearchQuery("")}
      />
    ) : (
      <PeopleFirstRun
        title={i18nT("noExternalUsers")}
        description={i18nT("peopleOutsideTheCompanyShow")}
      />
    )
  }

  return (
    <PeopleFrame
      label={i18nT("externalUsers")}
      count={peopleCount({ shown: filteredUsers.length, total: allUsers.length, more: hasMore, filtering, loaded })}
      search={{
        value: searchQuery,
        onChange: setSearchQuery,
        placeholder: i18nT("searchExternalUsers"),
        label: i18nT("searchExternalUsers2"),
        name: "external-user-search",
      }}
      loading={allUsers.length === 0 && userList.isLoading && !userList.isError}
      loadingLabel="Loading external users"
      state={state}
    >
      <ExternalUserList
        users={filteredUsers}
        isSubmitting={post.isSubmitting}
        onLoadMore={handleLoadMore}
        hasMore={hasMore && !filtering}
        isLoading={userList.isLoading}
        onUnlink={handleUnlink}
      />
    </PeopleFrame>
  )
}

export default ExternalUsersCard
