// §10.1 — the four-region shell: STORIES | THE STORY | EMPLOYEES, with the DIRECTIVE bar at the
// foot of the content column (it belongs to the Story/desk, not to the whole window).
//
// WHY THIS FILE IS ONLY A SHELL: §10.1 fixes the regions; the later waves fill them. Anything
// that reads a Story's contents (the Seed card, the Summary pane, the Ideas tray, the prose
// editor, the crew cards) is W10/W11's surface, so it is imported from the
// component that owns it and rendered into the region the layout names. The shell's own job is
// three things and nothing else: the store lifecycle, the home-vs-story switch (U-10: the queue
// IS the home view), and keeping the directive bar at the bottom of the content (U-9) — fixed to
// the viewport on a phone, where the content column is the whole screen (like the harness composer).
//
// THE RIGHT REGION IS ALWAYS THE EMPLOYEE ROSTER: the shell keeps all three columns in place
// whether it is showing the home desk, a Story, or an employee's threads. The centre changes with
// the Author's selection; the roster does not move into the content column.
//
// THE MODEL THE REGIONS SPEAK, in one place (V-1). Every Story owns its own harness: its
// knowledge directory and its phase sessions are scoped to that Story, and nothing crosses
// between stories. The EMPLOYEES are the one global thing — the right rail is the roster the
// server defines once and every Story's threads run as agents under. A phrase (P1/P3/P4) is
// one phase session against the Story's Goal; each Run it dispatches is one thread inside that
// session. The phrase/thread history is NOT a rail panel: clicking an employee tile replaces the
// centre with that employee's threads, grouped by Story then phrase. There is no main agent: the
// loop is fully autonomous from the Goal the Author types into the directive, and a thread is
// dispatched because the Goal still has work.

import { useEffect, useState } from 'react';

import { AgentThreadsView } from './components/AgentThreadsView';
import { DirectiveBar } from './components/DirectiveBar';
import { AgentsPanel } from './components/AgentsPanel';
import { HomeDesk } from './components/HomeDesk';
import type { HomeTab } from './components/HomeDesk';
import { StoriesPanel } from './components/StoriesPanel';
import { StoryOutline } from './components/StoryOutline';
import { StoryView } from './components/StoryView';
import { TopBar } from './components/TopBar';
import { DEFAULT_STORY_SELECTION, phraseLandingSelection, phraseSpecFor } from './components/story-nav';
import type { StoryPhraseKey, StorySelection } from './components/story-nav';
import { DashboardContext, defaultDashboardStore, useDashboard, useDashboardStore, type DashboardStore } from './state';
import { shellActions, storyFrame, storyViewData } from './shell-binding';
import type { StoryViewData } from './components/story-contract';
// T4 — the accept's receipt, which the landing hook carries (see `enterPhrase`) and the frame prints. The rail's
// selection is the shell's state; the receipt is only ever EVIDENCE the landing rule reads.
// WORKSPACE (2026-11-29) — `UNREAD_WORKSPACE_KNOWLEDGE` is the frame a workspace has before its read lands, so the
// shell resolves the record to ONE frame for the panes (see `activeWorkspaceKnowledge`).
import { UNREAD_WORKSPACE_KNOWLEDGE, type PhaseLockReceipt } from './api';

export function StorylineApp(props: { store?: DashboardStore }) {
    const store = props.store ?? defaultDashboardStore();
    return (
        // The app-wide store by default; a test passes one built on a fake client.
        <DashboardContext.Provider value={store}>
            <Shell />
        </DashboardContext.Provider>
    );
}

