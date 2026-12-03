// THE WORKSPACE PANES (2026-11-29). The Workspace column is Summary · Plotlines · Narrative, so this module now
// holds what is LEFT of the old folder stack after Folders, Continuity, Ideas and Digest were removed from the
// product: the per-phrase Requirements panel (`GoalPanel`, its own module), the per-phrase Findings list below, the
// Seed pane, and the Settings pane — which is no longer a folder under the phrases but the workspace's fourth
// destination, mounted by `StoryView` when `panel === 'settings'` (the workspace row's gear in `StoriesPanel` asks for
// it, WORKSPACE SETTINGS 2026-11-30).
// `StoryView` routes the Seed pane for `{panel:'summary', ref: phraseSeedRef()}` and nothing else.
//
// WHY THEY ARE PANES AND NOT A STACK: each one answers a different question (what the workspace is
// measured against, what decisions are owed, what the engine sees, how the machine is allowed to act). Putting
// them in the rail keeps the content area to the one question the Author is asking.
import { useEffect, useState } from 'react';
import { CostDistributionPanel } from './story-cost-distribution';
// R1 (2026-12-02) — Delete asks once, now in the desk's modal shape: the trigger in Settings opens a dialog that
// names the workspace and the consequence, and nothing is sent until that dialog's confirm (L-32).
import { ConfirmDialog } from './story-phase-controls';
// T4 (AC1) — the per-phrase findings filter and the phrase-title rule, both the RAIL's vocabulary: a pane's
// heading and the rail's lit row must be one fact (`phraseTitleFor`), and the pane's list and the rail's badge
// must be one filter (`phraseFindings`).
import { phraseFindings, phraseSeedTitle, phraseTitleFor } from './story-nav';
import type { StoryPhraseKey, StoryPhraseSpec } from './story-nav';
import type { PhraseCatalogEntry } from '../api';
import {
    EDITOR_GROUP_LOCKING_LABEL,
    EDITOR_GROUP_LOCKING_NOTE,
    // R4 — the one reading of a Story's chapter-count declaration (number / null / absent legacy).
    chapterCountRequestLine,
    // U4 (2026-11-29) — THE INSTANCE SCOPE. `phraseFindings` (story-nav) answers one KIND's claims, and since U2
    // a book has several instances of one kind ("Summary 1", "Summary 2") sharing that key; `focusedPhraseInstanceId`
    // says which row this frame is standing on and `findingsForPhraseInstance` cuts the list to it (legacy rows
    // with no `phrase_id` stay — `story-contract`'s one fallback rule, cited there).
    findingsForPhraseInstance,
    focusedPhraseInstanceId,
    findingKindLabel,
    findingKindToken,
    isEditorGroupLockingEnabled,
    isOpenFinding,
    // R1 (2026-12-02) — the live-run projection the Delete guard reads: `status:'stopped'` alone is not
    // "completely stopped" while a spawn/working/reporting run is still alive.
    isLiveRun,
    // U1 (2026-11-29) — the Author's finding verdicts: the pair shows on a PENDING row, and a row the crew
    // accepted on the Author's behalf (`approved_by:'auto'`, D-35) shows the final marker instead.
    CREW_ACCEPTED_NOTICE,
    isCrewAcceptedFinding,
    isPendingFinding,
    // T-W4 — Phrase ②'s dial: its words, its state, and the two sentences that say why it is shut.
    PLOTLINE_MODE_LABEL,
    PLOTLINE_MODE_NOTE,
    isPlotlinesGroupsEnabled,
    plotlinesModeRefusal,
    plotlinesModeTitle,
    plotlinesStarted
} from './story-contract';
import type { Cost } from '../../types';
import type { StoryActions, StoryViewData } from './story-contract';

