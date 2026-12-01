// §10.2 U-1 / U-1b / U-1c / U-2 / U-3 / U-12a — the STORIES region.
//
// ONE JOB: name the Story and say whether it needs the Author. The levels, the phase strip, the
// trend and the status_reason used to sit on this row; they made a navigation list read like a
// report, and the Author had to parse every Story before choosing one. The row now carries one
// attention mark, and the phrase rail inside the open Story says WHICH artifact needs the Author
// (see `story-nav.ts:storyAttention` and `StoryOutline`). The detail is still server-owned; the
// rail only points at the pane where the decision lives.
//
// THE ONE SORT RULE (U-1): Stories waiting on the Author sort to the top — they are the ones only
// the Author can move. Everything else is a tie-break: awaiting → stalled → ready → stopped →
// completed.
//
// THE TWO TONES (U-1b / L-34): `data-tone` is the whole mechanism — `awaiting` is calm, `stalled`
// is urgent, and the stylesheet makes them a different colour AND weight so the difference
// survives a monochrome screen.

// WORKSPACE CREATE (2026-11-30) — the panel that lists the workspaces is where the Author decides to make one, so
// it is where the press lives. `NewWorkspaceDialog` is the desk's name-only create; the HomeDesk tab keeps its full
// Seed form for an Author who arrives with the brief already written.
import { useState } from 'react';
import { useDashboard, useDashboardStore } from '../state';
import type { StoryRow } from '../api';
import type { PendingKind, StoryStatus } from '../../types';
import { NewWorkspaceDialog } from './NewWorkspaceDialog';

/** U-1's status badge — the §4.1 enum values verbatim, because the Author learns these words. */
const STATUS_LABELS: Record<StoryStatus, string> = {
    ready: 'ready',
    pending: 'pending',
    completed: 'completed',
    stopped: 'stopped'
};

/**
 * The one sentence a waiting Story needs on the row; the "where" is the rail's job.
 *
 * IDEAS (2026-11-29) — `idea_selection` IS NOT A KEY HERE, and the omission is the rule, not an oversight. The row
 * used to read "needs your pick", then "crew picking an Idea"; both named a panel the workspace no longer draws, and
 * the second still named Ideas out loud while the server had stopped producing the value at all
 * (`server/loop/status.ts`'s C4 note, `shared/types.ts:66-71` keeping the value for stored rows only). A row with no
 * mark is the honest answer, and it is the answer the rail already gives for the same hold
 * (`story-nav.ts:storyAttention` draws no Idea mark), so the list and the open book agree: nothing waits on the
 * Author, and nothing on the row names Ideas.
 */
const ATTENTION_LABELS: Record<
    Exclude<PendingKind, 'none' | 'idea_selection'>,
    { label: string; tone: RowAttentionTone }
> = {
    phase_signoff: { label: 'needs your signature', tone: 'awaiting' },
    finding_approval: { label: 'needs your approval', tone: 'awaiting' },
    drained: { label: 'leftovers need you', tone: 'finished' },
    stalled: { label: 'stuck', tone: 'stalled' }
};

/**
 * U-1c's leftovers sentence. W3/L-22 make `status_reason` name the specifics ("C-4 has failed on
 * chapters 6–9 for 11 rounds…"), and a drained Story's triage line is still the server's. The row
 * no longer prints it; this export is kept for callers that need the server's own words.
 */
export function waitSentence(row: StoryRow): string {
    if (row.pending_kind === 'drained') {
        return row.status_reason || 'no critical or major left · nothing awaiting you above the dial';
    }
    return row.status_reason || '';
}

/**
 * L-34's two colours plus the finished drained state. `awaiting` covers every by-design wait;
 * `stalled` is the only flavour that means trouble (P14).
 */
export type PendingTone = 'awaiting' | 'stalled' | 'running' | 'halted' | 'done';
export type RowAttentionTone = 'awaiting' | 'stalled' | 'finished';

