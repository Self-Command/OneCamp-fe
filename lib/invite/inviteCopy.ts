// The honest words about invitations and mailed links, one table for every
// surface that invites or offers a reset link (SHELL-02, SHELL-26, ADMIN-21).

type InviteWord = (key: string, options?: { defaultValue?: string; value0?: string | number }) => string

const say = (t: InviteWord | undefined, key: string, english: string, value0?: string | number) =>
  t ? t(key, { defaultValue: english, ...(value0 === undefined ? {} : { value0 }) }) : english

/** What the invite button does. */
export const inviteVerb = (emailOn: boolean, t?: InviteWord) =>
  emailOn ? say(t, "inviteSendVerb", "Send") : say(t, "inviteCreateVerb", "Create")

/** What inviting someone promises, before anything is sent. */
export const invitePromise = (emailOn: boolean, t?: InviteWord) =>
  emailOn
    ? say(t, "invitePromiseEmail", "Each gets an email with a link to join, good for seven days.")
    : say(t, "invitePromiseLink", "This server can't send email yet, so you'll get a link to share with each person yourself.")

/** Over links whose emails didn't go; only an admin is sent to Admin › Email. */
export const unsentLine = (emailOn: boolean, { admin = true } = {}, t?: InviteWord) =>
  emailOn
    ? say(t, "inviteUnsentSome", "Some emails didn't go. Share their links yourself.")
    : admin
      ? say(t, "inviteUnsentAdmin", "Email isn't set up yet. Share these links, or set up email in Admin › Email.")
      : say(t, "inviteUnsentMember", "Email isn't set up yet. Share these links yourself.")

export const COPY_LINKS = "Copy all links"
export const copyLinks = (t?: InviteWord) => say(t, "copyAllLinks", COPY_LINKS)

export const linksCopied = (n: number, t?: InviteWord) =>
  n === 1
    ? say(t, "linksCopiedOne", "1 invitation link copied")
    : say(t, "linksCopiedMany", `${n} invitation links copied`, n)

/** What Copy all links copies: an address and its link a line. */
export const linksText = (rows: ReadonlyArray<{ email: string; link: string }>) => rows.map((r) => `${r.email} — ${r.link}`).join("\n")

/** Forgot password without email: about the workspace, never the address. */
export const RESET_EMAIL_OFF = "This workspace can't send email yet, so no link will arrive. Ask your workspace admin to set up email or to help you sign in."

/** Forgot password on the public demo, which mails nothing (V-1261). */
export const RESET_EMAIL_DEMO = "The demo sends no email, so no link will arrive. Use the demo's own sign-in instead."

export const resetEmailOff = (t?: InviteWord) => say(t, "resetEmailOff", RESET_EMAIL_OFF)
export const resetEmailDemo = (t?: InviteWord) => say(t, "resetEmailDemo", RESET_EMAIL_DEMO)
