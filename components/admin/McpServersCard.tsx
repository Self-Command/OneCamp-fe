"use client"
import { useTranslation } from "@/lib/utils/i18n";

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { SettingsSection, sectionActionClass } from "@/components/ui/settingsSection"
import { StatusWord } from "@/components/ui/statusWord"
import { Badge } from "@/components/ui/badge"
import { InstantSwitch } from "@/components/ui/instantSwitch"
import { useFetch } from "@/hooks/useFetch"
import { AdminGet } from "@/services/endpoints/admin"
import { useToast } from "@/hooks/use-toast"
import { useConfirm } from "@/hooks/useConfirm"
import { Plus, Trash2, Pencil, Plug, ExternalLink } from "@/lib/icons"
import {
  McpServer,
  McpCatalogEntry,
  parseMcpTools,
  setMcpServerEnabled,
  deleteMcpServer,
} from "@/services/mcpService"
import dynamic from "next/dynamic"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { McpToolRiskBadge, McpToolRiskLegend } from "./McpToolRisk"
import { SectionListSkeleton } from "@/components/admin/SectionListSkeleton"
import { ADMIN_GROUP_HUE } from "@/components/admin/adminHues"
import { SpotPlug } from "@/components/ui/graphics"
import { apiErrorMessage } from "@/lib/utils/apiError"

// The add and edit dialog loads when it opens.
const McpServerEditDialog = dynamic(() => import("./McpServerEditDialog").then((m) => m.McpServerEditDialog), { ssr: false })

/**
 * The MCP servers agents can use, and the catalogue of checked connectors.
 *
 * A flat section, as every settings page and admin tab is: its title, one line
 * and a hairline list. It was a bordered Card with its own tile and h2, both on
 * the settings Agents page and inside the AI tab's Models section, where it
 * sat as a box in a box. `embedded` draws it as a section of a section there.
 */