export function pendingTone(row: StoryRow): PendingTone {
    if (row.status === 'completed') {
        return 'done';
    }
    if (row.status === 'stopped') {
        return 'halted';
    }
    if (row.status === 'pending') {
        if (row.pending_kind === 'stalled') return 'stalled';

        // IDEAS (2026-11-29) — A LEGACY `idea_selection` ROW IS ACTIVITY, NOT A WAIT ON THE AUTHOR. `awaiting` is
        // the stylesheet's "the Author owes this one" colour (L-34), and this hold asks nothing: the crew settled
        // the selection by itself the moment `loop/status.ts` dropped the tray arms, and the desk has no Idea
        // surface to send anyone to. The header already counts such a book under `Working`
        // (`TopBar.tsx:countWaits`); a row painted `awaiting` beside that word is the contradiction. Every other
        // `pending` value is a real by-design wait and keeps the calm awaiting colour.
        if (row.pending_kind === 'idea_selection') return 'running';

        return 'awaiting';
    }
    return 'running';
}

/**
 * The one mark a Story row paints when it is waiting on the Author.
 *
 * IDEAS (2026-11-29) — a legacy `idea_selection` row answers `undefined`, on purpose: an attention mark is an
 * invitation to press something, and no pane in the workspace lists an Idea any more (the rail draws no Idea mark
 * either — `story-nav.ts:storyAttention`). Omitting the mark is the same choice `TopBar.tsx:PENDING_VERBS` makes by
 * leaving the kind out of its verb table.
 */
export function rowAttention(row: StoryRow): { label: string; tone: RowAttentionTone } | undefined {
    if (row.status !== 'pending' || row.pending_kind === 'none' || row.pending_kind === 'idea_selection') {
        return undefined;
    }

    return ATTENTION_LABELS[row.pending_kind];
}

/**
 * U-1's sort key: lower ranks first; `id` breaks ties so the order never jitters per read.
 *
 * IDEAS (2026-11-29) — A LEGACY `idea_selection` BOOK RIDES THE ACTIVITY GROUP, rank 2 beside `ready`. Rank 0 is
 * U-1's "only the Author can move this" seat, and this hold asks nothing of the Author: the tray left the
 * workspace, the loop resolves the selection alone (`server/loop/status.ts`'s C4 note), and the queue stopped
 * publishing idea rows, so nobody upstairs can unstick it. `TopBar.tsx:countWaits` already files it under
 * Working and `pendingTone` paints it `running`; a book at the top of the list in that colour is the
 * contradiction this line closes.
 */
export function storyRank(row: StoryRow): number {
    if (row.status === 'pending') {
        if (row.pending_kind === 'stalled') return 1;
        if (row.pending_kind === 'idea_selection') return 2;

        return 0;
    }
    if (row.status === 'ready') {
        return 2;
    }
    if (row.status === 'stopped') {
        return 3;
    }
    return 4;
}

export function sortStories(stories: StoryRow[]): StoryRow[] {
    return [...stories].sort((a, b) => storyRank(a) - storyRank(b) || a.id.localeCompare(b.id));
}

/**
 * The gear that opens the workspace's Settings pane.
 *
 * WORKSPACE SETTINGS (2026-11-30) — Settings used to be a worded row at the foot of the rail. It configures the
 * WORKSPACE, so it belongs on the workspace's own row, in the corner the status badge used to share. A gear needs no
 * word: the row is already named by its title, and the destination is the same `{panel:'settings'}` the old row
 * emitted. Accessible, not decorative — the button around it carries the name.
 */
function SettingsGear() {
    return (
        <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
    );
}

export interface StoriesPanelProps {
    /**
     * The gear's verb: open the Settings pane of `storyId`'s workspace. Unbound means no gear is drawn, the same rule
     * every other optional rail verb follows.
     */
    onOpenSettings?: (storyId: string) => void;
    /** One workspace is on screen with its Settings pane open. */
    settingsOpen?: boolean;
}