/**
 * U-25 — Phrase ①'s Seed: the Author's own idea, shown read-only.
 *
 * WHY IT IS STILL THIS PANE. The Seed the rail used to pin above the phrases IS `story.idea` — the text
 * `server/phrase/catalog.ts:phraseSeedOf` hands Phrase ① as its Seed — so moving the row under Phrase ① needed no
 * new pane, only a route. What did change is the READING: the row now sits under a phrase, so the heading names
 * which phrase's Seed is open — `story-nav.phraseSeedTitle` plus this pane's `— the Author's idea`, byte-for-byte the
 * title `selectionTitle` composes for the same selection. With no `phrase` passed the pane keeps the heading it always
 * had.
 *
 * WHY THERE IS NO EDIT CONTROL. The Author's idea has no write verb on this desk today — no route, no action in the
 * pinned `StoryActions` — so the pane stays a reading surface with its P5 badge rather than inventing one. (Known
 * gap: the Author who wants to change the idea has nowhere to type it here.)
 */
export function SeedPane({ view, phrase }: { view: StoryViewData; phrase?: StoryPhraseSpec }) {
    return (
        <section className="sv-pane sv-seed-pane" aria-label="Seed">
            <header className="sv-pane-head">
                {/* U-25 — the phrase prefix is the whole retitling: the desk has no story-level Seed, and the
                    Author opening this row from under a phrase has to be told WHICH phrase's text follows. */}
                <h3 className="sv-pane-title">
                    {phrase === undefined
                        ? "Seed — the Author's idea"
                        : `${phraseSeedTitle(phrase)} — the Author's idea`}
                </h3>
                <span className="sv-pane-badge">
                    Author-written · read-only for every agent, every phrase, forever (P5)
                </span>
            </header>

            <p className="sv-seed-body">{view.story.idea}</p>
            {/* §10 / §3.3 — the Editor's ACCEPTED Seed Brief is a derived record, never an edit of
                the Seed (P5). The pane shows its logline only: the brief is an input, not the
                contract (phase ②/③ measure against the locked Summary and the raw Seed, C-14). */}
            {view.seed_brief ? (
                <p className="sv-seed-brief">The Editor&apos;s brief: {view.seed_brief.logline}</p>
            ) : null}
            {/* R4 (W2) — THE DECLARATION, NOT THE DEFAULT. `chapter_count_request` has three states (a number the
                Author declared, `null` for "the Editor decides", and ABSENT on a book written before the create
                asked), and the number the book runs on (`summaries.chapter_count`, what C-0 fails on) is a different
                fact. The old line printed that running number under a sentence that read like the Author's own
                measure, so a book the Editor sized showed a count nobody had named. `story-contract.chapterCountRequestLine`
                states which of the three it is and then the count it is honored against — one rule, and every surface
                that quotes a count quotes the same reading. It renders with or without a Summary row: "you choose" is
                still the answer the Author gave, and an absent Summary is a state to name (the line says so). */}
            <p className="sv-seed-measure" data-testid="seed-measure">
                {chapterCountRequestLine(view.story, view.summary?.chapter_count)}
            </p>
        </section>
    );
}

export interface SettingsPaneProps {
    view: StoryViewData;
    actions: StoryActions;
}

/**
 * The Settings folder: D-35 / D-35b's auto-approve dial, and R2's Editor-locking switch.
 *
 * Both are one decision each — which findings skip the approval gate (and where the drain threshold sits, since
 * D-35b fused them), and whether the Editor may commit one Summary group — and both are the Author's to make, so
 * they live on the one pane that answers "how may the machine act on my behalf?".
 *
 * R1 (2026-12-02) — IT ALSO OWNS THE WORKSPACE'S ONE DESTRUCTIVE VERB: Delete moved here from the workspace row, so
 * an accidental press on the navigation list cannot destroy a workspace. The press stays shut until the workspace
 * is COMPLETELY stopped — `status:'stopped'` and no live run — and the button's title says which half is missing.
 */
