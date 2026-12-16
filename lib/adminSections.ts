/**
 * The settings shell's map (design v3, admin §1.1): every place in Settings
 * and Admin, in the groups the settings nav lists them under, with the line
 * each page's header carries and the cards a search can land on.
 *
 * One list for three readers: the settings nav that takes the sidebar's place
 * on /app/admin* and /app/settings*, the admin page (which section a `?tab=`
 * opens and what its header says), and "Search settings", which matches a
 * section's name and the titles of the cards inside it.
 *
 * Admin sections keep their `?tab=` values, because links to them exist in
 * the wild (the setup checklist, the governance drill, bookmarks).
 */

import type { LucideIcon } from "lucide-react"
import {
  Activity,
  Archive,
  Bell,
  Bot,
  Database,
  FileCheck2,
  FileText,
  GitBranch,
  Key,
  KeyRound,
  DoorOpen,
  Lock,
  Mail,
  Mic,
  Plug,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  User,
  UserPlus,
  Users,
  Users2,
  UserX,
  Webhook,
  Zap,
} from "@/lib/icons"
import type { MarkHue } from "@/components/ui/graphics/hues"
import { AREA_HUE } from "@/lib/areas"
import { SETTINGS_SECTIONS, type SettingsSection } from "@/lib/settingsSections"

export type SettingsGroupKey = "you" | "workspace" | "ai" | "connections" | "records" | "system"

export interface SettingsPlace {
  /** A stable key: the admin `?tab=` value, or the settings page's last segment. */
  key: string
  label: string
  labelKey?: string
  /** The header's one line under the title. */
  description: string
  descriptionKey?: string
  href: string
  icon: LucideIcon
  hue: MarkHue
  group: SettingsGroupKey
  /** Cards on the page a search can land on: their titles and anchor ids. */
  cards?: { title: string; titleKey?: string; id: string }[]
  /** Other words a person might search for. */
  keywords?: string[]
  /** Admin pages that need a server subsystem: "ai" or "calls". */
  gate?: "ai" | "calls"
  /** The "You" pages carry their settingsSections entry for access checks. */
  settings?: SettingsSection
  /** Opts the page into the 944px frame. */
  wide?: boolean
}

export const SETTINGS_GROUP_LABEL: Record<SettingsGroupKey, string> = {
  you: "You",
  workspace: "Workspace",
  ai: "AI and automation",
  connections: "Connections",
  records: "Records",
  system: "System",
}

export const SETTINGS_GROUP_LABEL_KEYS: Record<SettingsGroupKey, string> = {
  you: "you",
  workspace: "workspace",
  ai: "settingsGroupAiAndAutomation",
  connections: "settingsGroupConnections",
  records: "settingsGroupRecords",
  system: "settingsGroupSystem",
}

/** Each admin group's hue: AI is the agents', the rest ink (lib/areas). */
export const SETTINGS_GROUP_HUE: Record<Exclude<SettingsGroupKey, "you">, MarkHue> = {
  workspace: "ink",
  ai: AREA_HUE.agents,
  connections: "ink",
  records: "ink",
  system: "ink",
}

const admin = (tab: string) => `/app/admin?tab=${tab}`

const fromSettings = (href: string, extra: Partial<SettingsPlace> = {}): SettingsPlace => {
  const s = SETTINGS_SECTIONS.find((x) => x.href === href)
  if (!s) throw new Error(`no settings section at ${href}`)
  return {
    key: href.split("/").pop() as string,
    label: s.label,
    labelKey: s.labelKey,
    description: s.description,
    descriptionKey: s.descriptionKey,
    href: s.href,
    icon: s.icon,
    hue: s.hue,
    group: "you",
    settings: s,
    ...extra,
  }
}

export const PROFILE_HREF = "/app/settings/profile"

