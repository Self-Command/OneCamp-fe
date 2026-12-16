"use client"
import { useTranslation } from "@/lib/utils/i18n";

/**
 * Running a call from this screen (Call Control, lib/calls/control): your
 * part in it as the server tells the room, the actions you may take with the
 * server's word on each, the notices the server sends you, and the one menu
 * a tile and the People panel both draw (its items in PersonMenuItems,
 * loaded when first wanted). The server checks every action; this only
 * offers what it allows.
 */

import * as React from "react"
import { RoomEvent, type Participant, type RemoteParticipant, type Room } from "livekit-client"
import dynamic from "next/dynamic"
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useConfirm } from "@/hooks/useConfirm"
import { Ellipsis } from "@/lib/icons"
import { handOf } from "@/lib/calls/handsCore"
import type { CallHold } from "@/lib/calls/holds"
import type { Knock } from "@/lib/calls/lobby"
import { heldFor, partOf, type CallAction, type CallTarget, type PersonAction } from "@/lib/calls/control"
import { apiErrorCode, apiErrorMessage } from "@/lib/utils/apiError"
import { actInCall } from "@/services/callControlService"
import { CALL_TOPIC, boardNotice, controlNotice, readBoardPacket, readCallMetadata, readControlPacket, type CallBoard } from "./callState"
import { holdNotice, letThroughDone, readHoldPacket } from "./callHolds"
import { guestName } from "./callLevels"
import { showCallFailure } from "./VideoControls"
import { callToast } from "./callSurface"

// A person's menu items: a click away, so loaded when first wanted (warmMenu).
const PersonMenuItems = dynamic(() => import("./PersonMenuItems"), { ssr: false })
const warmMenu = () => void import("./PersonMenuItems")

/** A LiveKit participant as an action's target: their part, and what they have on. Pure. */
export function targetOf(p: Participant): CallTarget & { name: string } {
  const { name, guest } = guestName(p.identity, p.name || p.identity)
  const { role, allowed } = partOf(p.attributes)
  return {
    identity: p.identity,
    name,
    role,
    guest,
    micOn: p.isMicrophoneEnabled,
    cameraOn: p.isCameraEnabled,
    sharing: !!p.isScreenShareEnabled,
    handUp: handOf(p.attributes) !== null,
    allowed,
  }
}

/** What an action did, in words, when nothing on the screen shows it. Pure. */
type Word = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string
const say = (translate: Word | undefined, key: string, english: string, value0?: string | number) =>
  translate ? translate(key, { defaultValue: english, value0 }) : english

export function actionDone(action: CallAction, name: string | undefined, affected: number, translate?: Word): string | null {
  const rawThem = name ?? "them"
  const them = name ?? say(translate, "callThem", "them")
  switch (action) {
    case "ask_unmute":
      return say(translate, "callActionAskedUnmute", `Asked ${rawThem} to unmute`, them)
    case "ask_all_unmute":
      if (affected === 0) return say(translate, "callActionEveryoneMicOn", "Everyone's microphone is already on")
      return affected === 1
        ? say(translate, "callActionAskedOneUnmute", "Asked 1 person to unmute")
        : say(translate, "callActionAskedManyUnmute", `Asked ${affected} people to unmute`, affected)
    case "mute_all":
      if (affected === 0) return say(translate, "callActionEveryoneMuted", "Everyone is already muted")
      return affected === 1
        ? say(translate, "callActionMutedOne", "Muted 1 person")
        : say(translate, "callActionMutedMany", `Muted ${affected} people`, affected)
    case "make_cohost":
      return say(translate, "callActionCanCohost", `${name ?? "They"} can now run the call with you`, name ?? say(translate, "callThey", "They"))
    case "remove":
      return say(translate, "callActionLeftCall", `${name ?? "They"} left the call`, name ?? say(translate, "callThey", "They"))
    case "lower_hand":
      return name
        ? say(translate, "callActionLoweredHandByName", `Lowered ${name}'s hand`, name)
        : say(translate, "callActionLoweredTheirHand", "Lowered their hand")
    case "lower_all_hands":
      if (affected === 0) return null
      return affected === 1
        ? say(translate, "callActionLoweredOneHand", "Lowered 1 hand")
        : say(translate, "callActionLoweredManyHands", `Lowered ${affected} hands`, affected)
    case "admit":
      return say(translate, "callActionCanJoin", `${name ?? "They"} can join now`, name ?? say(translate, "callThey", "They"))
    case "deny":
      return say(translate, "callActionWasntLetIn", `${name ?? "They"} wasn't let in`, name ?? say(translate, "callThey", "They"))
    case "admit_all":
      if (affected === 0) return say(translate, "callActionNobodyWaiting", "Nobody was waiting")
      return affected === 1
        ? say(translate, "callActionLetOneIn", "Let 1 person in")
        : say(translate, "callActionLetManyIn", `Let ${affected} people in`, affected)
    case "undo_guests":
      if (affected === 0) return say(translate, "callActionNoGuestChanges", "Guests haven't changed the board")
      return affected === 1
        ? say(translate, "callActionTookBackOneChange", "Took back 1 change guests made")
        : say(translate, "callActionTookBackManyChanges", `Took back ${affected} changes guests made`, affected)
    case "mute_on_entry":
    case "hold":
      // A lasting switch: it shows what was done, and everyone else hears it from the server.
      return null
  }
  return null
}