export function SettingsPane({ view, actions }: SettingsPaneProps) {
    const { story } = view;
    // T-W4 — the Phrase ② dial's shut-reason, computed ONCE: the checkbox's `disabled`, its `title` and the sentence
    // under it are three readings of one refusal (`story-contract.plotlinesModeRefusal`), so a greyed box can never
    // promise a different reason than the line beside it. `plotlinesStartedNow` is the same flag on its own, for the
    // two places that render the "closed" mark rather than a refusal.
    const plotlinesModeRefuse = plotlinesModeRefusal(view, actions.setPlotlinesMode !== undefined);
    const plotlinesStartedNow = plotlinesStarted(view);

    // R1 (2026-12-02) — DELETE IS A SETTINGS VERB, and it is possible only when the workspace is COMPLETELY
    // stopped: `status:'stopped'` AND zero live runs. `author_stop` is deliberately not consulted — a workspace
    // stopped before that flag existed is still stopped, while a `ready` row carrying `author_stop` is not
    // "completely stopped". The live-run count uses the same `isLiveRun` projection every run panel uses, so the
    // control cannot disagree with the crew list about what is still alive.
    const liveRuns = view.runs.filter(isLiveRun).length;
    const fullyStopped = story.status === 'stopped' && liveRuns === 0;
    const deleteBound = actions.deleteStory !== undefined;
    const deleteDisabled = !fullyStopped || !deleteBound;
    // U-16 — a shut control states why, and the three reasons are distinct: an unbound shell, runs still
    // finishing, or a workspace that was never stopped. The order puts the live count first because a stopped
    // workspace can still be waiting on a run; a live workspace's blocking action is still Stop, which the
    // sentence names.
    const deleteRefusal = !deleteBound
        ? 'This shell cannot delete a workspace: the delete verb is not bound here.'
        : liveRuns > 0
          ? `Waiting for ${liveRuns} live run(s) to finish — the workspace is not completely stopped yet.`
          : story.status !== 'stopped'
            ? 'Stop the workspace first — use the Stop button beside its name in the Workspaces list.'
            : undefined;
    // The fixed note and the enabled-state sentence are one string so the paragraph's text is exact and a test can
    // pin it without depending on JSX whitespace between a text node and a conditional expression.
    const deleteNote =
        'Deleting a workspace removes every record, its knowledge directory, its sessions and its threads — this cannot be undone.' +
        (fullyStopped ? ' The workspace is completely stopped: no run is still live.' : '');
    // The modal is mounted only while it is open: a closed dialog is not a second Delete the keyboard can reach.
    const [deleteOpen, setDeleteOpen] = useState(false);

    return (
        <section className="sv-pane sv-settings" aria-label="Settings">
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">Settings — how the machine may act</h3>
                {/* The dials named in one line, so the pane's own header says what is switchable here before
                    the Author scrolls it. R2 added the Editor-locking switch, and T-W4 added Phrase ②'s pipeline
                    dial: the auto-approve dial still sets the gate AND the drain threshold. */}
                <span className="sv-pane-badge">
                    the approval gate and the drain threshold (D-35, D-35b) · who may lock a phrase group (R2) · which
                    pipeline Plotlines writes (T-W4)
                </span>
            </header>

            <div className="sv-dial" aria-label="Auto-approve dial">
                <span className="sv-dial-title">
                    auto-approve dial (D-35) — the same switch sets when the crew stops looking (D-35b)
                </span>
                <ul className="sv-dial-costs">
                    {view.vocabulary.finding_costs.map((cost) => {
                        const covered = story.auto_approve.includes(cost);
                        const nextSet = view.vocabulary.finding_costs.filter((candidate) =>
                            candidate === cost ? !covered : story.auto_approve.includes(candidate)
                        );

                        return (
                            <li className={`sv-dial-cost${covered ? ' sv-dial-on' : ' sv-dial-off'}`} key={cost}>
                                <input
                                    type="checkbox"
                                    checked={covered}
                                    disabled={!actions.setAutoApprove}
                                    title={
                                        actions.setAutoApprove
                                            ? covered
                                                ? `Stop auto-approving ${cost}: the crew raises it and waits for you`
                                                : `Let ${cost} findings start work without asking (D-35). This also moves when the crew stops looking (D-35b).`
                                            : 'The dial endpoint has not landed yet (D-35)'
                                    }
                                    aria-label={`${cost} auto-approve`}
                                    onChange={() => void actions.setAutoApprove?.(story.id, nextSet as Cost[])}
                                />
                                <span className="sv-dial-cost-name">{cost}</span>
                                <span className="sv-dial-cost-note">
                                    {covered
                                        ? 'starts work without asking · counts as work when draining'
                                        : 'waits for you · the crew raises it and stops'}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </div>

            <div className="sv-setting" data-testid="setting-editor-group-locking">
                {/* R2 — THE EDITOR-LOCKING DIAL, and it is off until the Author says otherwise.
  
                    WHY IT SITS ON THIS PANE. Everything else here answers "how may the machine act on my
                    behalf?" (D-35's dial is the same shape for the same reason): this one answers whether the
                    Editor may commit ONE group of the Summary — a smaller decision than locking a phase, and a
                    bigger one than approving a finding, because a locked group stops being editable and rewrites
                    what the other four groups have to live with. Absent means OFF (`story-contract.
                    isEditorGroupLockingEnabled`), so a Story written before the Setting exists — or a `PATCH` body
                    that never mentioned it — keeps the rule the Author has always had.
  
                    THE SENTENCE IS THE DECISION. An Editor locking a group on its own judgement is easy to
                    under-read from a label, so the note under the control says what the Editor weighs (the Critic
                    findings open on that group NOW, and the Reader's score and rationale beside them — the same
                    two facts this pane prints, which is why the Author can audit a lock after the fact) and who
                    can undo it (only the Author — the Editor never lifts its own lock).
  
                    `checked` is the Setting's state rather than local state, and the write is an explicit boolean,
                    so the box shows what the server echoed after `mutate` re-read the Story — not what was
                    clicked (P1: the durable store is the only memory). With no verb bound, the box is disabled and
                    says so (U-16), and the pane still tells the Author which way the Story currently stands. */}
                <label className="sv-setting-row" data-testid="setting-editor-group-locking-row">
                    <input
                        type="checkbox"
                        checked={isEditorGroupLockingEnabled(story)}
                        disabled={!actions.setEditorGroupLocking}
                        aria-label={EDITOR_GROUP_LOCKING_LABEL}
                        data-testid="editor-group-locking"
                        title={
                            actions.setEditorGroupLocking
                                ? isEditorGroupLockingEnabled(story)
                                    ? 'Stop letting the Editor lock phrase groups: only you would commit a group again.'
                                    : 'Let the Editor lock a phrase group in, on its own judgement over the Critic findings and the Reader score for it. Only you can unlock one.'
                                : 'The Story settings route is not available in this shell, so the Setting cannot be changed.'
                        }
                        onChange={(event) =>
                            void actions.setEditorGroupLocking?.(story.id, event.currentTarget.checked)
                        }
                    />
                    <span className="sv-setting-name">{EDITOR_GROUP_LOCKING_LABEL}</span>
                </label>
                <p className="sv-setting-note" data-testid="editor-group-locking-note">
                    {EDITOR_GROUP_LOCKING_NOTE}
                </p>
            </div>

            <div className="sv-setting" data-testid="setting-plotlines-mode">
                {/* T-W4 — PHRASE ②'s DIAL, and it is off until the Author says otherwise (`plotlines_mode` absent
                    means `'classic'`, which is every book written before the phrase existed).

                    WHY IT SITS BESIDE THE EDITOR-LOCKING SWITCH. Both answer "how may the machine act on my
                    behalf?", and both decide WHOSE model of the artifact is authoritative: R2's switch says whether
                    the Editor may commit one Summary group; this one says whether Plotlines commits CONTRACTS (one
                    entry per chapter, each with its `must_happen`/`must_change` and its own revisions) or the
                    classic §4.3 tools keep owning the plotline records.

                    WHY IT CLOSES ON THE START. The start copies the Seed, the brief is written from that Seed, and
                    the entries are materialized from the brief — all three under the mode that was standing. A dial
                    that stayed live afterwards would let a later click strand rows the new mode cannot explain, so
                    the route refuses the write (409) and the control refuses it first, off the same projected flag
                    (`story.phrase_started.plotlines`), and says why. A started book still reads which mode it runs
                    on: the box stays ticked and disabled rather than disappearing.

                    `checked` is the Setting's state, not local state (P1), and the write is an explicit mode word —
                    turning a dial OFF has to be a body the server can tell apart from a body that never mentioned
                    it, exactly as `editor_group_locking` is written. */}
                <label
                    className="sv-setting-row"
                    data-testid="setting-plotlines-mode-row"
                    title={plotlinesModeRefuse === '' ? undefined : plotlinesModeRefuse}
                >
                    <input
                        type="checkbox"
                        checked={isPlotlinesGroupsEnabled(story)}
                        disabled={!actions.setPlotlinesMode || plotlinesStartedNow}
                        aria-label={PLOTLINE_MODE_LABEL}
                        data-testid="plotlines-mode"
                        title={plotlinesModeTitle(story, plotlinesModeRefuse, !isPlotlinesGroupsEnabled(story))}
                        onChange={(event) => {
                            // The handler guards too, not just the `disabled` attribute: every other shut control
                            // in this package refuses in its handler (the handoff's start, the group revise, the
                            // lock pair), and a write the settings route would answer with a 409 must not leave
                            // the desk whatever the browser does with a click on a disabled box.
                            if (!actions.setPlotlinesMode || plotlinesStartedNow) return;

                            void actions.setPlotlinesMode(story.id, event.currentTarget.checked ? 'groups' : 'classic');
                        }}
                    />
                    <span className="sv-setting-name">{PLOTLINE_MODE_LABEL}</span>
                    {/* One word for the dial's state, in TEXT, so the row is readable without the checkbox's shape:
                        a started phrase's box is ticked AND shut, and "closed" is the fact that would otherwise
                        live only in a greyed control. */}
                    {plotlinesStartedNow ? (
                        <span className="sv-setting-quiet" data-testid="plotlines-mode-closed">
                            closed with the start
                        </span>
                    ) : null}
                </label>
                <p className="sv-setting-note" data-testid="plotlines-mode-note">
                    {PLOTLINE_MODE_NOTE}
                </p>
                {plotlinesStartedNow ? (
                    <p className="sv-setting-note sv-setting-note--closed" data-testid="plotlines-mode-refusal">
                        {plotlinesModeRefusal(view, true)}
                    </p>
                ) : null}
            </div>

            <CostDistributionPanel distribution={view.cost_distribution} costs={view.vocabulary.finding_costs} />

            {/* R1 (2026-12-02) — THE DESTRUCTIVE VERB LIVES HERE, not on the workspace row: a navigation list is
                the last place an accidental press should be able to destroy a workspace. It is the Settings'
                destructive section, and it stays SHUT until the workspace is completely stopped — the status is
                `stopped` AND no live run remains — with the reason in the button's title (U-16). The confirm is
                still two presses (L-32), but the second one is in a dialog: the trigger only opens the ask.

                SUCCESS NEEDS NO NAVIGATION HERE. `state.ts:deleteStory` clears `activeStoryId` when the open
                workspace goes, and `StorylineApp`'s reset of the selection is what returns the desk home.

                BOTH HALVES ARE REQUIRED before the dialog can confirm: a live workspace must not reach it, and a
                shell with no verb must not offer a button that sends nothing. */}
            <div className="sv-setting sv-setting--danger" data-testid="setting-delete-workspace">
                <span className="sv-setting-name">Delete workspace</span>
                <p className="sv-setting-note" data-testid="delete-workspace-note">
                    {deleteNote}
                </p>
                <button
                    type="button"
                    className="button button--delete"
                    data-testid="delete-workspace-trigger"
                    disabled={deleteDisabled}
                    title={
                        deleteDisabled
                            ? deleteRefusal
                            : `Delete "${story.title}"? This cannot be undone.`
                    }
                    onClick={() => setDeleteOpen(true)}
                >
                    Delete workspace
                </button>
                <ConfirmDialog
                    open={deleteOpen}
                    title="Delete workspace"
                    message={`Delete "${story.title}"? This cannot be undone.`}
                    confirmLabel="Delete"
                    onConfirm={
                        fullyStopped && deleteBound ? () => void actions.deleteStory?.(story.id) : undefined
                    }
                    onClose={() => setDeleteOpen(false)}
                    testId="delete-workspace"
                />
            </div>
        </section>
    );
}

/**
 * T4 (AC1) — THE FINDINGS LIST OF ONE PHRASE, rendered INSIDE that phrase's pane.
 *
 * WHY THE STORY-LEVEL FOLDER IS GONE. `panel:'findings'` collected every phrase's claims into one flat list,
 * which read across a book whose loop runs on THREE phrases at once: an Author approving a Summary finding
 * scrolled past chapter defects that are nobody's decision yet, and the rail's mark had to guess a folder.
 * The finding's own `phrase_key` (types.ts:Finding.phrase_key) says where a claim lives, and
 * `story-nav.phraseFindings` is the single filter — the pane and the rail's badge cannot disagree. A row with
 * no key is UNSCOPED and shows everywhere, because hiding an unattributed claim makes it unanswerable.
 *
 * THE ROW MARKUP IS THE OLD FOLDER'S, CLASS FOR CLASS (T3's kind chip, cost/state tags, closed list): the
 * tests that pin WHAT a row claims keep answering the same question, only scoped to one phrase now. The
 * approve/discard pair is the folder's verb, moved home — a PENDING row on ITS phrase gets its verdict buttons
 * (the Author standing on Summary decides Summary claims, and U1 lets them decide it at any time while the row
 * is still undecided); when the shell wires no verb the row stays plain text, as the folder always did without
 * one. A row the crew accepted on the Author's behalf gets neither: it is final (U1, D-35).
 *
 * U4 (2026-11-29) — AND SCOPED TO ONE INSTANCE, not merely to one kind. `phrase_key` says WHICH KIND owns a
 * claim, and since U2 a book runs several instances of one kind at once, each with its own defects; the pane
 * under `Summary 2` lists Summary 2's rows and the closed summary counts that same list. The rule, the legacy
 * fallback and the reason it lives in one helper are all at `story-contract.findingsForPhraseInstance`.
 */
export function PhraseFindings({
    view,
    phraseKey,
    phrases,
    actions = {}
}: {
    view: StoryViewData;
    phraseKey: StoryPhraseKey;
    phrases?: PhraseCatalogEntry[] | null;
    actions?: StoryActions;
}) {
    // U4 (2026-11-29) — TWO CUTS, ONE ORDER. The KIND cut first (`story-nav.phraseFindings`: the row's own
    // `phrase_key`, with the unscoped row joining every phrase), then the INSTANCE cut
    // (`story-contract.findingsForPhraseInstance`) against the row this frame is focused on. The order is what
    // keeps the fallbacks honest: an unattributed row survives both cuts and stays answerable, while a claim
    // filed against Summary 1 no longer sits under Summary 2 — the mixing the instance model made real, because
    // `projections.ts:2602` scopes a `?phrase=` read's findings by KEY and a book's instances share one key.
    // `open`, `closed` and the `N closed findings` summary all read `rows`, so the list and its counts cannot
    // disagree about which instance they are describing.
    const rows = findingsForPhraseInstance(phraseFindings(view, phraseKey), focusedPhraseInstanceId(view, phraseKey));
    const open = rows.filter(isOpenFinding);
    // 2026-11-30 — THE LIST'S ONE FILTER IS OPEN-BY-DEFAULT. The pane shows only the claims still owed an answer;
    // the `Show all` toggle beside the title is the Author's way to see the hidden/closed/fixed history without
    // putting it in front of every visit. One toggle, one list, no separate `N closed findings` drawer.
    const [showAll, setShowAll] = useState(false);
    // A different phrase is a different list: walking the rail resets the filter to its open-only default.
    useEffect(() => setShowAll(false), [phraseKey]);
    const visible = showAll ? rows : open;
    // T4 — the heading names the PHRASE, off the rail's own vocabulary (`phraseTitleFor`: preset title,
    // custom catalog title, or the bare key when the catalog has not landed). "Findings — Narrative" and the
    // rail's lit row are one fact, never two spellings.
    const phraseTitle = phraseTitleFor(phraseKey, phrases);
    const { story } = view;
    // The verdict pair, only when the shell actually binds it (every StoryActions verb is optional).
    const approve = actions.approveFinding
        ? (findingId: string) => void actions.approveFinding?.(story.id, findingId, 'approved by the Author')
        : undefined;
    const discard = actions.discardFinding
        ? (findingId: string) => void actions.discardFinding?.(story.id, findingId, 'discarded by the Author')
        : undefined;
    // U1 (2026-11-29) — WHICH open rows may still be answered HERE. `open` is the whole ladder below `fixed`
    // (unconfirmed, confirmed, approved); the pair belongs on the PENDING two (`isPendingFinding`), because an
    // `approved` row already carries a decision and the crew has armed the Writer work that follows it (D-34).
    // A row the crew approved on the Author's behalf (`approved_by:'auto'`, D-35) is FINAL — `isCrewAcceptedFinding`
    // is that test, and the row below prints `CREW_ACCEPTED_NOTICE` instead of a control. There is no undo verb
    // server-side, so finality is shown by absence plus the sentence, never by a greyed button.

    return (
        <section className="sv-pane sv-findings" aria-label={`Findings — ${phraseTitle}`} data-testid="phrase-findings">
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">Findings</h3>
                <label className="sv-findings-toggle">
                    <input
                        type="checkbox"
                        data-testid="findings-show-all"
                        checked={showAll}
                        onChange={(event) => setShowAll(event.target.checked)}
                    />
                    <span>Show all</span>
                </label>
            </header>

            {visible.length === 0 ? (
                <p className="sv-chapters-none">
                    {showAll ? 'No findings on this phrase.' : 'No open findings on this phrase.'}
                </p>
            ) : (
                <ul className="find-list">
                    {visible.map((finding) => (
                        <li
                            className={`find-row find-row--${finding.cost}${isOpenFinding(finding) ? '' : ' find-row--closed'}`}
                            key={finding.id}
                        >
                            <div className="find-head">
                                {/* T3 — WHAT the row claims, ahead of what it costs: an Issue is a contradiction
                                    the text has to repair, a Proposal is a change worth weighing. The kind survives
                                    the move into the phrase pane untouched. */}
                                <span
                                    className={`sv-finding-kind sv-finding-kind--${findingKindToken(finding.kind)}`}
                                    data-testid={`finding-${finding.id}-kind`}
                                >
                                    {findingKindLabel(finding.kind)}
                                </span>{' '}
                                <span className="find-tags">
                                    <span className={`sv-finding-cost sv-cost-${finding.cost}`}>{finding.cost}</span>
                                    <span className={`find-state find-state--${finding.state}`}>{finding.state}</span>
                                </span>
                                <span className="find-title">{finding.title}</span>
                                {finding.seen_count > 1 ? (
                                    <span className="find-seen">{finding.seen_count}× seen</span>
                                ) : null}
                            </div>
                            <p className="find-meta">
                                {finding.criterion_ref} · on {finding.target_ref}
                            </p>
                            {finding.detail ? <p className="find-detail">{finding.detail}</p> : null}
                            <p className="find-evidence">evidence — {finding.evidence}</p>
                            {/* U1 (2026-11-29) — the verdict, on the phrase that owns the claim, and only while the
                                row is still the Author's to answer (`isPendingFinding`). An `approved` row has an
                                answer on it already, and a row the crew approved on the Author's behalf is CLOSED:
                                the sentence under this branch is the whole control it gets. */}
                            {isPendingFinding(finding) && (approve || discard) ? (
                                <div className="find-actions">
                                    {approve ? (
                                        <button
                                            type="button"
                                            className="button button--ghost"
                                            data-testid={`finding-${finding.id}-approve`}
                                            onClick={() => approve(finding.id)}
                                        >
                                            Approve
                                        </button>
                                    ) : null}
                                    {discard ? (
                                        <button
                                            type="button"
                                            className="button button--ghost"
                                            data-testid={`finding-${finding.id}-discard`}
                                            onClick={() => discard(finding.id)}
                                        >
                                            Discard
                                        </button>
                                    ) : null}
                                </div>
                            ) : null}
                            {/* U1 (2026-11-29) — THE FINAL VERDICT, in place of the pair above. D-35's sweep
                                writes `approved_by:'auto'` when the crew accepts a claim on the Author's behalf,
                                and that acceptance is the one thing on this screen the Author may not take back —
                                the Writer is already working from it (D-34). No control, and the sentence says so
                                in the same words in every surface that lists findings. */}
                            {isCrewAcceptedFinding(finding) ? (
                                <p className="find-final" data-testid={`finding-${finding.id}-final`}>
                                    {CREW_ACCEPTED_NOTICE}
                                </p>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