export const SETTINGS_PLACES: SettingsPlace[] = [
  // ── You ──
  {
    key: "profile",
    label: "Profile",
    labelKey: "profile",
    description: "Your name, photo, appearance and how you sign in.",
    descriptionKey: "settingsPlaceProfileDescription",
    href: PROFILE_HREF,
    icon: User,
    hue: "ink",
    group: "you",
    cards: [
      { title: "Name and handle", titleKey: "settingsCardNameAndHandle", id: "profile-details" },
      { title: "Appear online", titleKey: "appearOnline", id: "profile-presence" },
      { title: "Appearance", titleKey: "appearance", id: "profile-appearance" },
      { title: "Theme", titleKey: "theme", id: "profile-appearance" },
      { title: "Calendar", titleKey: "calendar", id: "profile-calendar" },
      { title: "Time and date", titleKey: "timeAndDate", id: "profile-time" },
      { title: "Time zone", titleKey: "timeZone", id: "profile-time" },
      { title: "Clock", titleKey: "clock", id: "profile-time" },
      { title: "Working hours", titleKey: "workingHours", id: "profile-hours" },
      { title: "Password", titleKey: "password", id: "profile-security" },
      { title: "Two-step sign-in", titleKey: "settingsCardTwoStepSignIn", id: "profile-security" },
      { title: "Passkeys", titleKey: "passkeys", id: "profile-security" },
    ],
    keywords: ["photo", "avatar", "name", "handle", "dark mode", "accent", "language"],
  },
  fromSettings("/app/settings/notifications", {
    icon: Bell,
    cards: [
      { title: "Email", titleKey: "email", id: "notifications-email" },
      { title: "Digest", titleKey: "digest2", id: "notifications-digest" },
      { title: "Quiet hours", titleKey: "quietHours", id: "notifications-quiet" },
      { title: "Keywords and VIPs", titleKey: "keywordsAndVIPs", id: "notifications-keywords" },
      { title: "Daily note", titleKey: "dailyNote", id: "notifications-daily-note" },
      { title: "Read receipts", titleKey: "readReceipts", id: "notifications-read-receipts" },
      { title: "Doc views", titleKey: "docViews", id: "notifications-doc-views" },
    ],
    keywords: ["push", "mute", "pause", "do not disturb", "keyword", "vip", "viewed by"],
  }),
  fromSettings("/app/settings/connectors", { keywords: ["gmail", "google calendar", "github"] }),
  fromSettings("/app/settings/emoji", { cards: [{ title: "All custom emoji", titleKey: "allCustomEmoji", id: "custom-emoji" }], keywords: ["emoji", "reactions", "upload emoji", "add emoji"] }),
  fromSettings("/app/settings/assistants", { icon: Bot, keywords: ["chatgpt", "claude", "grok", "mcp"] }),
  fromSettings("/app/settings/api-tokens", { icon: Key, keywords: ["token", "api key", "script"] }),
  fromSettings("/app/settings/agents", { keywords: ["skills", "agent"] }),
  fromSettings("/app/settings/workflows", { keywords: ["automation", "rules"] }),

  // ── Workspace (admins) ──
  {
    key: "users",
    label: "Members",
    labelKey: "members",
    description: "Everyone in the workspace, their role and how they sign in.",
    descriptionKey: "settingsPlaceMembersDescription",
    href: admin("users"),
    icon: Users2,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    wide: true,
    keywords: ["people", "deactivate", "seats", "two-factor", "users"],
  },
  {
    key: "admins",
    label: "Admins",
    labelKey: "admins",
    // Not what the note under it says (what admins can do): who they are.
    description: "The people who run this workspace.",
    descriptionKey: "settingsPlaceAdminsDescription",
    href: admin("admins"),
    icon: ShieldAlert,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    wide: true,
  },
  {
    key: "teams",
    label: "Teams",
    labelKey: "teams",
    description: "Groups of people you can share projects with at once.",
    descriptionKey: "settingsPlaceTeamsDescription",
    href: admin("teams"),
    icon: Users,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    wide: true,
  },
  {
    key: "invitations",
    label: "Invitations",
    labelKey: "invitations",
    description: "Who has been asked in, and each person's link.",
    descriptionKey: "settingsPlaceInvitationsDescription",
    href: admin("invitations"),
    icon: UserPlus,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    wide: true,
    keywords: ["invite", "link", "resend"],
  },
  {
    key: "external-users",
    label: "External users",
    labelKey: "externalUsers",
    description: "People outside the company you've shared a channel or project with.",
    descriptionKey: "settingsPlaceExternalUsersDescription",
    href: admin("external-users"),
    icon: UserX,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    wide: true,
    keywords: ["guests", "clients"],
  },
  {
    key: "settings",
    label: "General",
    labelKey: "settingsGeneral",
    description: "Uploads, who can join, and where new people start.",
    descriptionKey: "settingsPlaceGeneralDescription",
    href: admin("settings"),
    icon: SlidersHorizontal,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    cards: [
      { title: "Workspace", titleKey: "workspace", id: "general-workspace" },
      { title: "Upload size", titleKey: "settingsCardUploadSize", id: "general-workspace" },
      { title: "Who can join without an invitation", titleKey: "whoCanJoinWithoutAn", id: "general-workspace" },
      { title: "Where new members start", titleKey: "whereNewMembersStart", id: "general-channels" },
      { title: "Read receipts", titleKey: "readReceipts", id: "general-read-receipts" },
      { title: "Custom emoji", titleKey: "customEmoji", id: "general-custom-emoji" },
      { title: "Push notifications", titleKey: "pushNotifications", id: "general-push" },
    ],
    keywords: ["domains", "allow list", "default channels"],
  },
  {
    key: "security",
    label: "Security",
    labelKey: "security",
    description: "Guest access, single sign-on and how members are provisioned.",
    descriptionKey: "settingsPlaceSecurityDescription",
    href: admin("security"),
    icon: Lock,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    cards: [
      { title: "Guest access", titleKey: "guestAccess", id: "security-guests" },
      { title: "Sensitivity labels", titleKey: "sensitivityLabels", id: "security-labels" },
      { title: "SCIM provisioning", titleKey: "settingsCardScimProvisioning", id: "security-scim" },
    ],
    keywords: ["scim", "provisioning", "guests"],
  },
  {
    key: "docs",
    label: "Docs",
    labelKey: "docs",
    description: "Exporting, link lifetimes, embed sites, and people who left.",
    descriptionKey: "settingsPlaceDocsDescription",
    href: admin("docs"),
    icon: FileText,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    cards: [
      { title: "Members can export docs", titleKey: "membersCanExportDocs", id: "docs-policies" },
      { title: "Longest a link lasts", titleKey: "longestALinkLasts", id: "docs-policies" },
      { title: "Sites docs can embed", titleKey: "sitesDocsCanEmbed", id: "docs-policies" },
      { title: "People who left", titleKey: "peopleWhoLeft", id: "docs-departed" },
    ],
    keywords: ["export", "embeds", "guest links", "offboarding"],
  },
  {
    key: "permissions",
    label: "Permissions",
    labelKey: "permissions",
    description: "Who may make channels, projects and invitations, and who changes tasks.",
    descriptionKey: "settingsPlacePermissionsDescription",
    href: admin("permissions"),
    icon: KeyRound,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    keywords: ["who can change tasks", "roles", "projects"],
  },
  {
    key: "rooms",
    label: "Rooms",
    labelKey: "rooms",
    description: "The meeting rooms people book with an event: where each is and what it has.",
    descriptionKey: "settingsPlaceRoomsDescription",
    href: admin("rooms"),
    icon: DoorOpen,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    keywords: ["resource directory", "meeting rooms", "resources", "booking", "capacity", "calendar"],
  },
  {
    key: "email-settings",
    label: "Email",
    labelKey: "email",
    description: "How the workspace sends email, and what an invitation says.",
    descriptionKey: "settingsPlaceEmailDescription",
    href: admin("email-settings"),
    icon: Mail,
    hue: SETTINGS_GROUP_HUE.workspace,
    group: "workspace",
    // The template editor sits beside a live email frame from 820px of column.
    wide: true,
    cards: [
      { title: "Email provider", titleKey: "settingsCardEmailProvider", id: "email-provider" },
      { title: "Invitation email", titleKey: "invitationEmail", id: "email-templates" },
    ],
    keywords: ["resend", "smtp", "template"],
  },

  // ── AI and automation ──
  {
    key: "ai-models",
    label: "AI & agents",
    labelKey: "aIAgents",
    description: "Models, agents, and the limits every agent works within.",
    descriptionKey: "settingsPlaceAiAgentsDescription",
    href: admin("ai-models"),
    icon: Sparkles,
    hue: SETTINGS_GROUP_HUE.ai,
    group: "ai",
    gate: "ai",
    cards: [
      { title: "Models", titleKey: "models", id: "ai-models-models" },
      { title: "Model per job", titleKey: "modelPerJob", id: "ai-models-routing" },
      { title: "Agent inventory", titleKey: "agentInventory", id: "ai-models-inventory" },
      { title: "Agent collaboration", titleKey: "agentCollaboration", id: "ai-models-delegation" },
      { title: "Governance drill", titleKey: "governanceDrill", id: "ai-models-drill" },
      { title: "External agent access", titleKey: "settingsCardExternalAgentAccess", id: "ai-models-mcp" },
      { title: "AI activity", titleKey: "aIActivity", id: "ai-models-activity" },
    ],
    keywords: ["llm", "openai", "anthropic", "ollama", "self-test", "kill switch"],
  },
  {
    key: "workflows",
    label: "Workflows",
    labelKey: "workflows",
    description: "Rules that act when something happens, across the workspace.",
    descriptionKey: "settingsPlaceWorkflowsDescription",
    href: admin("workflows"),
    icon: Zap,
    hue: SETTINGS_GROUP_HUE.ai,
    group: "ai",
    keywords: ["automation"],
  },
  {
    key: "transcription",
    label: "Transcription",
    labelKey: "transcription",
    description: "How calls and voice notes become text.",
    descriptionKey: "settingsPlaceTranscriptionDescription",
    href: admin("transcription"),
    icon: Mic,
    hue: SETTINGS_GROUP_HUE.ai,
    group: "ai",
    gate: "calls",
    keywords: ["whisper", "captions"],
  },

  // ── Connections ──
  {
    key: "integrations",
    label: "Integrations",
    labelKey: "integrations",
    description: "GitHub, the Slack bridge and the providers people sign in with.",
    descriptionKey: "settingsPlaceIntegrationsDescription",
    href: admin("integrations"),
    icon: GitBranch,
    hue: SETTINGS_GROUP_HUE.connections,
    group: "connections",
    cards: [
      { title: "Slack bridge", titleKey: "settingsCardSlackBridge", id: "integrations-slack" },
      { title: "GitHub", titleKey: "settingsCardGitHub", id: "integrations-github" },
      { title: "Sign-in providers", titleKey: "signInProviders", id: "integrations-oauth" },
      { title: "Single sign-on", titleKey: "settingsCardSingleSignOn", id: "integrations-oauth" },
    ],
    keywords: ["slack", "github", "google", "oauth", "sso"],
  },
  {
    key: "apps",
    label: "Apps",
    labelKey: "apps",
    description: "Apps and tools installed for everyone here.",
    descriptionKey: "settingsPlaceAppsDescription",
    href: admin("apps"),
    icon: Plug,
    hue: SETTINGS_GROUP_HUE.connections,
    group: "connections",
    keywords: ["marketplace", "mcp"],
  },
  {
    key: "webhooks",
    label: "Webhooks",
    labelKey: "webhooks",
    description: "Events this workspace sends to your own services.",
    descriptionKey: "settingsPlaceWebhooksDescription",
    href: admin("webhooks"),
    icon: Webhook,
    hue: SETTINGS_GROUP_HUE.connections,
    group: "connections",
  },

  // ── Records ──
  {
    key: "audit",
    label: "Audit log",
    labelKey: "auditLog",
    description: "Every change and refusal, in a chain you can verify.",
    descriptionKey: "settingsPlaceAuditDescription",
    href: admin("audit"),
    icon: ScrollText,
    hue: SETTINGS_GROUP_HUE.records,
    group: "records",
    wide: true,
    cards: [
      { title: "Monthly receipts", titleKey: "monthlyReceipts", id: "audit-receipts" },
      { title: "Redaction window", titleKey: "redactionWindow", id: "audit-retention" },
    ],
    keywords: ["verify", "export", "history", "retention"],
  },
  {
    key: "evidence",
    label: "Evidence pack",
    labelKey: "evidencePack",
    description: "A record of the log an auditor can check for themselves.",
    descriptionKey: "aRecordOfTheLog",
    href: "/app/admin/evidence",
    icon: FileCheck2,
    hue: SETTINGS_GROUP_HUE.records,
    group: "records",
    keywords: ["compliance", "auditor", "pdf"],
  },
  {
    key: "archive",
    label: "Archive",
    labelKey: "archive",
    description: "What is put away when it goes quiet, and how to bring it back.",
    descriptionKey: "settingsPlaceArchiveDescription",
    href: admin("archive"),
    icon: Archive,
    hue: SETTINGS_GROUP_HUE.records,
    group: "records",
  },
  {
    key: "import",
    label: "Import and export",
    labelKey: "importAndExport",
    description: "Bring your work in from the tools you used before, and take the workspace's docs out as a zip.",
    descriptionKey: "settingsPlaceImportDescription",
    href: admin("import"),
    icon: Database,
    hue: SETTINGS_GROUP_HUE.records,
    group: "records",
    // Four source cards across need more than the 720px column.
    wide: true,
    keywords: ["slack", "asana", "basecamp", "jira", "trello", "clickup", "monday", "todoist", "linear", "notion", "migrate", "export", "backup", "zip"],
  },

  // ── System ──
  {
    key: "health",
    label: "Health and updates",
    labelKey: "settingsPlaceHealthAndUpdates",
    description: "This server's version and the state of every service it runs.",
    descriptionKey: "settingsPlaceHealthDescription",
    href: admin("health"),
    icon: Activity,
    hue: SETTINGS_GROUP_HUE.system,
    group: "system",
    keywords: ["version", "update", "status", "system check", "disk"],
    cards: [
      { title: "Updates", titleKey: "updates", id: "health-updates" },
      { title: "Installation health", titleKey: "installationHealth", id: "health-installation" },
    ],
  },
]