/** The regions themselves, split out so the store injection above stays one line. */
function Shell() {
    const store = useDashboardStore();
    const {
        activeStoryId,
        stories,
        storyViews,
        phrases,
        phraseErrors,
        // T-W4 — Phrase ②'s read and its failure, destructured beside the Summary's because they are the same kind
        // of thing on the frame: a second route with its own in-flight state, feeding the Plotlines pane.
        phraseDetails,
        phraseDetailErrors,
        // T6 (2026-11-28) — Phrase ③'s read and its failure, on the same footing. The rail row this feeds is the
        // numbered ③, so the prose rows are not an extra surface bolted onto the desk: they are what the phase the
        // Author is standing in renders.
        narrativeDetails,
        narrativeErrors,
        reviewedErrors,
        groupLockErrors,
        // T4 — the last accept's receipt per Story. It rides the frame for the pane that prints it; the landing
        // decision takes the same object from the verb's own result (see `enterPhrase`).
        phaseLockReceipts,
        // R1 (W2) — the one-shot landing the create committed once its re-reads landed; this is the frame that spends it.
        phraseLanding,
        templates,
        agents,
        selectedAgent,
        agentThreads,
        agentThreadsHasMore,
        agentModels,
        loop,
        // T2 (2026-11-28) / WORKSPACE (2026-11-29) — the knowledge frames, one PER WORKSPACE. Destructured as the
        // record rather than resolved here at the top because the shell reads it in two places (the content pane and
        // the Directive bar's focus), and the rule "the frame of the workspace on screen, unread when the store has
        // no key" belongs in ONE function — see `activeWorkspaceKnowledge` below. What has not changed is the
        // threading: the rail's Knowledge section and the four subdirectory panes take the frame BESIDE `storyData`,
        // never inside it, so nothing can mistake a workspace row for a per-Story slice.
        workspaceKnowledge,
        // T4 (2026-11-29) — the WORKSPACE phrase catalog. Like the knowledge frame it belongs to no Story: the
        // rail's custom rows, the custom pane's title and the crew line's attribution all read THESE rows, and
        // the add/remove verbs below refresh THIS slot. Destructured whole because `null` ("unread") is a
        // meaning the rail renders, not something to default away.
        phraseCatalog,
        // S2 (2026-11-29) - the rail's TREE rows, their failure, and the instance each Story's frame is FOCUSED on.
        // Destructured whole for the standing reason: absent ("unread") is a meaning the rail renders - the kind rows
        // it falls back to - and defaulting it away would paint an empty tree over a book with four Summaries.
        phraseInstances,
        phraseInstanceErrors,
        activePhraseIds,
    } = useDashboard();

    // The stream is the Dashboard's pulse: one subscription for the whole shell, torn down on
    // unmount (React StrictMode's double-mount is why the teardown has to be real).
    useEffect(() => store.start(), [store]);

    /** Which phrase or folder the content area is showing (the rail's one piece of UI state). */
    const [selection, setSelection] = useState<StorySelection>(DEFAULT_STORY_SELECTION);
    /**
     * WORKSPACE SETTINGS (2026-11-30) — the workspace whose Settings pane the row's gear asked for.
     *
     * The gear sits on every workspace row, including rows the Author has not opened. Pressing one of those is two
     * moves at once — open that workspace, then stand the centre on its Settings — and the second move has to wait for
     * the first to make it the active workspace. This is that wait, one id wide; `null` means no gear press is
     * pending. A press on the ALREADY active row never sets it: there is nothing to wait for.
     */
    const [settingsStoryId, setSettingsStoryId] = useState<string | null>(null);
    /**
     * The home desk's tab: it labels the input when no workspace is open.
     *
     * C4 / WORKSPACE (2026-11-29) — IT OPENS ON CREATE. The comment above this line has promised that since the
     * upgrade, and the initializer did not keep the promise: `requests` was the first render, so an Author who had
     * never made a workspace landed on an empty queue with a bar labelled "Directive" and the one act that makes
     * the desk usable hidden behind a tab. The queue is still one click away, and it stays the desk's only
     * cross-workspace surface: a workspace the Author closed can still be waiting on a decision, and a hold with
     * no open workspace has nowhere else to be seen. What did NOT change is the tab order or the create's meaning:
     * the press makes a WORKSPACE, and it starts no phrase.
     */
    const [homeTab, setHomeTab] = useState<HomeTab>('create');

    // A Story opens on its Summary; a different book must not keep the last one's pane.
    useEffect(() => {
        setSelection(DEFAULT_STORY_SELECTION);
    }, [activeStoryId]);

    // B4 (2026-12-02) — A DELETED INSTANCE CANNOT STAY THE SELECTED ONE. The rail and the pane both address a row by
    // its id (`selection.phrase`), and a hard delete removes that row from the instance read. Once the read has
    // landed without it, the selection falls back to the KIND's own pane (`{panel}` with no phrase) rather than
    // painting a heading, a title bar and a Seed sentence for a row the server no longer has. Absent rows mean the
    // read has not landed: the desk then keeps the selection instead of guessing that a row it has not seen is gone.
    useEffect(() => {
        if (activeStoryId === null) return;
        if (selection.phrase === undefined) return;

        const rows = phraseInstances[activeStoryId];

        if (rows === undefined) return;
        if (rows.some((row) => row.id === selection.phrase)) return;

        setSelection({ panel: selection.panel });
    }, [activeStoryId, phraseInstances, selection]);

    // WORKSPACE SETTINGS (2026-11-30) — THE GEAR'S LANDING, and it is declared AFTER the reset on purpose: effects run
    // in declaration order, so the reset writes the Summary first and this writes the Settings pane last. The pair
    // cannot be folded into one effect (`settingsStoryId` clearing itself would re-run that effect and reset the pane
    // the Author just asked for), and two ordered writers are the smaller rule.
    useEffect(() => {
        if (settingsStoryId === null || settingsStoryId !== activeStoryId) return;

        setSelection({ panel: 'settings' });
        setSettingsStoryId(null);
    }, [settingsStoryId, activeStoryId]);

    // R1 (W2) — WHERE THE DESK LANDS after a create that started a phrase.
    //
    // The reset above is right for every other move, but a book created straight onto Phrase ② is open ON that
    // phrase's work, and a Summary pane is the one surface it does not have yet. `state.ts:createStory` re-reads
    // the Story, the Summary phrase and the started phrase's own detail BEFORE it commits the hint, so this effect
    // runs on a frame that can be checked rather than guessed at:
    //   - `story-nav.phraseLandingSelection` answers `undefined` unless the projection (`phrase_started`) proves
    //     that phrase started — a create whose read failed, or whose row says the phrase is not open, keeps the
    //     Summary the reset put there;
    //   - the hint is consumed on the first frame that matches its Story, proved or not, because a hint that
    //     outlived the create it belongs to would move the rail on a later, unrelated open of the same book.
    useEffect(() => {
        if (phraseLanding === null) return;
        if (activeStoryId === null) return;
        if (phraseLanding.story_id !== activeStoryId) return;

        const landed = phraseLandingSelection(storyFrame(store, activeStoryId), phraseLanding.phrase_key);

        // Clearing re-renders this effect with `null`, which is the one-shot's whole teardown.
        store.takePhraseLanding();

        if (landed !== undefined) setSelection(landed);
    }, [phraseLanding, activeStoryId, store]);

    const story = activeStoryId ? stories.find((row) => row.id === activeStoryId) : undefined;
    const view = activeStoryId ? storyViews[activeStoryId] : undefined;
    // R6: the Summary phrase is the rail's other half, so the desk's one model carries it too — the
    // rail needs the group rows for its child entries and the Overview pane needs the composed text.
    // A missing entry is a read that has not landed (or failed), which the panes render as their own
    // state rather than as an empty Summary.
    const phrase = activeStoryId ? phrases[activeStoryId] : undefined;
    // R-T2/F2 — the phrase read's CACHED FAILURE travels with the frame, so a grouped book whose read got a
    // 503 says which it is (in flight, or failed) instead of drawing a loading line forever. `phrases` alone
    // cannot answer that: an absent entry means both. The failure is the phrase read's own, so the Story
    // payload, the folders and the rest of the desk keep rendering exactly as they did.
    const phraseError = activeStoryId ? phraseErrors[activeStoryId] : undefined;
    // D-68 — the choose's cached refusal travels with the frame for the same reason, so the Summary tab can
    // print the 409's own sentence beside the Choose button that raised it (and keep printing it through the
    // refresh the refusal triggers). It is per-Story, so a refusal from another book never follows the Author.
    const reviewedError = activeStoryId ? reviewedErrors[activeStoryId] : undefined;
    // R1 — the group lock/unlock refusals travel as the store's whole record for the same reason, keyed
    // `<storyId>:<groupId>`. No filtering happens here because the key already names the Story: the group pane
    // looks its own row up (`story-contract.groupLockError`), so a refusal made on another book, or on another
    // group of this one, can never be the sentence this pane prints.
    const storyData = view
        ? (storyViewData(
              view,
              templates,
              phrase,
              phraseError,
              reviewedError,
              groupLockErrors,
              // T-W4 — Phrase ②'s read and its own failure, per Story for the same reason the Summary's are: the
              // Plotlines pane has to say which of the three states it is in (in flight, failed, read) and must
              // never borrow the Summary read's sentence to do it.
              activeStoryId ? phraseDetails[activeStoryId] : undefined,
              activeStoryId ? phraseDetailErrors[activeStoryId] : undefined,
              // T6 — Phrase ③'s prose rows and their failure, per Story, threaded the same way and for the same
              // three reasons: a third route with its own in-flight state, its own failure sentence, and rows the
              // pane may not invent. This is also the frame the PLOTLINES ACCEPT's landing reads — the start
              // commits the Narrative read, and `phraseLandingSelection` proves Phrase ③ open from it.
              activeStoryId ? narrativeDetails[activeStoryId] : undefined,
              activeStoryId ? narrativeErrors[activeStoryId] : undefined,
              // T4 — the accept's receipt, per Story, so the line under the Accept control is the receipt THIS
              // book's last lock answered with. Absent for a book that never pressed it.
              activeStoryId ? phaseLockReceipts[activeStoryId] : undefined,
              // S2 (2026-11-29) - the rail's TREE, its failure and the instance the frame is FOCUSED on, per Story for
              // the same reason the reads are: the rail lists ROWS, and a Story holds several instances of one kind.
              // `undefined` (no Story open, or a read that has not landed) is what keeps the rail on the kind rows it
              // already renders rather than an empty list.
              activeStoryId ? phraseInstances[activeStoryId] : undefined,
              activeStoryId ? phraseInstanceErrors[activeStoryId] : undefined,
              activeStoryId ? activePhraseIds[activeStoryId] : undefined
          ) as unknown as StoryViewData)
        : undefined;
    const now = new Date().toISOString();
    /**
     * WORKSPACE (2026-11-29) — THE FRAME THE OPEN WORKSPACE HAS, and the unread frame when it has none.
     *
     * `workspaceKnowledge` is a record keyed by the workspace id now, so the shell resolves the one key the content
     * region is standing on rather than handing a pane the whole record. An absent key is NOT an empty workspace: it
     * is a read that has not landed (or a frame `deleteStory` dropped with the workspace), and `UNREAD_WORKSPACE_
     * KNOWLEDGE` is the value the panes render as "the desk does not know yet" — the same `entries: null` rule the
     * store's own frames follow, so the Characters pane never prints "no characters" over a request in flight.
     */
    const activeWorkspaceKnowledge =
        (activeStoryId === null ? undefined : workspaceKnowledge[activeStoryId]) ?? UNREAD_WORKSPACE_KNOWLEDGE;
    const selectedAgentRow = selectedAgent ? agents.find((row) => row.kind === selectedAgent) : undefined;
    const selectedAgentTitle = selectedAgentRow?.title ?? selectedAgent;

    /** The tile's one verb: the centre becomes that employee's retained threads. */
    const openAgent = (kind: string): void => {
        void store.selectAgent(selectedAgent === kind ? null : kind);
    };

    /**
     * WORKSPACE SETTINGS (2026-11-30) — the gear on a workspace row: the row's own Settings pane.
     *
     * On the open workspace this is one selection. On any other row it opens the row first and lets the landing effect
     * above put the centre on Settings once the open has made that workspace active. An employee's thread surface is
     * dismissed for the same reason a rail press dismisses it: Settings is a destination of the open workspace, not a
     * second layer over a thread view.
     */
    const openSettings = (storyId: string): void => {
        void store.selectAgent(null);

        if (storyId === activeStoryId) {
            setSelection({ panel: 'settings' });
            return;
        }

        setSettingsStoryId(storyId);
        void store.openStory(storyId);
    };

    /**
     * The left rail is navigation too: opening a phrase or folder changes the centre, so an
     * employee's thread surface must stop being the selected thing at the same moment.
     */
    const selectPanel = (next: StorySelection): void => {
        void store.selectAgent(null);
        setSelection(next);

        // S2 (2026-11-29) - a rail row that ADDRESSES an instance moves the frame's focus with it, so the pane, its
        // reads and every write body it sends name the SAME row the Author clicked. Two halves to the rule:
        //   - a phrase row carrying `phrase` sets it, and a kind-level phrase row (an unstarted kind) CLEARS it,
        //     because "no focus" is the server's default row for that kind;
        //   - a folder or knowledge press says NOTHING about which Summary is live, so it leaves the focus alone.
        //     Clearing there would drop a book back to its default instance under an Author who never left the phrase.
        if (activeStoryId === null) return;

        const focused = (store.getSnapshot().activePhraseIds[activeStoryId] ?? '').trim();
        const nextFocus = (next.phrase ?? '').trim();

        if (nextFocus === focused) return;
        if (nextFocus.length === 0 && phraseSpecFor(next.panel, phraseCatalog) === undefined) return;

        void store.setActivePhrase(activeStoryId, nextFocus.length > 0 ? nextFocus : null);
    };

    /**
     * R4 (symptom 3) — the desk follows the book into the phrase the Author just opened.
     *
     * The rail used to be mute about this: it lists Summary ① and Plotlines ②, always opened on Phrase ①, and
     * nothing moved the selection when the Accept or the Start succeeded. So the Author pressed "Accept final
     * Summary → Phrase 2" or "Start Phrase 2 from the compiled Summary" and went on reading the phrase they had
     * LEFT, while the crew's rows underneath said the opposite — which is how symptom 3 is observed.
     *
     * TWO THINGS MAKE THIS SAFE, and both are deliberate:
     *   - the frame is re-read from the STORE (`shell-binding.storyFrame`), not from this render's `storyData`.
     *     The verb's continuation runs after `state.ts:mutate`'s refetch chain, and a phrase-started flag read
     *     off the closure would still be the pre-click one;
     *   - `story-nav.phraseLandingSelection` answers `{panel:'plotlines'}` only on PROOF, and since T4 the proof
     *     has two sources: the projection (`phrase_started.plotlines`, a read of the phrase ROW) or the verb's
     *     own receipt, passed in as `receipt`. A refused start (the route's 409) answers `null` from the store and
     *     never reaches this function at all; a successful verb whose frame cannot prove the phrase and whose
     *     receipt does not either — the Accept on a book whose handoff genuinely did not happen — answers
     *     `undefined`, and the Author keeps the pane they were standing in. Nothing here moves the desk on a
     *     guess, and nothing rewrites a deep ref — the landing is the phrase's own overview.
     *
     * THE RECEIPT ARGUMENT IS THE ACCEPT'S HALF OF THE FIX (T4, 2026-11-28). Only `lockPhase` supplies one: the
     * Start verb's receipt has no `phrase_started` field (a successful Start is the proof by itself, and the
     * projection carries it), and the create's landing hint has no receipt either — a create that started a
     * phrase re-reads the projection before it commits the hint (`state.ts:createStory`), which is why that
     * effect still passes nothing.
     */
    const enterPhrase = (phrase: StoryPhraseKey, receipt?: PhaseLockReceipt): void => {
        if (!activeStoryId) return;

        const landed = phraseLandingSelection(storyFrame(store, activeStoryId), phrase, receipt);

        if (landed !== undefined) setSelection(landed);
    };

    /**
     * T4 — THE ACCEPT'S RECEIPT, on the frame and in the landing rule at once.
     *
     * `phaseLockReceipts[activeStoryId]` is the store's per-Story copy of the last lock's `lock_receipt`
     * (`state.ts:lockPhase` files it). The render threads it into `storyData` so the Accept control can print
     * what the click did — including the case the desk used to answer with silence: a successful accept that
     * started no phrase. And because the landing decision runs after the commit, the SAME object reaches it
     * twice, from two places that agree by construction rather than by timing: through `storyFrame` (which reads
     * the snapshot the verb just wrote) and through `enterPhrase`'s argument (the verb's own response). The rule
     * that reads either is `story-nav.phraseLandingSelection`, and it accepts either as proof.
     */

    return (
        <div className="station" data-theme="ink" data-testid="station">
            <TopBar />

            <div className="station__regions">
                {/* Region 1 — WORKSPACES (the wire still calls them Stories): phase-first, then status, awaiting on
                    top (U-1). Below the list sits the open workspace's own phrase rail — R6: the Summary phrase, its
                    five groups, and the destinations the content area can open, and nothing else. The `data-region`
                    and the panel's test ids keep the old names; the AUTHOR-facing word is the upgrade's. */}
                <aside className="region region--stories" data-region="stories" aria-label="Workspaces">
                    <div className="region__body region__body--stack">
                        <StoriesPanel
                            // WORKSPACE SETTINGS (2026-11-30) — Settings left the rail's text rows and became the
                            // gear on the workspace list's rows. The shell owns the selection, so it owns the verb.
                            onOpenSettings={openSettings}
                            settingsOpen={selection.panel === 'settings'}
                        />
                        {activeStoryId ? (
                            <StoryOutline
                                view={storyData}
                                selection={selection}
                                onSelect={selectPanel}
                                // T4 (AC2) — the catalog feeds the rail's rows, and since the Workspace upgrade it is
                                // read-only there: the phrase KINDS are the three the platform ships, so the add/remove
                                // verbs are no longer bound to the rail (the store still owns them — the catalog is
                                // where a pane's title and the crew line's attribution come from).
                                phrases={phraseCatalog}
                                // T11 — THE OPEN WORKSPACE'S KNOWLEDGE FRAME, resolved once in
                                // `activeWorkspaceKnowledge` above. The rail lists each shelf's entity
                                // children only when this frame has landed; an unread frame draws the
                                // four shelf rows and no children, which is the U6 rule the panes share.
                                knowledge={activeWorkspaceKnowledge}
                                // S2 (2026-11-29) - "+ phrase" on the rail STARTS AN INSTANCE. The kinds are fixed
                                // now, and starting a row of one is the only phrase act the rail offers — which is
                                // also where the Seed choice lives (`StoryOutline.InstanceStartForm`).
                                // `state.ts:submitPhraseSeed` delegates to `startPhrase` and re-reads the instance list through
                                // `mutate`'s fan-out, so the new row is on the rail in the frame the press landed in.
                                // B4 — THE RAIL FORM IS A SEED PRESS, so it goes through the COMPOSED verb. For
                                // everything but the first Summary Seed that verb is `startPhrase` untouched; for
                                // the first Summary of a name-only workspace it writes `story.idea` first, which is
                                // the ordering the Engine's Summary Phase 1 needs (`isFirstSummarySeedPress`). A rail
                                // form that called `startPhrase` directly would mint that Summary over an empty
                                // premise — the same defect the Seed pane's composed press was built to stop.
                                onStartPhrase={(key, input) =>
                                    void store.submitPhraseSeed(activeStoryId ?? '', key, input)
                                }
                                // WORKSPACE LABEL (2026-11-30) — THE ROW'S OWN NAME. The rail shows the `label` press
                                // only on a STARTED instance row, and this is the verb behind it:
                                // `state.ts:renamePhrase` PATCHes that one row (`/stories/:id/phrases/:rowId/label`),
                                // files the row the route answered into the instance cache, and re-reads the list — so
                                // the rail prints the new name (or the phrase id, when the Author saved a blank) in the
                                // frame they pressed Save in. It is addressed by ROW ID, never by kind: two Summaries
                                // in one workspace carry two names.
                                onRenamePhrase={(phraseId, label) =>
                                    void store.renamePhrase(activeStoryId ?? '', phraseId, label)
                                }
                                // T4 (2026-11-30) — PER-PIECE LIFECYCLE, bound on the rail because that is where the
                                // decision is made. A phrase press names the row's id; a shelf press names the
                                // category. The store's `mutate` fan-out re-reads the Story row (which carries the
                                // shelf holds), the phrase instances and the Story's knowledge read, so the row's
                                // Stop/Resume flips without a hand-patch. The workspace row's `stopped_knowledge` is
                                // the shelf state (the field lives there); `StoryOutline` falls back to the Story
                                // frame's optional copy when the list row has not carried it yet.
                                stoppedKnowledge={story?.stopped_knowledge}
                                onStopPhrase={(phraseId) =>
                                    void store.stopPhrase(activeStoryId ?? '', phraseId)
                                }
                                onResumePhrase={(phraseId) =>
                                    void store.resumePhrase(activeStoryId ?? '', phraseId)
                                }
                                // B4 (2026-12-02) — SIGN OFF AND DELETE ARE NOT RAIL VERBS. The rail mounts no
                                // press for them; the phrase detail pane's `PhraseInstanceBar` owns both decisions,
                                // and `shellActions` binds them to the same store verbs when the Author is reading
                                // the instance. Keeping the rail's props here would be a second, unreachable path.
                                // B4 — THE START FORM'S CLEAN-VERSION READ. The form asks for one source row's
                                // versions when the Author picks it; the answer is the select's options, and the
                                // chosen hash rides the Start body.
                                onLoadPhraseVersions={(phraseId) =>
                                    store.loadPhraseVersions(activeStoryId ?? '', phraseId)
                                }
                                onStopKnowledge={(kind) =>
                                    void store.stopKnowledge(activeStoryId ?? '', kind)
                                }
                                onResumeKnowledge={(kind) =>
                                    void store.resumeKnowledge(activeStoryId ?? '', kind)
                                }
                            />
                        ) : null}
                    </div>
                </aside>

                {/* Region 2 — THE STORY, the Author's queue (U-10), or the employee whose tile was
                    clicked (U-8). The thread surface REPLACES the centre: a thread belongs to a
                    Story's phrase, not to the rail that names the employee. */}
                <main
                    className="region region--story"
                    data-region="story"
                    aria-label={selectedAgent ? `${selectedAgentTitle} threads` : 'The workspace'}
                >
                    {selectedAgent ? (
                        <>
                            <div className="region__head">
                                {/* R7 — the centre is the selected employee's thread surface: the region's
                                    own accessible name already says "Writer threads" (above) and the tile
                                    is lit in the rail, so the heading printing "Writer — threads" again
                                    only repeats it. One word for the content, one sentence for the region. */}
                                <h2 className="region__title">Threads</h2>
                                <button
                                    type="button"
                                    className="button button--ghost"
                                    onClick={() => void store.selectAgent(null)}
                                >
                                    Dismiss
                                </button>
                            </div>
                            <div className="region__body">
                                {/* U-8: every thread the employee ran, across every Story and every
                                    phrase session, oldest first. A closed bar's detail is its request
                                    and its answer; a running bar adds the live steps below the
                                    collapsed request, so the Author sees what is happening now.
                                    The `key` is the employee kind: it remounts the surface when the
                                    Author clicks a different tile, so one employee's expanded bars
                                    and explicit Archived choice never leak into the next one (R7). */}
                                <AgentThreadsView
                                    key={selectedAgent}
                                    kind={selectedAgent}
                                    threads={agentThreads[selectedAgent] ?? []}
                                    now={now}
                                    onKillRun={(runId) => void store.killRun(runId)}
                                    hasMore={agentThreadsHasMore[selectedAgent] ?? false}
                                    onLoadMore={() => void store.loadMoreAgentThreads(selectedAgent)}
                                />
                            </div>
                        </>
                    ) : activeStoryId ? (
                        <>
                            <div className="region__head">
                                <h2 className="region__title">{story?.title ?? 'the story'}</h2>
                                <button
                                    type="button"
                                    className="button button--ghost"
                                    onClick={() => store.closeStory()}
                                >
                                    Dismiss
                                </button>
                            </div>
                            <div className="region__body">
                                {view ? (
                                    /* W10: the rail chooses the pane; the content area renders
                                       exactly that phrase or folder. */
                                    <StoryView
                                        view={storyData as StoryViewData}
                                        selection={selection}
                                        actions={shellActions(store, activeStoryId, {
                                            // R4 — the shell owns the selection, so it supplies the landing the
                                            // verb-only binding layer cannot: see `enterPhrase`.
                                            onPhraseOpened: enterPhrase
                                        })}
                                        // R6: the group rows in the Summary panes navigate, so the content column
                                        // gets the same verb the rail has. One handler means a row click clears the
                                        // selected employee exactly the way a rail click does.
                                        onSelect={selectPanel}
                                        // T2 / WORKSPACE (2026-11-29) — the OPEN workspace's knowledge frame, threaded
                                        // beside the Story frame (see `activeWorkspaceKnowledge`): the Characters/
                                        // Locations/Items panes list it, and the rail's knowledge refs resolve against
                                        // it. It is resolved to one key here rather than passed as the record, because
                                        // a pane handed the record has to know which key to read — and that is the
                                        // leak (another workspace's rows on screen) this upgrade closes.
                                        knowledge={activeWorkspaceKnowledge}
                                        // T4 — the same workspace threading one axis over: the phrase panes title
                                        // and list customs off these rows (`PhraseFindings`, the custom pane), and
                                        // the crew line attributes runs on custom phrases through them.
                                        phrases={phraseCatalog}
                                    />
                                ) : (
                                    /* U-11: no spinner while the first read is in flight. */
                                    <p className="panel__empty">reading the story…</p>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="region__body region__body--home">
                                {/* WORKSPACE (2026-11-29) — THE CREATE GATE, AND THE TRIAGE SHELF BESIDE IT. The desk
                                    OPENS on the form: no workspace, no Seed, no phrase, so the first thing on screen
                                    is the one act that makes the others possible (`homeTab` starts at 'create').
                                    The Requests tab stays, and the queue keeps its rows: a workspace the Author
                                    closed can still be waiting on a finding approval, an escalation or a tool-gap
                                    request, and the queue is this desk's only cross-workspace surface, so the
                                    upgrade kept it and moved the default tab. It is NOT where an Idea is answered
                                    any more — that row is gone from the queue and from the server's projection
                                    (`AuthorQueue.tsx`, `server/api/projections.ts:queueItems`), so no hold needs
                                    this shelf for a decision nobody owes. */}
                                <HomeDesk tab={homeTab} onTab={setHomeTab} />
                            </div>
                        </>
                    )}
                    {/* U-9 / U-12 — THE AUTHOR'S ONE INPUT, AND IT IS NEVER ABSENT. It is mounted ONCE, as the
                        last child of the story region, after whichever branch above is on screen: the employee
                        thread, an open Story, or the home desk. Branch-local mounts used to let one branch suppress
                        the bar (R2b removed it on an unstarted Seed leaf), which left the Author with no way to
                        talk to the Editor at all. A single mount after the switch makes the invariant structural:
                        no branch, and no future branch, can hide it.

                        THE PROMPT PATH IS STILL A CREATE PATH: with no Story open, one sentence on the home desk
                        writes the workspace's Seed and opens it (the label says so: "Create New Workspace"). On a
                        Story the line is a directive addressed to the Editor, with the refs `directiveFocus`
                        resolves from the rail's selection — empty refs when the selection addresses no artifact
                        row (a Seed leaf, a kind landing). The wire accepts that body (the directive route requires
                        only non-blank text), so a Seed with no Phrase row yet is STILL a reachable conversation:
                        the Editor may not author the Seed from it, but the channel is live. */}
                    <DirectiveBar selection={selection} homeTab={homeTab} />
                </main>

                {/* Region 3 — the GLOBAL AGENTS. The phrase/thread history is not a rail panel:
                    the tile opens it in the centre. */}
                <aside className="region region--crew" data-region="crew" aria-label="Employees">
                    <div className="region__body">
                        {/* The roster is global: every Story's phase sessions run threads under
                            these employees, and an employee is an agent only while its thread
                            lives. Clicking a tile shows that employee's retained threads in the
                            centre. */}
                        <AgentsPanel
                            agents={agents}
                            models={agentModels}
                            onSetModel={(kind, model) => store.setAgentModel(kind, model)}
                            onSelectAgent={openAgent}
                            selectedAgent={selectedAgent}
                            /* S-5 — the ceiling these employees' threads run under, edited beside the
                               roster's name. It rides the rail rather than a Story pane because it is
                               one number across every Story, and the rail is the shell's only global
                               column. The store re-reads `loop` after the write, so what shows is the
                               ceiling the engine is running. */
                            loop={loop}
                            onSetLoopLimit={(limit) => store.setLoopLimit(limit)}
                        />
                    </div>
                </aside>
            </div>
        </div>
    );
}

export default StorylineApp;