/**
 * The actions you may take in a call, each sent to the server and said when
 * it is refused. Removing someone and ending the call for everyone are asked
 * first. Nothing here without the call's id: a guest has none, and so no
 * actions.
 */
export function useHostActions(sessionId: string | undefined) {
  const { t: i18nT } = useTranslation()
  const confirm = useConfirm()
  const send = React.useCallback(
    async (
      action: CallAction,
      opts: { identity?: string; source?: string; on?: boolean; what?: CallHold; name?: string; ticket?: string; board?: string; draw?: CallBoard["draw"]; slide?: string; rooms?: string[]; room?: number; minutes?: number; text?: string } = {},
    ): Promise<boolean> => {
      if (!sessionId) return false
      try {
        const { affected } = await actInCall(sessionId, {
          action,
          identity: opts.identity,
          source: opts.source,
          on: opts.on,
          what: opts.what,
          ticket: opts.ticket,
          board: opts.board,
          draw: opts.draw,
          slide: opts.slide,
          rooms: opts.rooms,
          room: opts.room,
          minutes: opts.minutes,
          text: opts.text,
        })
        const done = action === "allow" && opts.what ? letThroughDone(opts.what, opts.name, !!opts.on, i18nT) : actionDone(action, opts.name, affected, i18nT)
        if (done) callToast({ title: done })
        return true
      } catch (e) {
        const code = apiErrorCode(e)
        if (code === "not_waiting") {
          callToast({ title: i18nT("personAlreadyStoppedWaiting", { name: opts.name ?? i18nT("theyLower") }) })
          return false
        }
        if (code === "not_in_call" && opts.identity) {
          callToast({ title: i18nT("personAlreadyLeftCall", { name: opts.name ?? i18nT("theyLower") }) })
          return false
        }
        showCallFailure({ title: i18nT("thatDidntHappen"), description: apiErrorMessage(e, i18nT("tryAgainInAMoment"), i18nT) })
        return false
      }
    },
    [sessionId, i18nT],
  )

  const run = React.useCallback(
    (a: PersonAction, target?: { identity: string; name: string; guest?: boolean }) => {
      if (a.action === "remove" && target) {
        confirm({
          title: i18nT("removePersonFromCallTitle", { name: target.name }),
          description: target.guest
            ? i18nT("removeGuestFromCallDesc", { name: target.name })
            : i18nT("removeMemberFromCallDesc", { name: target.name }),
          confirmText: i18nT("removeFromCall"),
          destructive: true,
          onConfirm: () => send("remove", { identity: target.identity, name: target.name }),
        })
        return
      }
      void send(a.action, { identity: target?.identity, source: a.source, what: a.what, on: a.on, name: target?.name })
    },
    [confirm, send, i18nT],
  )

  const endForEveryone = React.useCallback(() => {
    confirm({
      title: i18nT("endCallForEveryoneTitle"),
      description: i18nT("endCallForEveryoneDesc"),
      confirmText: i18nT("endForEveryone"),
      destructive: true,
      onConfirm: () => send("end"),
    })
  }, [confirm, send, i18nT])

  const setMuteOnEntry = React.useCallback((on: boolean) => send("mute_on_entry", { on }), [send])
  // Holds one thing for everyone who doesn't run the call, or lets them again (meet-12).
  const setHold = React.useCallback((what: CallHold, held: boolean) => send("hold", { what, on: held }), [send])
  // act: any action by name, as the lobby's (CALLS-2) admit, deny and admit_all; whether it was done.
  return { enabled: !!sessionId, run, endForEveryone, setMuteOnEntry, setHold, act: send }
}