/** An admin section by its `?tab=` value. */
export function adminPlace(tab: string): SettingsPlace | undefined {
  return SETTINGS_PLACES.find((p) => p.group !== "you" && p.key === tab)
}

/** The place a path (with its search) belongs to, for the nav's current row. */
export function placeForLocation(pathname: string, tab: string | null): SettingsPlace | undefined {
  if (pathname.startsWith("/app/admin/evidence")) return SETTINGS_PLACES.find((p) => p.key === "evidence")
  // GitHub's way back after connecting belongs to Integrations, where it
  // started; it lit Members, the section a bare /app/admin opens on.
  if (pathname.startsWith("/app/admin/github")) return adminPlace("integrations")
  if (pathname.startsWith("/app/admin")) return adminPlace(normaliseAdminTab(tab, ""))
  return SETTINGS_PLACES.find((p) => p.group === "you" && pathname.startsWith(p.href))
}

/**
 * What a phone's top bar calls a settings or admin page. On a phone the page's
 * own h1 is for screen readers only, so the bar is the one place its name
 * shows: the section's own name ("Invitations", "Profile"), "Admin" for the
 * list of admin sections and "Settings" for the list of yours. Every admin
 * section said "Admin", so a phone never said which one was open, and
 * Profile said "Settings". Pure.
 */
