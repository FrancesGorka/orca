import { useSyncExternalStore } from 'react'
import { recomputeOn } from '@/lib/recompute-on'
import { subscribeProviderRuntimeSessionGeneration } from '@/runtime/hosts/observations/provider-runtime-context'
import { onRuntimeEnvironmentRevisionsPublished } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { getWorkspaceReferenceRuntimeVersion } from '@/components/sidebar/workspace-card/review/workspace-reference-details'
import { ParentMachineBadge } from '@/components/sidebar/workspace-actions/parenting/ParentMachineBadge'
import { reviewStateLabel } from '@/components/dashboard/board/agent-dashboard-filter-options'
import { GitBranch } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { getWorktreeAttachmentLabel } from '@/lib/workspace/display/worktree-attachment-label'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { repoOwnsWorktreeHost } from '@/store/repos/repo-host-identity'
import { useAppStoreEntry, useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeAgentRows } from '@/components/sidebar/workspace-card/activity/useWorktreeAgentRows'
import {
  workspaceAttachmentLabel,
  workspaceAttachmentProviderLabel
} from '@/components/sidebar/workspace-card/metadata/worktree-attachment-editing'
import {
  deriveWorktreeCardPrDisplay,
  getWorktreeReviewCacheKeys
} from '@/components/sidebar/workspace-card/review/worktree-card-pr-derivation'
import {
  getWorkspaceLinkedItemRows,
  getUnstoredLiveReviewRow
} from '@/components/sidebar/workspace-card/review/workspace-hover-attachments'
import { useWorkspaceReferenceDetails } from '@/components/sidebar/workspace-card/review/use-workspace-reference-details'
import { agentStatusAuthorityObservedAt } from '../../../../../../shared/agent-status/contracts/agent-status-freshness'
import { formatAgentToolPreview } from '../../../../../../shared/agent-status/presentation/agent-row-tool-preview'
import { agentVerdictStatusLine } from '../../../../../../shared/agent-status/presentation/agent-verdict-status-line'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import { toRuntimeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { getWorkspaceAttachments } from '../../../../../../shared/workspace-attachments/workspace-attachments'
import type { Worktree } from '../../../../../../shared/worktree/types'

export function JiraWorkspaceActivity({ workspaces }: { workspaces: readonly Worktree[] }) {
  const t = useTranslate()
  return (
    <section className="mt-3 border-t border-border/50 px-2 pt-3">
      <h3 className="mb-2 text-xs font-medium">
        {t('jira.workspace.activity', 'Workspace activity')}
      </h3>
      {workspaces.length ? (
        <ul className="divide-y divide-border/50">
          {workspaces.map((workspace) => (
            <WorkspaceActivityItem
              key={JSON.stringify([
                workspace.id,
                workspace.hostId,
                workspace.runtimeOwnerEnvironmentId
              ])}
              workspace={workspace}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('jira.workspace.noneLinked', 'No linked workspaces.')}
        </p>
      )}
    </section>
  )
}

function subscribeReviewContext(listener: () => void) {
  const unsubscribeSession = subscribeProviderRuntimeSessionGeneration(listener)
  const unsubscribeRevisions = onRuntimeEnvironmentRevisionsPublished(listener)
  return () => {
    unsubscribeSession()
    unsubscribeRevisions()
  }
}

function WorkspaceActivityItem({ workspace }: { workspace: Worktree }) {
  const t = useTranslate()
  const repo = useAppStoreKey('repos', (repos) =>
    repos.find((row) => row.id === workspace.repoId && repoOwnsWorktreeHost(row, workspace))
  )
  const runtimeVersion = useSyncExternalStore(subscribeReviewContext, () =>
    getWorkspaceReferenceRuntimeVersion(workspace, repo)
  )
  const { branch, hostedReviewCacheKey, prCacheKey } = recomputeOn([runtimeVersion], () =>
    getWorktreeReviewCacheKeys(workspace, repo, null)
  )
  const hosted = useAppStoreEntry('hostedReviewCache', hostedReviewCacheKey || null)
  const github = useAppStoreEntry('prCache', prCacheKey || null)
  const { prDisplay: review } = deriveWorktreeCardPrDisplay(workspace, hosted, github, t)
  const details = useWorkspaceReferenceDetails(workspace, repo, review, false, runtimeVersion)
  const rows = getWorkspaceLinkedItemRows(workspace, { review }, details).filter(
    (row) => row.item.type !== 'issue'
  )
  const branchReview = getUnstoredLiveReviewRow(getWorkspaceAttachments(workspace), review, details)
  if (branchReview) {
    rows.unshift(branchReview)
  }

  return (
    <li className="min-w-0 space-y-1 py-2 text-xs first:pt-0">
      <p className="font-medium wrap-anywhere">
        {getWorktreeAttachmentLabel(workspace)}
        {repo?.displayName && repo.displayName !== workspace.displayName && (
          <span className="font-normal text-muted-foreground"> · {repo.displayName}</span>
        )}
      </p>
      {workspace.hostId && workspace.hostId !== 'local' && (
        <ParentMachineBadge hostId={workspace.hostId} />
      )}
      {branch && (
        <p className="flex items-baseline gap-1 text-muted-foreground">
          <GitBranch aria-hidden className="size-3 shrink-0 self-start mt-0.5" />
          <span className="font-mono text-2xs wrap-anywhere">{branch}</span>
        </p>
      )}
      {workspace.taskFolderMembers?.map(
        (member) =>
          member.branch && (
            <p key={member.memberId} className="text-2xs text-muted-foreground wrap-anywhere">
              {member.displayName} · <span className="font-mono">{member.branch}</span>
            </p>
          )
      )}
      {rows.map(({ key, item, url, live, detail }) => {
        const label = `${workspaceAttachmentProviderLabel(item)} ${workspaceAttachmentLabel(item)}`
        const title = detail?.title || item.title || (live?.url && live.title)
        return (
          <p key={key} className="text-2xs wrap-anywhere">
            {url && /^https?:\/\//i.test(url) ? (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-sm underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                onClick={(event) => openAppHttpLinkFromAnchor(event, workspace.id)}
              >
                {label}
              </a>
            ) : (
              label
            )}
            {live?.state && (
              <span className="text-muted-foreground"> · {reviewStateLabel(live.state, t)}</span>
            )}
            {title && <span className="text-muted-foreground"> · {title}</span>}
          </p>
        )
      })}
      <WorkspaceProgress workspace={workspace} />
    </li>
  )
}

function WorkspaceProgress({ workspace }: { workspace: Worktree }) {
  const t = useTranslate()
  const host = workspace.runtimeOwnerEnvironmentId
    ? toRuntimeExecutionHostId(workspace.runtimeOwnerEnvironmentId)
    : (workspace.hostId ?? 'local')
  const agents = useWorktreeAgentRows(workspace.id, true, host)
  const update = latestAgentUpdate(agents)
  const summary = update
    ? t('jira.workspace.agentUpdate', 'Agent update: {{message}}', { message: update })
    : workspace.comment.trim()
      ? t('jira.workspace.note', 'Workspace note: {{note}}', { note: workspace.comment.trim() })
      : t('jira.workspace.noUpdate', 'No agent update or workspace note.')
  return (
    <p className="line-clamp-2 text-xs text-muted-foreground wrap-anywhere" title={summary}>
      {summary}
    </p>
  )
}

function latestAgentUpdate(agents: readonly DashboardAgentRow[]): string | undefined {
  let latestAt = -Infinity
  let latest: string | undefined
  for (const { entry, rowSource, state } of agents) {
    const at = agentStatusAuthorityObservedAt(entry)
    if (at <= latestAt || rowSource === 'subagent' || entry.observation?.origin === 'title') {
      continue
    }
    const update =
      agentVerdictStatusLine(entry) ||
      formatAgentToolPreview(entry, state) ||
      (!entry.lastAssistantMessageIsToolOutput && entry.lastAssistantMessage?.trim())
    if (update) {
      latest = update
      latestAt = at
    }
  }
  return latest
}