export function StoriesPanel({ onOpenSettings, settingsOpen = false }: StoriesPanelProps = {}) {
    const store = useDashboardStore();
    const { stories, storiesHasMore, activeStoryId, selectedAgent } = useDashboard();
    // WORKSPACE CREATE (2026-11-30) — the dialog's open state lives HERE, with the press that opens it, the same way
    // the rail's start form lives with its `+` (`StoryOutline`). The dialog closes itself on a successful create; this
    // is the only place that can dismiss it afterwards.
    const [createOpen, setCreateOpen] = useState(false);
    const ordered = sortStories(stories);

    return (
        <div className="panel panel--stories" data-testid="stories-panel">
            {/* WORKSPACE (2026-11-29) — the list is the workspace list. The wire rows are still `StoryRow`s and the
                test id stays, but the Author's word for the thing in this list is a workspace: it owns the Seed, the
                phrases, the knowledge and the settings, and it is the thing that has to exist before any of them can.

                WORKSPACE CREATE (2026-11-30) — the heading and the press that grows the list sit on ONE row, the `+`
                immediately to the right of the word it acts on. The create used to be a tab on the home desk, three
                clicks from the list it fills, and the list itself had no way in. The press opens the name-only dialog
                beside this rail (`NewWorkspaceDialog`); `aria-haspopup` names what appears, and `aria-controls` points
                at the panel only while it is mounted — a pointer at an id that is not in the DOM is the dangling-IDREF
                rule the rail's folded phrases already follow. */}
            <div className="panel__title-row">
                <h2 className="panel__title">Workspaces</h2>
                <button
                    type="button"
                    className="panel__title-add"
                    data-testid="stories-new-workspace"
                    aria-label="New workspace"
                    aria-haspopup="dialog"
                    aria-expanded={createOpen}
                    aria-controls={createOpen ? 'new-workspace-dialog' : undefined}
                    title="New workspace — name it, and the desk opens around it"
                    onClick={() => setCreateOpen(true)}
                >
                    + New workspace
                </button>
            </div>

            {/* THE EMPTY STATE NOW POINTS AT THE PRESS IN THIS PANEL. It used to send the Author to the home desk's
                create tab ("create one, with its Seed, in Create a Workspace") — true then, wrong now: the create lives
                beside the list, and a workspace no longer owes a Seed to exist. */}
            {ordered.length === 0 ? (
                <p className="panel__empty">no workspaces · “+ New workspace” names one, and the desk opens around it</p>
            ) : null}

            <ul className="story-list">
                {ordered.map((row) => {
                    const tone = pendingTone(row);
                    const active = row.id === activeStoryId;
                    const attention = rowAttention(row);
                    // R1b (2026-12-02) — STOP IS THE DOOR TO DELETE, so every ACTIVE non-stopped workspace must
                    // reach it: `ready`, `pending` and `completed` alike. The old `ready || active_runs` predicate
                    // left an active pending/completed workspace with no Stop and a permanently disabled Settings
                    // Delete ("use the Stop button" pointing at nothing). A stopped row still shows Stop only while
                    // a run is alive, which is the leftover-run case; otherwise its cord is already pulled.
                    const stopsHere = active && (row.status !== 'stopped' || row.active_runs > 0);
                    // R1 — only the statuses with no better mark keep a badge. `ready` no longer says anything
                    // the row does not already say (Stop sits in that corner when the row is open), and `stopped`
                    // was deliberately wordless since WORKSPACE SETTINGS (the tone carries it). `pending` without
                    // an attention chip and `completed` keep theirs, in the trailing cluster before the gear.
                    const badge =
                        !stopsHere && attention === undefined && row.status !== 'ready' && row.status !== 'stopped'
                            ? row.status
                            : undefined;
                    // The trailing cluster exists only when it has something to hold: without it the open button
                    // keeps spanning both columns (`.story-row__open`) as it always did.
                    const trail = stopsHere || badge !== undefined || onOpenSettings !== undefined;
                    // R1 — Clear stays where it was, in the controls row below the title. Delete left the row for
                    // the Settings pane, so a row renders controls only when it really has a Clear to show.
                    const clearsHere = active && row.status === 'pending' && row.pending_kind !== 'drained';

                    return (
                        <li
                            key={row.id}
                            className={`story-row${onOpenSettings === undefined ? '' : ' story-row--settings'}${
                                trail ? ' story-row--trail' : ''
                            }`}
                            data-story={row.id}
                            data-tone={tone}
                            data-phase={row.phase}
                            data-status={row.status}
                            data-pending-kind={row.pending_kind}
                            data-active={active ? 'true' : 'false'}
                        >
                            {/* U-1 / U-4: one navigation target; the open Story is a toggle. */}
                            <button
                                type="button"
                                className="story-row__open"
                                data-testid="story-row-open"
                                onClick={() => {
                                    if (active) {
                                        // An employee's thread surface sits over the Story; the
                                        // first click on the active Story brings the Story back.
                                        // A second click (no employee open) closes it as before.
                                        if (selectedAgent) {
                                            void store.selectAgent(null);
                                            return;
                                        }

                                        store.closeStory();
                                        return;
                                    }

                                    void store.openStory(row.id);
                                }}
                                aria-current={active ? 'true' : undefined}
                                title={
                                    active
                                        ? selectedAgent
                                            ? `back to ${row.title}`
                                            : `close ${row.title}`
                                        : attention
                                          ? `${row.title} — ${attention.label}`
                                          : `open ${row.title}`
                                }
                            >
                                <span className="story-row__title">{row.title}</span>
                                {attention ? (
                                    <span className="story-row__attention" data-tone={attention.tone}>
                                        {attention.label}
                                    </span>
                                ) : null}
                            </button>

                            {/* R1 (2026-12-02) — THE ROW'S VERBS SHARE THE TITLE LINE, in the corner the status
                                badge used to occupy: an optional compact Stop first, then the badge it displaced
                                (pending/completed only), then the gear. The cluster is a SIBLING of the open
                                button, never a child: a button inside a button is not a control a browser will
                                fire on its own, and these are verbs about the workspace rather than a second way
                                to open it. Delete no longer lives here at all — it moved to Settings, so no
                                accidental press on the list can destroy a workspace. */}
                            {trail ? (
                                <span className="story-row__trail" data-slot="trail">
                                    {stopsHere ? (
                                        <button
                                            type="button"
                                            className="button button--stop story-row__stop"
                                            data-testid={`story-row-stop-${row.id}`}
                                            title="halt dispatch and kill in-flight runs (P8)"
                                            onClick={() => void store.stop(row.id)}
                                        >
                                            Stop
                                        </button>
                                    ) : badge === undefined ? null : (
                                        <span className={`badge badge--${badge}`} data-tone={tone}>
                                            {STATUS_LABELS[badge]}
                                        </span>
                                    )}
                                    {onOpenSettings === undefined ? null : (
                                        <button
                                            type="button"
                                            className="story-row__settings"
                                            data-testid={`story-row-settings-${row.id}`}
                                            data-active={active && settingsOpen ? 'true' : 'false'}
                                            aria-label="Settings"
                                            title={`${row.title} settings — the auto-approve dial, the Editor lock and the Plotlines pipeline`}
                                            onClick={() => onOpenSettings(row.id)}
                                        >
                                            <SettingsGear />
                                        </button>
                                    )}
                                </span>
                            ) : null}

                            {/* U-3 / P1: the row is navigation; its controls are for the Story the
                                Author has actually opened. A closed Story needs no Clear row.

                                T4 (2026-11-30) — NO WORKSPACE-LEVEL RESUME. A workspace can be STOPPED as a whole
                                (the cord halts every piece and materializes every hold), but there is nothing to
                                "resume everything" back to: each phrase instance and each knowledge shelf is resumed
                                on its own row in the outline. The old button here re-armed the whole Story, which is
                                the aggregate resume the request retires.

                                R1 (2026-12-02) — DELETE MOVED TO SETTINGS. The row is now navigation, Stop and the
                                gear; the destructive verb lives in the pane the gear opens, guarded by the
                                completely-stopped rule (`SettingsPane`). */}
                            {clearsHere ? (
                                <span className="story-row__controls" data-slot="controls">
                                    <button
                                        type="button"
                                        className="button button--ghost"
                                        title="drop the pending hold without changing the Requirements"
                                        onClick={() => void store.clearPending(row.id)}
                                    >
                                        Clear
                                    </button>
                                </span>
                            ) : null}
                        </li>
                    );
                })}
            </ul>

            {storiesHasMore ? (
                <button
                    type="button"
                    className="button button--ghost panel__more"
                    data-testid="stories-load-more"
                    onClick={() => void store.loadMoreStories()}
                >
                    {/* WORKSPACE (2026-11-29) — the list pages WORKSPACES, so the button says workspaces. The desk's
                        line on the two nouns, stated once here because every surface under this heading follows it:
                        the CONTAINER the Author creates and deletes is a workspace, and the book inside it is still
                        the Story — which is the wire's own word for the artifact (`GET /stories`, `story_id`), and
                        the sentences that describe the book's phases, threads and runs keep naming it. */}
                    Load more workspaces
                </button>
            ) : null}

            {/* WORKSPACE CREATE (2026-11-30) — the name-only create, mounted by the press above and closed by the
                store making the new workspace the active one (`state.ts:createStory` commits `activeStoryId`). The
                backdrop is `position: fixed` (`styles/app.css`), so it is measured against the viewport rather than
                this rail's scroll box, and it is rendered HERE because the dialog belongs to the list it grows. */}
            <NewWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
        </div>
    );
}

export default StoriesPanel;