export function phoneSettingsTitle(pathname: string, tab: string | null): string {
  if (pathname === "/app/admin" && !tab) return "Admin"
  if (pathname.startsWith("/app/admin")) return placeForLocation(pathname, tab)?.label ?? "Admin"
  return placeForLocation(pathname, tab)?.label ?? "Settings"
}

export function phoneSettingsTitleKey(pathname: string, tab: string | null): string | undefined {
  if (pathname === "/app/admin" && !tab) return "admin"
  if (pathname.startsWith("/app/admin")) return placeForLocation(pathname, tab)?.labelKey ?? "admin"
  const place = placeForLocation(pathname, tab)
  return place ? place.labelKey : "settings"
}

/** Old `?tab=` values that still resolve: links to them exist. */
const TAB_ALIASES: Record<string, string> = { "slack-import": "import" }

/** The section a `?tab=` (and the hash) asks for, after the old aliases. */
export function normaliseAdminTab(tab: string | null, hash: string): string {
  const raw = tab || "users"
  // The audit log moved out of General; ?tab=settings#audit-log still lands on it.
  if (raw === "settings" && hash === "#audit-log") return "audit"
  return TAB_ALIASES[raw] ?? raw
}

/** Whether a path is inside the settings shell. */
export function inSettingsShell(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return pathname === "/app/admin" || pathname.startsWith("/app/admin/") || pathname === "/app/settings" || pathname.startsWith("/app/settings/")
}

export interface SettingsHit {
  place: SettingsPlace
  /** The card a hit landed on, when the words matched a card's title. */
  card?: { title: string; titleKey?: string; id: string }
  /** The field a hit lands on (lib/settingsFields): its words, its control's id and where it opens. */
  field?: { label: string; labelKey?: string; id: string; href: string }
}

/**
 * Search settings: a section by its name or keywords, or a card inside it by
 * its title. Sections that match by name come first, then cards.
 */
export function searchSettings(query: string, places: SettingsPlace[]): SettingsHit[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const hits: SettingsHit[] = []
  const seen = new Set<string>()
  for (const place of places) {
    if (place.label.toLowerCase().includes(q) || place.keywords?.some((k) => k.includes(q))) {
      hits.push({ place })
      seen.add(place.key)
    }
  }
  for (const place of places) {
    for (const card of place.cards ?? []) {
      if (card.title.toLowerCase().includes(q) && !seen.has(`${place.key}#${card.id}`)) {
        if (!seen.has(place.key)) hits.push({ place, card })
        seen.add(`${place.key}#${card.id}`)
      }
    }
  }
  return hits
}