/**
 * The server's notices to you about the call: muted, asked to unmute, given a
 * part in it, what the people running it hold for everyone or let you do, and
 * why the board left the stage. Asked to unmute, you get Unmute to press and
 * nothing else: the server never turns your microphone on. Ended for everyone
 * is kept for the end screen (endedBy).
 */
export function useControlNotices(room: Room, endedBy: React.MutableRefObject<string | null | undefined>) {
  const { t: i18nT } = useTranslation()
  React.useEffect(() => {
    // Whose board was last on the stage: the room's metadata can say none
    // already when the packet saying why it left arrives. Read again at
    // Connected too: livekit-client drops a metadata change that lands
    // before then, so a board that went up while you connected comes only
    // as the room's metadata (as useCallMetadata reads it).
    let boardBy = readCallMetadata(room.metadata).board?.by
    const onMeta = () => {
      const board = readCallMetadata(room.metadata).board
      if (board) boardBy = board.by
    }
    const onData = (payload: Uint8Array, participant?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic !== CALL_TOPIC) return
      const hold = readHoldPacket(payload, participant)
      if (hold) {
        // Whether it holds you: not while you run the call or are let through it.
        const holdsYou = heldFor(new Set([hold.what]), partOf(room.localParticipant.attributes)).has(hold.what)
        const { title, detail } = holdNotice(hold, holdsYou, i18nT)
        callToast({ title, description: detail, tone: "info" })
        return
      }
      const board = readBoardPacket(payload, participant)
      if (board) {
        const notice = boardNotice(board, { mine: boardBy === room.localParticipant.identity, myName: room.localParticipant.name }, i18nT)
        if (notice) callToast({ title: notice.title, tone: "info" })
        return
      }
      const p = readControlPacket(payload, participant)
      if (!p) return
      if (p.t === "ended") {
        endedBy.current = p.by ?? null
        return
      }
      const { title, detail } = controlNotice(p, i18nT)
      if (p.t === "ask_unmute") {
        void import("./unmuteToast").then((m) => m.askToUnmute(room, title, detail, p.by))
        return
      }
      callToast({ title, description: detail, tone: "info" })
    }
    room.on(RoomEvent.Connected, onMeta)
    room.on(RoomEvent.RoomMetadataChanged, onMeta)
    room.on(RoomEvent.DataReceived, onData)
    return () => {
      room.off(RoomEvent.Connected, onMeta)
      room.off(RoomEvent.RoomMetadataChanged, onMeta)
      room.off(RoomEvent.DataReceived, onData)
    }
  }, [room, endedBy, i18nT])
}

export type CallAct = ReturnType<typeof useHostActions>["act"]

/**
 * Whether the bar above the dock says who waits (CALLS-2, KnockBar): while
 * anyone waits and the list is closed, until Not now (hide), which holds
 * until someone new knocks.
 */
export function useKnockBar(waiting: readonly Knock[] | undefined, listOpen: boolean) {
  const [put, setPut] = React.useState<ReadonlySet<string>>(() => new Set())
  const show = !listOpen && !!waiting?.some((k) => !put.has(k.ticket))
  const hide = React.useCallback(() => setPut(new Set(waiting?.map((k) => k.ticket))), [waiting])
  return { show, hide }
}

/**
 * The actions for one person, as a tile's and a People row's menu: one list
 * (lib/calls/control's personActions), drawn alike, the danger last and apart.
 */
export function PersonActionsMenu({
  name,
  actions,
  onSelect,
  triggerClassName,
}: {
  name: string
  actions: PersonAction[]
  onSelect: (a: PersonAction) => void
  triggerClassName: string
}) {
    const { t: i18nT } = useTranslation();
  
  if (actions.length === 0) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* Pointing at it or reaching it by key loads the menu, so it opens at once. */}
        <button type="button" aria-label={i18nT("moreFor", { value0: (name) })} className={triggerClassName} data-person-menu="" onPointerEnter={warmMenu} onFocus={warmMenu}>
          <Ellipsis />
        </button>
      </DropdownMenuTrigger>
      <PersonMenuItems name={name} actions={actions} onSelect={onSelect} />
    </DropdownMenu>
  )
}