const McpServersCard = ({ embedded = false }: { embedded?: boolean } = {}) => {
    const { t: i18nT } = useTranslation();
  
  const { data, isLoading, isError, mutate } = useFetch<{ data: McpServer[] }>(AdminGet.GetMcpServers)
  const { data: catalogData, mutate: mutateCatalog } = useFetch<{ data: McpCatalogEntry[] }>(
    AdminGet.GetMcpCatalog,
  )
  const { toast } = useToast()
  const confirm = useConfirm()
  const [editing, setEditing] = useState<McpServer | null>(null)
  const [creating, setCreating] = useState(false)
  const [prefill, setPrefill] = useState<McpCatalogEntry | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const servers = data?.data || []
  const catalog = catalogData?.data || []

  const handleToggle = async (s: McpServer, next: boolean) => {
    await setMcpServerEnabled(s.id, next)
    void mutate()
  }

  const handleDelete = async (s: McpServer) => {
    confirm({
      title: i18nT("removeTheMCPServer", { value0: (s.name) }),
      description: i18nT("itsToolsAreNoLonger"),
      confirmText: i18nT("removeServer"),
      destructive: true,
      onConfirm: async () => {
        setBusyId(s.id)
        try {
          await deleteMcpServer(s.id)
          toast({ title: i18nT("removed2", { value0: (s.name) }) })
          mutate()
        } catch {
          // interceptor surfaces the error
        } finally {
          setBusyId(null)
        }
      },
    })
  }

  const catalogHeadingId = useId()
  const CatalogHeading = embedded ? "h4" : "h3"

  return (
    <SettingsSection
      level={embedded ? 3 : 2}
      title={i18nT("mCPServers")}
      description={i18nT("giveYourAgentsNewTools")}
      action={
        // Outline: the page's one primary action is elsewhere (New agent in
        // your settings, Run the drill on the AI tab).
        <Button
          variant="outline"
          size="sm"
          className={sectionActionClass}
          onClick={() => {
            setPrefill(null)
            setCreating(true)
          }}
        >
          <Plus />
          {i18nT("addServer")}</Button>
      }
    >
        {isLoading ? (
          <SectionListSkeleton label={i18nT("loadingMCPServers")} rows={2} lines={3} trailing="switch" />
        ) : isError ? (
          <ErrorState
            compact
            subject="the MCP servers"
            subjectKey="errorLoadTheMCPServers"
            detail={apiErrorMessage(isError, "Try again in a moment.")}
            onRetry={() => void mutate()}
          />
        ) : servers.length === 0 ? (
          // A first run, so the plug spot; inside the list's own box, where
          // the servers will appear.
          <div className="rounded-lg border border-border">
            <EmptyState
              icon={Plug}
              hue={ADMIN_GROUP_HUE.ai}
              illustration={<SpotPlug hue={ADMIN_GROUP_HUE.ai} />}
              title={i18nT("noMCPServersYet")}
              description={i18nT("addAServerToBring")}
              headingLevel={embedded ? 4 : 3}
              className="py-6"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {/* Read once for the whole list: every tool chip below is labelled
                with the risk OneCamp enforces for it. */}
            <McpToolRiskLegend />
            {/* One hairline list of rows, where each server was a card. */}
            <ul className="divide-y divide-border rounded-lg border border-border">
            {servers.map((s) => {
              const tools = parseMcpTools(s)
              return (
                <li key={s.id} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="truncate text-sm font-medium">{s.name}</span>
                      {!s.enabled && <StatusWord className="text-xs">{i18nT("turnedOff")}</StatusWord>}
                      {s.auth_secret_unreadable ? (
                        <StatusWord tone="danger" className="text-xs">{i18nT("secretUnreadable")}</StatusWord>
                      ) : s.last_error ? (
                        <StatusWord tone="danger" className="text-xs">{i18nT("canTConnect")}</StatusWord>
                      ) : (
                        <span className="text-xs text-muted-foreground">{tools.length} {tools.length === 1 ? "tool" : "tools"}</span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{s.url}</p>
                    {tools.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tools.slice(0, 6).map((t) => (
                          <Badge key={t.name} variant="outline" className="gap-1 text-2xs font-normal">
                            {t.name}
                            <McpToolRiskBadge tool={t} compact />
                          </Badge>
                        ))}
                        {tools.length > 6 && <span className="text-2xs text-muted-foreground">+{tools.length - 6} more</span>}
                      </div>
                    )}
                    {/* Said here because this is where somebody is sent to fix it. The
                        server looks healthy in every other respect: it is enabled, it has
                        a URL, and its tool list is the one it last reported. It is
                        contributing none of them. */}
                    {s.auth_secret_unreadable && (
                      <p className="text-xs text-danger-ink">
                        {i18nT("itsSavedSecretCanT")}</p>
                    )}
                    {s.last_error && <p className="text-xs text-danger-ink">{s.last_error}</p>}
                  </div>

                  {/* Only whoever added it, or an admin, may change, switch or remove
                      it: its tools act with its own credential. Everyone else
                      can see what it offers, and is told who may change it. */}
                  {s.can_manage === false ? (
                    <p className="max-w-40 shrink-0 text-right text-xs text-muted-foreground sm:max-w-56">
                      {i18nT("onlyWhoeverAddedItOr")}</p>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1">
                      <InstantSwitch
                        checked={s.enabled}
                        disabled={busyId === s.id}
                        onSave={(v) => handleToggle(s, v)}
                        what={(v) => (v ? `${s.name} is on` : `${s.name} is off`)}
                        aria-label={i18nT("use2", { value0: (s.name) })}
                      />
                      <Button variant="ghost" size="icon" aria-label={i18nT("edit2", { value0: (s.name) })} className="h-8 w-8" onClick={() => setEditing(s)} title={i18nT("edit")}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={i18nT("remove2", { value0: (s.name) })}
                        className="h-8 w-8 text-danger-ink hover:text-danger-ink"
                        disabled={busyId === s.id}
                        onClick={() => handleDelete(s)}
                        title={i18nT("remove")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
            </ul>
          </div>
        )}

        {/* Connector catalog — vetted MCP servers an admin can install in a
            couple of clicks (prefills the add-server dialog). Self-hosted and
            vendor-neutral: each points at a server the operator runs. */}
        {catalog.length > 0 && (
          <section aria-labelledby={catalogHeadingId} className="space-y-3 pt-3">
            <div className="space-y-1">
              <CatalogHeading id={catalogHeadingId} className="text-sm font-medium">
                {i18nT("connectorCatalogue")}</CatalogHeading>
              <p className="text-xs text-muted-foreground">
                {i18nT("connectorsWeVeCheckedInstall")}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {catalog.map((c) => (
                <div
                  key={c.slug}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3 transition-colors hover:border-border"
                >
                  <div className="min-w-0 space-y-1">
                    {/* The name wraps rather than cutting: "Google Drive" was
                        "Google Dri…" beside its chip. */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-medium">{c.name}</span>
                      {/* A category is a neutral chip (design v3, admin
                          §1.5): hue names a person or a project, never a kind. */}
                      <span className="chip whitespace-nowrap">
                        {c.category}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{c.description}</p>
                    <a
                      href={c.docs_url}
                      target="_blank"
                      rel="noreferrer"
                      // ink-2, underlined on hover: eight of these in the
                      // accent spent the page's accent on one repeated link.
                      className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground underline-offset-[3px] hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {i18nT("setupGuide")}{" "}<ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                  {c.installed ? (
                    <StatusWord tone="success" className="shrink-0 text-xs">{i18nT("installed2")}</StatusWord>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={() => {
                        setPrefill(c)
                        setCreating(true)
                      }}
                    >
                      <Plus /> {i18nT("install")}</Button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

      {(creating || editing) && (
        <McpServerEditDialog
          server={editing}
          prefill={prefill}
          open={creating || !!editing}
          onClose={() => {
            setCreating(false)
            setEditing(null)
            setPrefill(null)
          }}
          onSaved={() => {
            setCreating(false)
            setEditing(null)
            setPrefill(null)
            mutate()
            mutateCatalog()
          }}
        />
      )}
    </SettingsSection>
  )
}

export default McpServersCard
