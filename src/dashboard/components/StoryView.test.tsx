// U-4 … U-17 — the Story view after the phrase redesign.
//
// What is pinned here is the NEW contract: the content area renders exactly ONE phrase or folder,
// the rail's selection is the only way to change it, the Summary's tick marks review readiness,
// and the two phase controls still write the routes their panes have always written.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoryView } from './StoryView';
import { click } from '../testing/shell-fakes';
import { buildRevisionUnits } from './story-contract';
// T4 — the accept's receipt, so the frame below can carry one with the wire's own field names.
import type { PhaseLockReceipt } from './story-contract';
// U-25 — the Seed row's ref, imported rather than spelled, so the test pins the SAME token the rail emits.
import { phraseSeedRef } from './story-nav';
import type { StorySelection } from './story-nav';
import type { Finding, PendingKind, Revision, Verdict } from '../../types';
// T2 (2026-11-28) — the WORKSPACE knowledge fixtures. The panes read a frame, not the Story payload, so the
// knowledge tests hand this prop in; `fixtureKnowledgeRequests()` is asserted from the fixture itself (the
// exact ids and states) rather than from whatever the pane happened to print.
import {
    NOW,
    fixtureActions,
    fixtureCompletion,
    fixtureFindings,
    fixtureKnowledgeFrame,
    fixtureKnowledgeRequests,
    fixturePhraseInstances,
    fixtureReviewRuns,
    fixtureStory,
    fixtureView
} from '../testing/story-fixtures';
// T4 (AC2) — the workspace's custom phrase row, the same fixture the rail suites use, so a custom phrase means one
// thing in every suite (`key: 'world-bible'`, `custom: true`).
import { PHRASE_CUSTOM_ROW } from '../testing/product-values';

// T2/T11 — the four subdirectory titles, spelled here so a R9 loop can name the region it expects without
// importing the rail's table (which is pinned by name in `story-nav.groups.test.ts`).
const KNOWLEDGE_TITLES = { characters: 'Characters', locations: 'Locations', items: 'Items', skills: 'Skills' } as const;

function renderView(props: Partial<Parameters<typeof StoryView>[0]> = {}) {
    const harness = fixtureActions();
    const view = render(<StoryView view={fixtureView()} actions={harness.actions} now={NOW} {...props} />);
    return { ...harness, ...view };
}

/** A Story still in the Summary, with the fixture's failing Goal — the lock's gate has a reason. */
function summaryPhaseView() {
    const view = fixtureView();
    return {
        ...view,
        story: {
            ...view.story,
            phase: 'summary' as const,
            summary_locked: false,
            status: 'ready' as const,
            pending_kind: 'none' as const,
            status_reason: undefined
        }
    };
}

describe('StoryView — the Requirements pane answers for the phrase it is mounted under (W-DESK C1)', () => {
    /** The criteria rows of the Requirements pane, as the Author reads them: id plus the state glyph, if any. */
    function criterionRows(container: HTMLElement): Array<{ id: string; state: string | null }> {
        const pane = container.querySelector('[data-testid="requirements-pane"]') as HTMLElement;

        return Array.from(pane.querySelectorAll<HTMLElement>('.sv-goal-level .sv-criterion')).map((row) => ({
            id: row.querySelector('.sv-criterion-id')?.textContent ?? '',
            state: row.querySelector('.sv-criterion-state')?.textContent ?? null
        }));
    }

    it('under the Summary of a phase ③ workspace prints no pass mark and no borrowed progress', () => {
        // `fixtureStory()` sits on phase ③ and the rail opens on the Summary — the exact frame C1 was filed
        // against. The wire’s `view.goal` answers for `story.phase` only, so nothing in it is the Summary’s verdict.
        const { container } = renderView();

        expect(criterionRows(container)).toEqual([
            { id: 'C-14', state: null },
            { id: 'C-15', state: null }
        ]);
        // The pane says so in words instead of quoting phase ③’s number line.
        expect(container.querySelector('[data-testid="requirements-unjudged"]')?.textContent).toBe(
            'Not evaluated for this phrase — the server judges the criteria below while the workspace is on the summary phase.'
        );
        expect(container.querySelector('[data-testid="requirements-progress"]')).toBeNull();
        // And phase ③’s strings are nowhere in the Summary’s pane — not the aggregate, not the chapter lines.
        const pane = container.querySelector('[data-testid="requirements-pane"]') as HTMLElement;

        expect(pane.textContent).not.toContain('4/7 · failing: C-8, C-11');
        expect(pane.textContent).not.toContain('criteria passed');
    });

    it('under the phrase the workspace is standing on, prints the server’s pass marks and its own number line', () => {
        const view = fixtureView();
        const harness = fixtureActions();
        const { container, rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        expect(container.querySelector('[data-testid="requirements-unjudged"]')).toBeTruthy();

        // Narrative is phase ③'s phrase, and phase ③ is the one the wire has judged — so the same payload is
        // now this pane's own answer, quoted verbatim (G-2).
        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'narrative' }} />);

        expect(criterionRows(container)).toEqual([
            { id: 'C-7', state: '✓' },
            { id: 'C-8', state: '✗' },
            { id: 'C-9', state: '✓' },
            { id: 'C-10', state: '✓' },
            { id: 'C-11', state: '✗' },
            { id: 'C-13', state: '✓' }
        ]);
        expect(container.querySelector('[data-testid="requirements-progress"]')?.textContent).toBe(
            '4/7 · failing: C-8, C-11'
        );
        expect(container.querySelector('[data-testid="requirements-unjudged"]')).toBeNull();
    });
});

describe('StoryView — one selected phrase in the content area', () => {
    it('opens on the Summary, with that phrase’s Requirements under it, and nothing else', () => {
        const { container } = renderView();

        expect(container.querySelector('.sv-summary')).toBeTruthy();
        // The revision section renders; how many cards it may print is R1's, pinned below.
        expect(container.querySelector('.sv-summary-revisions')).toBeTruthy();
        expect(container.querySelector('.sv-ideas')).toBeNull();
        expect(container.querySelector('.sv-chapters')).toBeNull();
        // WORKSPACE (2026-11-29) — THE REQUIREMENTS PANE IS HERE NOW. The Goal left the rail as a folder and moved
        // inside the phrase pane it belongs to (`StoryView.tsx:684` — mounted off `activePhraseSpec`, the same gate
        // the findings list uses), so the Summary's own bar — C-14/C-15 — prints under the Summary. What stays
        // absent is the rest of the old stack: the digest, the ideas tray and the Seed leaf.
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeTruthy();
        expect(container.querySelector('.sv-digest')).toBeNull();
        expect(screen.queryByRole('region', { name: 'Seed' })).toBeNull();
        expect(screen.queryByRole('region', { name: 'Settings' })).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Story phases' })).toBeNull();
        // U-1c: the status line is the one piece of context outside the pane.
        // IDEAS (2026-11-29) — the fixture Story rides `pending_kind:'idea_selection'`, and that badge used to read
        // "needs your pick", then "crew picking an Idea": first a demand for a decision the workspace has no screen
        // for, then a sentence naming a panel that has left it. The full rule is pinned next.
        expect((container.querySelector('.sv-story-status-badge') as HTMLElement).textContent).toBe('crew working');
        expect(
            screen.getByText('The Critic proposed three directions; the Author has not chosen one (D-28).')
        ).toBeTruthy();
        // The server's own sentence is still printed verbatim beside the badge (`sv-story-reason`) — the desk
        // rewords nothing it did not write — even though the desk's OWN badge no longer addresses the Author
        // about the pick (C6).
        expect(container.querySelector('.sv-story-reason')?.textContent).toBe(
            'The Critic proposed three directions; the Author has not chosen one (D-28).'
        );
        // The fixture Story has a signed Summary, so the review tick is present.
        expect(container.querySelector('.sv-summary-ready')).toBeTruthy();
    });

    // T10 (2026-11-30) — THE ROUND'S HEADING IS THE PHRASE RULE, end to end. `SummaryPane` is not a frame owner, so
    // its heading arrives as a prop from `StoryView.tsx:450` — the one place that holds the instance rows — and the
    // prop's own default is the phrase ID, so neither the caller nor the pane can print a kind word the rail has
    // stopped printing. Both halves are pinned here because the prop is the seam: the focused row's label reaches the
    // heading, and with no focused row the heading is `summary`, the word the rail row above it prints.
    it('titles the Summary round after the focused instance, and after the phrase ID with no focus (T10)', () => {
        const focused = renderView({
            view: fixtureView({ phraseInstances: fixturePhraseInstances(), activePhraseId: 'ph_summary_2' }),
            selection: { panel: 'summary' }
        });

        expect(focused.container.querySelector('.sv-summary .sv-pane-title')?.textContent).toBe('Summary 2');

        // No focus: the heading is the PHRASE ID, not the catalog's `Summary`.
        const unfocused = renderView({
            view: fixtureView({ phraseInstances: fixturePhraseInstances(), activePhraseId: null }),
            selection: { panel: 'summary' }
        });

        expect(unfocused.container.querySelector('.sv-summary .sv-pane-title')?.textContent).toBe('summary');
    });

    // W-DESK C6 (2026-11-29) — THE STATUS LINE SPEAKS ABOUT THE CREW, NOT AT THE AUTHOR, for the one hold that is
    // not the Author's. `pending_kind:'idea_selection'` used to print "needs your pick" here, on the workspace row
    // (`StoriesPanel`), and in the header's to-do list ("pick an Idea from the tray"). None of it had anywhere to
    // go. IDEAS (2026-11-29, second leg) — and the badge stopped naming Ideas out loud too: "crew picking an Idea"
    // was honest about the crew and still advertised a panel the desk no longer draws, once the queue stopped
    // receiving idea rows with the server's own change (`server/api/projections.ts:queueItems`, "NO IDEA ITEMS
    // ANYWHERE IN THE QUEUE"). The word is now the header's own: Working / crew working. Every OTHER wait is the
    // Author's own work, and keeps its verb: this correction is about the Idea, not about telling the Author they
    // are never needed.
    it('names an Idea hold as the crew’s work, and keeps the demand on the waits that are the Author’s', () => {
        /** The status badge for the fixture book held on one `pending_kind`. */
        const badgeFor = (pendingKind: PendingKind): string | null => {
            const view = fixtureView();
            const { container } = renderView({
                view: { ...view, story: { ...view.story, status: 'pending', pending_kind: pendingKind } }
            });

            return container.querySelector('.sv-story-status-badge')?.textContent ?? null;
        };

        /** The stylesheet tone beside the badge — the colour has to agree with the word it carries. */
        const toneFor = (pendingKind: PendingKind): string => {
            const view = fixtureView();
            const { container } = renderView({
                view: { ...view, story: { ...view.story, status: 'pending', pending_kind: pendingKind } }
            });

            return (container.querySelector('.sv-story-status') as HTMLElement).className;
        };

        expect(badgeFor('idea_selection')).toBe('crew working');
        expect(badgeFor('phase_signoff')).toBe('needs your signature');
        expect(badgeFor('finding_approval')).toBe('needs your approval');
        expect(badgeFor('drained')).toBe('leftovers need you');
        expect(badgeFor('stalled')).toBe('stuck');
        // THE RETIRED DEMAND, pinned as an absence: no surface of the workspace tells the Author to pick.
        expect(badgeFor('idea_selection')).not.toContain('your pick');
        // AND THE PANEL WORD: the badge carries neither the noun nor the retired crew sentence.
        expect(badgeFor('idea_selection')).not.toMatch(/idea|tray/i);
        // THE COLOUR AGREES: a sign-off keeps L-34's calm "the Author owes this" tone, and the hold that asks
        // nothing takes the neutral activity tone its own words describe.
        expect(toneFor('phase_signoff')).toContain('sv-status-awaiting');
        expect(toneFor('idea_selection')).toContain('sv-status-ready');
    });

    it('loads the clicked phrase or folder and nothing else', () => {
        const view = fixtureView();
        const harness = fixtureActions();
        // T2 (2026-11-28) — the Characters row is a WORKSPACE pane now, so its rows come from the `knowledge`
        // prop, not from the Story payload: this is the one place the two sources meet in a single render call,
        // and it is why the frame is a prop and not another key on `view`.
        const knowledge = fixtureKnowledgeFrame();
        const { container, rerender } = render(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'characters' }}
                knowledge={knowledge}
            />
        );

        expect(screen.getByRole('region', { name: 'Characters' })).toBeTruthy();
        expect(screen.getByText('Hale')).toBeTruthy();
        expect(container.querySelector('.sv-summary')).toBeNull();

        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'plotlines' }} />);
        expect(screen.getByRole('region', { name: 'Plotlines' })).toBeTruthy();
        expect(container.querySelectorAll('.plot-card').length).toBe(2);
        expect(container.querySelector('.sv-chapters')).toBeNull();

        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters' }} />);
        expect(screen.getByRole('region', { name: 'Plotlines and chapters' })).toBeTruthy();
        expect(container.querySelectorAll('.sv-chapter-row').length).toBe(4);

        // WORKSPACE (2026-11-29) — `settings` is the one destination outside the phrases (`story-nav.STORY_FOLDERS`),
        // so it is the frame this case clicks: the claim the case exists for — ONE pane per click — is still the
        // claim, tested against the panel that survived.
        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'settings' }} />);
        expect(screen.getByRole('region', { name: 'Settings' })).toBeTruthy();
        // A Requirement belongs to a phrase, never to the workspace, so the workspace's own frame carries none of
        // the phrase furniture: no criteria list, no Summary surface, and none of the claims a phrase pane owns.
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeNull();
        expect(container.querySelector('.sv-summary')).toBeNull();

        // THE RETIRED KEYS RENDER NOTHING. A bookmark or a stale `?panel=` can still name a folder the upgrade
        // removed (goal, digest, ideas, continuity), and the honest answer is an empty content area carrying the
        // status line — a pane would claim a surface the desk no longer has.
        for (const retired of ['goal', 'digest', 'ideas', 'continuity']) {
            rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: retired }} />);

            expect(container.querySelectorAll('.sv-pane')).toHaveLength(0);
            expect(container.querySelector('.sv-story-status')).toBeTruthy();
        }
    });

    // T4 (AC1) — THE PANE IS NOW THE PHRASE'S, AND ITS HEADING SAYS SO. A selection carried over from an older
    // desk (a rail state, a deep link) can still name the retired folder, and the honest frame is the bare status
    // header with no pane: the desk has no surface for `findings`, and inventing one would put the story-level
    // list back through the back door.
    it('renders no findings pane for the retired story-level `findings` selection', () => {
        const view = fixtureView();
        const harness = fixtureActions();
        const { container, rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'findings' }} />
        );

        expect(container.querySelector('[data-testid="phrase-findings"]')).toBeNull();
        expect(container.querySelector('.sv-summary')).toBeNull();
        expect(container.querySelector('.sv-story-status')).toBeTruthy();

        // And the claims are still reachable — on the phrase that owns them (`fixtureFindings()` is two
        // `chapters`-keyed rows: one open, one closed). The titles are read OFF THE PANE, because the chapter rows
        // beside it print the same claim text for the chapter they name. Open is the default; `Show all` reveals
        // the fixed row in the same list.
        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters' }} />);

        const pane = screen.getByRole('region', { name: 'Findings — Chapters' });

        expect(Array.from(pane.querySelectorAll('.find-title')).map((row) => row.textContent)).toEqual([
            'Act two changes nothing'
        ]);

        fireEvent.click(screen.getByTestId('findings-show-all'));

        expect(Array.from(pane.querySelectorAll('.find-title')).map((row) => row.textContent)).toEqual([
            'Act two changes nothing',
            'No scene break at the door'
        ]);
    });

    // T3 — the desk's whole list of a phrase's claims, open and closed, is the surface where the two claim types
    // most need telling apart. `fixtureFindings()` is deliberately one of each — an Issue (a chapter contradicting
    // the book's own shape) and a Proposal (a structural change the Seed never promised) — and the Proposal is the
    // CLOSED row, so it becomes visible when `Show all` is checked, because the kind has to survive into the
    // archive for the Author to see what the loop actually did with the claim.
    //
    // T4 (AC1) moves the list out of the story-level folder and into the phrase that owns it — the fixture rows
    // are `chapters`-keyed, so the Chapters pane prints them under a heading that names the phrase — and the chip
    // also has to stay OUTSIDE `.find-tags`: the cost and the state are one unit ("major approved"), and a third
    // word inside that span would read as a new state the engine never recorded.
    it('labels a phrase’s finding rows with what each one claims, open and closed (T3, T4)', () => {
        const view = fixtureView();
        const harness = fixtureActions();

        render(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters' }} />);

        const pane = screen.getByRole('region', { name: 'Findings — Chapters' });
        const openRow = pane.querySelector('li.find-row') as HTMLElement;

        expect(openRow.querySelector('.sv-finding-kind')?.textContent).toBe('Issue');
        expect(openRow.querySelector('.find-head')?.firstElementChild?.textContent).toBe('Issue');
        expect(openRow.querySelector('.find-tags')?.textContent).toBe('majorapproved');

        // The closed Proposal is behind the same one toggle, and it keeps its kind chip there.
        fireEvent.click(screen.getByTestId('findings-show-all'));

        const rows = pane.querySelectorAll('li.find-row');
        const closedRow = rows[1] as HTMLElement;

        expect(rows).toHaveLength(2);
        expect(closedRow.querySelector('.sv-finding-kind')?.textContent).toBe('Proposal');
        expect(closedRow.querySelector('.sv-finding-kind')?.className).toBe(
            'sv-finding-kind sv-finding-kind--proposal'
        );
        expect(closedRow.querySelector('.find-head')?.firstElementChild?.textContent).toBe('Proposal');
        expect(closedRow.querySelector('.find-tags')?.textContent).toBe('minorfixed');
    });

    it('narrows a phrase to the one entry the rail clicked', () => {
        const view = fixtureView();
        const harness = fixtureActions();
        const { container, rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'plotlines', ref: 'p2' }} />
        );

        expect(container.querySelectorAll('.plot-card').length).toBe(1);
        expect(screen.getByText('Ghost Index')).toBeTruthy();

        rerender(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters', ref: 'c2' }} />
        );
        expect(container.querySelectorAll('.sv-chapter-row').length).toBe(1);
        expect(screen.getByText('Plotline 2 — Ghost Index')).toBeTruthy();
    });
});

// ---------------------------------------------------------------------------
// T4 (2026-11-29) — THE FINDINGS LIST MOVES INTO THE PHRASE, AND A PHRASE CAN BE THE AUTHOR'S OWN
//
// Two claims, and both are about WHERE a row renders rather than what it says, so a fixture-level filter test
// cannot answer them:
//
//   1. AC1 — a claim belongs to one phrase (`Finding.phrase_key`), and the pane under that phrase's rail row is
//      where it is answered. The heading has to name the PHRASE, because "Findings" over a Summary pane and
//      "Findings" over a Narrative pane are two different queues and the Author needs to know which one a button
//      in it will settle. The two frames the filter has to survive are a claim keyed to the classic lane's phase
//      word and a claim nobody keyed: the first still shows (its panel is the rail's ③ row), and the second shows
//      everywhere, because an unattributed claim that renders nowhere is a claim nobody can answer.
//   2. AC2 — a phrase the workspace ADDED has a pane, titled with the catalog's word for it, and its findings
//      section carries that word too. With `GET /phrases` unread the desk shows nothing invented: no custom
//      pane, no list, no preset's clothes borrowed for a key it has never seen.
//
// The verdict buttons are pinned by their ARGUMENT TUPLE, not by a boolean: the whole point of moving the list is
// that the Author standing on a phrase settles THAT phrase's claims, and the story id in the call is the proof.
// ---------------------------------------------------------------------------
describe('StoryView — the findings of one phrase, inside that phrase (T4)', () => {
    /** A §4.x claim, spelled from the fixture row so the unasserted fields stay the wire's own. */
    const claim = (id: string, phraseKey: string, title: string, over: Partial<Finding> = {}): Finding => ({
        ...fixtureFindings()[0],
        id,
        title,
        state: 'confirmed',
        cost: 'minor',
        related_refs: [],
        phrase_key: phraseKey,
        ...over
    });

    /** The Chapters pane's findings region, addressed the way the Author addresses it: by its heading. */
    const findingsRegion = (phraseTitle: string) => screen.getByRole('region', { name: `Findings — ${phraseTitle}` });
    /** The row titles a findings region prints, open list then closed list. */
    const rowTitles = (phraseTitle: string) =>
        Array.from(findingsRegion(phraseTitle).querySelectorAll('.find-title')).map((row) => row.textContent);

    it("prints each phrase its own claims, under that phrase's name, and none of the other phrase's", () => {
        const view = {
            ...fixtureView(),
            findings: [
                claim('sum-1', 'summary', 'The Overview promises a guardrail it drops', { target_ref: 'sum1' }),
                claim('cha-1', 'chapters', 'Act two changes nothing', { target_ref: 'c4' }),
                // A row nobody keyed. It is not this phrase's and not that phrase's, so it is printed on both:
                // the desk would rather show a claim twice than hide a claim the Author can no longer answer.
                claim('free-1', '', "Nobody's claim about the weather")
            ]
        };
        const harness = fixtureActions();
        const { rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters' }} />
        );

        expect(rowTitles('Chapters')).toEqual(['Act two changes nothing', "Nobody's claim about the weather"]);

        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // The Summary pane's list is the Summary's queue — and it is a DIFFERENT region, so a verdict pressed
        // here cannot be read as a verdict on a chapter claim.
        expect(rowTitles('Summary')).toEqual([
            'The Overview promises a guardrail it drops',
            "Nobody's claim about the weather"
        ]);
    });

    it('sends the verdict with the story and the finding, from the phrase the Author is standing on', async () => {
        const view = {
            ...fixtureView(),
            findings: [
                claim('sum-1', 'summary', 'The Overview promises a guardrail it drops', { target_ref: 'sum1' }),
                claim('cha-1', 'chapters', 'Act two changes nothing', { target_ref: 'c4' })
            ]
        };
        const harness = fixtureActions();
        const { rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'chapters' }} />
        );

        await click(screen.getByTestId('finding-cha-1-approve'));

        expect(harness.calls.approveFinding).toEqual([['s1', 'cha-1', 'approved by the Author']]);

        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        await click(screen.getByTestId('finding-sum-1-discard'));

        expect(harness.calls.discardFinding).toEqual([['s1', 'sum-1', 'discarded by the Author']]);

        // A shell that wires no verdict verb keeps the row as plain text: no button, and therefore no click that
        // would call an `undefined` verb. Read off THIS tree, because the tree above is still in the document.
        const unwired = render(<StoryView view={view} actions={{}} now={NOW} selection={{ panel: 'chapters' }} />);

        expect(unwired.container.querySelector('[data-testid="finding-cha-1-approve"]')).toBeNull();
        expect(unwired.container.querySelector('[data-testid="finding-cha-1-discard"]')).toBeNull();
        // The list itself is still there — an unwired verb costs buttons, never the claims.
        expect(Array.from(unwired.container.querySelectorAll('.find-title')).map((row) => row.textContent)).toEqual([
            'Act two changes nothing'
        ]);
        // And the unwired pane never called either verb.
        expect(harness.calls.approveFinding).toHaveLength(1);
    });

    it('renders no pane at all for a custom phrase kind the workspace still carries', () => {
        const view = { ...fixtureView(), findings: [claim('free-1', '', "Nobody's claim about the weather")] };
        const harness = fixtureActions();

        const { container } = render(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'world-bible' }}
                phrases={[PHRASE_CUSTOM_ROW]}
            />
        );

        // WORKSPACE (2026-11-29) — the desk ships THREE kinds. A workspace that still carries a fourth catalog row
        // (a book made before the upgrade) has no surface for it: the rail never lists it, and a selection that names
        // it — an old bookmark, a stale `?panel=` — answers with the workspace frame rather than a pane. A pane
        // here would claim a phrase whose criteria, roles and Seed rule the desk no longer has, and the finding
        // under it would be addressed to a lane nothing can move.
        expect(screen.queryByRole('region', { name: 'Phrase — World Bible' })).toBeNull();
        expect(screen.queryByRole('region', { name: 'World Bible' })).toBeNull();
        expect(screen.queryByRole('region', { name: 'Findings — World Bible' })).toBeNull();
        expect(container.querySelectorAll('.sv-pane')).toHaveLength(0);
        // No preset's surface is borrowed for the unknown key, either.
        expect(container.querySelector('.sv-summary')).toBeNull();
        expect(container.querySelector('.sv-chapter-row')).toBeNull();
        // The status line is the one thing the frame still owns, exactly as it does for any unaddressable key.
        expect(container.querySelector('.sv-story-status')).toBeTruthy();
    });

    it('shows nothing invented for a custom phrase whose catalog read has not landed', () => {
        const harness = fixtureActions();
        const { container } = render(
            <StoryView
                view={fixtureView()}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'world-bible' }}
                phrases={null}
            />
        );

        // `unknown is not empty`, and `unknown is not a preset` either: the rail cannot name the row, so the
        // content area prints the status line and no pane, rather than the Summary's clothes on an unknown key.
        expect(container.querySelector('.sv-phrase-custom')).toBeNull();
        expect(container.querySelector('[data-testid="phrase-findings"]')).toBeNull();
        expect(container.querySelector('.sv-summary')).toBeNull();
        expect(container.querySelector('.sv-story-status')).toBeTruthy();
    });
});

describe('StoryView — the Summary review and its tick (U-4, U-13, D-21, D-24)', () => {
    it('keeps a competing draft the review recommends out of the ordinary list (R1, U-13)', () => {
        const view = fixtureView();
        const unit = buildRevisionUnits(view).find((candidate) => candidate.unitKind === 'summary')!;
        const seed = unit.revisions[0]!;
        const rival: Revision = {
            ...seed,
            id: 'rv-sum-b',
            body: { premise: 'A drowned archive elects its next reader.', ending: 'The index elects her.' },
            created_at: '2026-11-11T11:00:00.000Z',
            updated_at: '2026-11-11T11:00:00.000Z'
        };
        const verdict: Verdict = {
            id: 'v-sum',
            rev: 1,
            created_at: '2026-11-11T11:01:00.000Z',
            updated_at: '2026-11-11T11:01:00.000Z',
            story_id: 's1',
            target_ref: 'rv-sum-b',
            target_kind: 'summary',
            round: 1,
            criteria_passed: [{ criterion: 'C-14', result: true, evidence: 'the Summary speaks the Seed' }],
            hard_pass: true,
            soft_count: 1,
            recommendation: 'advance'
        };
        const reviewed = {
            ...view,
            revisions: [...view.revisions, rival],
            verdicts: [...(view.verdicts ?? []), verdict]
        };
        const harness = fixtureActions();

        render(<StoryView view={reviewed} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // R1: nothing on this Story is `selected`, so the pane prints NO card. The draft whose newest verdict
        // advances (`recommendedRevisionId`) is still a candidate, and a candidate has no card in the ordinary
        // Summary list — its prose may not appear there at all.
        expect(document.querySelectorAll('.sv-summary-draft')).toHaveLength(0);
        expect(document.body.textContent).not.toContain('A drowned archive elects its next reader.');
        expect(document.querySelector('.sv-summary-draft-pick')).toBeNull();
        expect(document.body.textContent).not.toContain('Editor recommends');
        expect(screen.getByText('No current Summary revision.')).toBeTruthy();
        // U-13's Select was the only writer of the override route, so nothing offers it: the pane does not ask
        // the Author to re-take a decision the round owns (D-24 stays a rail/legacy path, not this list's).
        expect(document.querySelector('.sv-summary-draft-select')).toBeNull();
        expect(harness.calls.selectRevision).toBeUndefined();
    });

    it('does not claim a recommendation when no verdict advanced a draft', () => {
        renderView();

        expect(document.querySelector('.sv-summary-draft-pick')).toBeNull();
    });

    it('locks the Summary through the phase gate only while it is the current phase', async () => {
        const view = summaryPhaseView();
        const harness = fixtureActions();
        render(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        const lock = document.querySelector('.sv-lock-button') as HTMLButtonElement;

        // U1 (2026-11-29) — the accept is LIVE over the unmet Goal: the phase's sign-off is the Author's act, and
        // the Goal is the requirement the CREW waits on. The control prints no requirement list of its own.
        expect(lock.disabled).toBe(false);
        expect(document.querySelector('[data-testid="lock-advice"]')).toBeNull();
        expect(lock.textContent).toBe('Accept final Summary');

        // "Not final yet" is a queue entry, not a backtrack: no draft is deleted.
        await click(screen.getByRole('button', { name: 'Request another revision round' }));
        expect(harness.calls.requestSummaryRevision).toEqual([['s1']]);

        // The gate clears: the Goal passes, and nothing else the crew owes is open. IDEAS (2026-11-29):
        // this line used to add "and the phase's tray is decided" — the tray is on the view either way now, and
        // it decides nothing (`story-contract.lockCheck`).
        const cleared = {
            ...view,
            goal: { ...view.goal, failing: [] },
            revisions: view.revisions.map((revision) =>
                revision.unit_kind === 'summary' ? { ...revision, state: 'selected' as const } : revision
            ),
            // T11/F1: a clean phase-① projection is a REVIEWED one. The round settled on `rv-sum-a`, so
            // the wire carries its five closed deep-review claims — without them the gate owes every pass,
            // which is the honest reading of an unread Summary (the next case pins that).
            runs: [...view.runs, ...fixtureReviewRuns('rv-sum-a')],
            ideas: view.ideas.map((idea) => ({ ...idea, state: 'selected' as const }))
        };
        render(<StoryView view={cleared} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);
        const locks = screen.getAllByRole('button', { name: 'Accept final Summary' });
        const enabled = locks[locks.length - 1] as HTMLButtonElement;
        expect(enabled.disabled).toBe(false);

        await click(enabled);
        await click(screen.getByRole('button', { name: 'Confirm' }));
        expect(harness.calls.lockPhase).toEqual([['s1']]);
    });
});

describe('StoryView — the Summary pane prints ONE card, and the override lives on the opened revision (R1, T4)', () => {
    /**
     * Phase ① several rounds deep, which is what the reported screenshot was. A settled round leaves its
     * `selected` row on the record, so two rounds mean TWO `selected` rows (story-contract.ts:522-530); one
     * loser is parked with its reason, and a third draft is still `drafted`. The rail's indexes follow
     * creation order, so these are Revision 1…4 — and the pane may print only Revision 3.
     *
     * The one `advance` verdict is filed on the live draft, so `story-nav.recommendedRevisionId` names
     * `rv-round-3`: in real wiring the recommended row is always a CANDIDATE (`summaryRevisionUnit` offers
     * only those), which is exactly the row R1 keeps out of the overview (T4).
     */
    function multiRoundSummaryView() {
        const base = summaryPhaseView();

        const row = (
            id: string,
            state: Revision['state'],
            at: string,
            premise: string,
            extra: Partial<Revision> = {}
        ): Revision => ({
            id,
            rev: 1,
            created_at: at,
            updated_at: at,
            story_id: 's1',
            unit_kind: 'summary',
            unit_ref: 'sum1',
            body: { fields: { premise } },
            run_ref: 'r-pick',
            template_ref: 't-builtin',
            state,
            verdict_refs: [],
            ...extra
        });

        const recommended: Verdict = {
            id: 'v-round-3',
            rev: 1,
            created_at: '2026-11-11T10:47:00.000Z',
            updated_at: '2026-11-11T10:47:00.000Z',
            story_id: 's1',
            target_ref: 'rv-round-3',
            target_kind: 'summary',
            round: 3,
            // No `finding_ref`: the pass is the review's reading of the draft, not a claim that would
            // renumber this revision's findings and pull this case off its own subject.
            criteria_passed: [{ criterion: 'C-14', result: true, evidence: 'the draft speaks the Seed' }],
            hard_pass: true,
            soft_count: 0,
            recommendation: 'advance'
        };

        return {
            ...base,
            // The fixture's own `competing` Summary draft is dropped: this view is the settled Story, and a
            // second live draft would hold the readiness tick for a reason this case is not about.
            revisions: [
                ...base.revisions.filter((revision) => revision.unit_kind !== 'summary'),
                row('rv-round-1', 'selected', '2026-11-11T10:30:00.000Z', 'Round one: the city remembers by drowning.'),
                row(
                    'rv-round-2-loser',
                    'discarded',
                    '2026-11-11T10:35:00.000Z',
                    'Round two, first cut: the index speaks first.',
                    {
                        discard_reason: 'the kept draft names its price in the first paragraph'
                    }
                ),
                row(
                    'rv-round-2',
                    'selected',
                    '2026-11-11T10:40:00.000Z',
                    'Round two: the archive keeps what the water takes.'
                ),
                row('rv-round-3', 'drafted', '2026-11-11T10:45:00.000Z', 'Round three, still being written.')
            ],
            verdicts: [...(base.verdicts ?? []), recommended]
        };
    }

    it('renders the newest accepted revision, never the older accepted row or the live draft', () => {
        const view = multiRoundSummaryView();
        const harness = fixtureActions();

        render(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // `selectedSummaryRevision` resolves Revision 3 (`rv-round-2`, newest `selected`), so that row is the
        // only card. Asserted as the (state, label) pair, so neither the older accepted row nor a reshuffle
        // can pass, and the pane's own heading agrees with the card count.
        expect(
            Array.from(document.querySelectorAll<HTMLElement>('.sv-summary-draft')).map((card) => [
                card.dataset.state,
                card.querySelector('.sv-summary-draft-label')?.textContent
            ])
        ).toEqual([['selected', 'Revision 3']]);
        expect(screen.getByText('Revisions · 1')).toBeTruthy();
        expect(screen.getByText('Round two: the archive keeps what the water takes.')).toBeTruthy();

        // The three rows the record still holds — Revision 1's accepted text, Revision 2's parked text and
        // Revision 3's live draft — print nothing here, and no card is offered back to the Author.
        for (const hidden of [
            'Round one: the city remembers by drowning.',
            'Round two, first cut: the index speaks first.',
            'Round three, still being written.'
        ]) {
            expect(document.body.textContent).not.toContain(hidden);
        }
        expect(document.body.textContent).not.toContain('Use Revision');
        expect(document.body.textContent).not.toContain('Discard reason');
        // T4: the review recommends the LIVE draft (Revision 4) and R1 keeps that draft off the overview, so
        // the advisory rides with the hidden row instead of being painted on a card it cannot describe.
        expect(document.querySelector('.sv-summary-draft-pick')).toBeNull();
        expect(document.body.textContent).not.toContain('Review recommends');
        const overviewAction = document.querySelector<HTMLButtonElement>('.sv-summary-draft-select')!;

        expect([overviewAction.textContent, overviewAction.disabled]).toEqual(['Selected', true]);
        expect(harness.calls.selectRevision).toBeUndefined();
    });

    it('still opens any older revision the rail clicks, parked ones included', () => {
        const view = multiRoundSummaryView();
        const harness = fixtureActions();
        const { rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        // The pane's cut is a DISPLAY cut. `story-nav.summaryRevisions` is unfiltered, so the rail still lists
        // Revision 1…4 and a click lands on the row it names — here the parked loser, whose fields and
        // recorded discard reason only ever render in the focused view (T4/R1).
        rerender(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-round-2-loser' }}
            />
        );

        const pane = screen.getByRole('region', { name: 'Summary — Revision 2' });

        expect(pane.querySelector('.sv-pane-badge')?.textContent).toBe('discarded · 0 findings');
        expect(screen.getByText('Round two, first cut: the index speaks first.')).toBeTruthy();
        expect(screen.getByText('Discard reason: the kept draft names its price in the first paragraph')).toBeTruthy();
        // T4: the row is opened for its DETAIL, not for a write — parked history prints no control at all,
        // just the state named as plain text, and no advisory claims a row the review never advanced.
        expect(pane.querySelector('.sv-summary-draft-select')).toBeNull();
        expect(pane.querySelector('.sv-summary-draft-parked')?.textContent).toBe('Discarded');
        expect(pane.querySelector('.sv-summary-draft-pick')).toBeNull();
        // The ordinary list is gone while one revision is open, exactly as before.
        expect(document.querySelector('.sv-summary-drafts')).toBeNull();
        expect(document.body.textContent).not.toContain('Round two: the archive keeps what the water takes.');
    });

    it('offers the override and the advisory on the candidate the rail opens (T4, U-13, D-24)', async () => {
        const view = multiRoundSummaryView();
        const harness = fixtureActions();
        const { rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        // The rail opens Revision 4 — the live `drafted` row R1 keeps off the overview. `StoryView` resolves
        // it against `summaryRevisionUnit` (the contract's candidate list: reviewable, not superseded), so
        // this is the surface where the Author's override still exists.
        rerender(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-round-3' }}
            />
        );

        const pane = screen.getByRole('region', { name: 'Summary — Revision 4' });

        expect(pane.querySelector('.sv-pane-badge')?.textContent).toBe('drafted · 0 findings');
        expect(screen.getByText('Round three, still being written.')).toBeTruthy();
        // The advisory marks the row its verdict names, in phase ①'s own wording (T11/F5).
        expect(pane.querySelector('.sv-summary-draft-pick')?.textContent).toBe('Review recommends');

        const action = pane.querySelector<HTMLButtonElement>('.sv-summary-draft-select')!;

        expect([action.textContent, action.disabled]).toEqual(['Use Revision', false]);

        await click(action);

        // The same callback with the same signature as before the redesign: the Summary's id, then the
        // revision's (`POST /stories/s1/revisions/rv-round-3/select`, D-24).
        expect(harness.calls.selectRevision).toEqual([['sum1', 'rv-round-3']]);

        // The mark and the write do not follow the Author to a row nobody advanced: open the row ON RECORD
        // and the pane shows the state, a disabled button, and no advisory.
        rerender(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-round-2' }}
            />
        );

        const accepted = screen.getByRole('region', { name: 'Summary — Revision 3' });
        const acceptedAction = accepted.querySelector<HTMLButtonElement>('.sv-summary-draft-select')!;

        expect(accepted.querySelector('.sv-pane-badge')?.textContent).toBe('selected · 0 findings');
        expect(accepted.querySelector('.sv-summary-draft-pick')).toBeNull();
        expect([acceptedAction.textContent, acceptedAction.disabled]).toEqual(['Selected', true]);
        // Nothing else wrote the route either.
        expect(harness.calls.selectRevision).toEqual([['sum1', 'rv-round-3']]);
    });

    it('keeps the override off a drafted row the loop has already moved past (T4 supersession)', () => {
        // T11/F2's exclusion: a `drafted` row of an OLDER round is not an offer — the projection says the
        // active round is 2 while this draft's `round` is 1, so `isSupersededSummaryDraft` drops it from
        // `summaryRevisionUnit`, the same list `server/loop/phase1-round-parity.test.ts` pins as the
        // Author's override. The rail can still open it; the write stays refused.
        const base = summaryPhaseView();
        const harness = fixtureActions();
        const superseded: Revision = {
            id: 'rv-round-1-live',
            rev: 1,
            created_at: '2026-11-11T10:50:00.000Z',
            updated_at: '2026-11-11T10:50:00.000Z',
            story_id: 's1',
            unit_kind: 'summary',
            unit_ref: 'sum1',
            body: { fields: { premise: 'Round one, the cut nobody kept.' } },
            run_ref: 'r-pick',
            template_ref: 't-builtin',
            state: 'drafted',
            round: 1,
            verdict_refs: []
        };

        render(
            <StoryView
                view={{
                    ...base,
                    revisions: [
                        ...base.revisions.filter((revision) => revision.unit_kind !== 'summary'),
                        {
                            ...superseded,
                            id: 'rv-keep',
                            state: 'selected',
                            round: 1,
                            created_at: '2026-11-11T10:30:00.000Z',
                            body: { fields: { premise: 'The kept first revision.' } }
                        },
                        superseded
                    ],
                    sampling: { round: 1, active_round: 2, history: [] }
                }}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-round-1-live' }}
            />
        );

        const pane = screen.getByRole('region', { name: 'Summary — Revision 2' });
        const action = pane.querySelector<HTMLButtonElement>('.sv-summary-draft-select')!;

        // The row reads as what it is, and the button explains why it cannot be taken. A row the loop moved
        // past is still an OPEN draft, so it keeps the control, disabled and labelled with its own state —
        // only parked history (`discarded`/`merged_into`) gives the control up and prints its state as text.
        expect(pane.querySelector('.sv-pane-badge')?.textContent).toBe('drafted · 0 findings');
        expect(screen.getByText('Round one, the cut nobody kept.')).toBeTruthy();
        expect(action.textContent).toBe('Drafted');
        expect(action.disabled).toBe(true);
        expect(action.getAttribute('title')).toBe('This revision is drafted.');
        expect(pane.querySelector('.sv-summary-draft-pick')).toBeNull();
        expect(harness.calls.selectRevision).toBeUndefined();
    });
});

describe('StoryView — the Accept blocker is never invisible on the revision it blocks (T5, T11)', () => {
    /** The Summary on record: one `selected` draft, no round left competing, Goal and tray clean. */
    function cleanSummaryPhase(finding?: Finding) {
        const base = summaryPhaseView();
        const winner: Revision = {
            id: 'rv-picked',
            rev: 1,
            created_at: '2026-11-11T11:03:00.000Z',
            updated_at: '2026-11-11T11:03:00.000Z',
            story_id: 's1',
            unit_kind: 'summary',
            unit_ref: 'sum1',
            body: { fields: { premise: 'A flooded city keeps its memory in a sealed cathedral of data.' } },
            run_ref: 'r-pick',
            template_ref: 't-builtin',
            state: 'selected',
            // The round the projection reports as in flight (T11/F1): the deep review of THIS draft is
            // dispatchable, so its passes are work the round owes until they close.
            round: 1,
            verdict_refs: []
        };

        return {
            ...base,
            // The dial is OFF, so a `confirmed` critical is the Author's decision (D-34) — the state the
            // reported screenshot was in, where the old copy promised "the next round".
            story: { ...base.story, auto_approve: [] },
            goal: { ...base.goal, failing: [] },
            ideas: [],
            revisions: [winner],
            findings: finding === undefined ? [] : [finding],
            // T11/F1: an honest clean baseline is a REVIEWED round — five closed `wi_review_rv-picked_aN`
            // claims plus the sampling slice naming the round. `runs: []` alone would be an unread
            // Summary, and the gate says so (the case below pins that).
            runs: fixtureReviewRuns('rv-picked'),
            // T12/P1: round 1 is the round that CLOSED on `rv-picked` (its deep review is owed for it) and
            // round 2 is the one in flight; the pane's Accept gate reads the first, supersession the second.
            sampling: { round: 1, active_round: 2, history: [] }
        };
    }

    /** The whole-artifact spelling: `target_ref` is the Summary and no `related_refs` names a draft. */
    const WHOLE_ARTIFACT: Finding = {
        id: 'f-legacy',
        rev: 1,
        created_at: '2026-11-11T11:04:00.000Z',
        updated_at: '2026-11-11T11:04:00.000Z',
        story_id: 's1',
        target_ref: 'sum1',
        criterion_ref: 'C-14',
        title: 'The Summary keeps one voice too many',
        evidence: 'round 2, ¶1 — the index and the curator speak alike.',
        cost: 'critical',
        fingerprint: 'fp-legacy',
        state: 'confirmed',
        seen_count: 1,
        // T4 (AC1) — a whole-Summary claim is Summary-phrase business, so the phrase pane and the rail badge
        // both find it under `summary`.
        phrase_key: 'summary'
    };

    // U1 moved the gate. These three cases pinned BOTH halves — the blocker's wording, and the row it sits
    // on — so each now asserts the row half on the Revision the rail opened and the wording half on the
    // surface the control actually lives on: the main Summary item. Same view, same strings, one rerender
    // apart; nothing about the engine's wording changed.
    it('lists the blocker on the open Revision and warns under Accept from the main Summary item (T5, T11, U1)', () => {
        const view = cleanSummaryPhase(WHOLE_ARTIFACT);
        const harness = fixtureActions();
        const { rerender } = render(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-picked' }}
            />
        );

        // 1. THE REVISION THE RAIL OPENED. The same row is listed here, so "No Critic findings on this
        //    revision yet" cannot sit beside the blocker (the reported contradiction) — and the phase gate
        //    is NOT printed on it (R2): a Revision shows its draft and its findings, nothing else.
        expect(document.querySelector('.sv-summary-focus-empty')).toBeNull();
        expect((document.querySelector('.find-title') as HTMLElement).textContent).toBe(
            'The Summary keeps one voice too many'
        );
        expect((document.querySelector('.sv-summary-current-title') as HTMLElement).textContent).toBe(
            'Findings \u00b7 1'
        );
        expect(document.querySelectorAll('.sv-phase-controls')).toHaveLength(0);
        expect(document.querySelector('.sv-lock-button')).toBeNull();

        // 2. THE MAIN SUMMARY ITEM. U1 (2026-11-29) — the finding still gets named on the Revision, and the button
        //    is LIVE: this row is the Author's to answer (it is `confirmed`, i.e. pending), and answering it is the
        //    verb on the row itself, not a permission the control withholds. Never an Editor choice phase ① lacks.
        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        const lock = document.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        // The control prints no requirement list beside it; the confirmation carries the click's own sentence.
        expect(document.querySelector('.sv-lock-reasons')).toBeNull();
        expect(document.querySelector('[data-testid="lock-advice"]')).toBeNull();
        expect(document.querySelector('.sv-lock-statement')).toBeNull();
        // The `Not yet: …` title went with the disable it explained: a live control states the click's own
        // sentence, and that same sentence is the confirmation's text.
        expect(lock.getAttribute('title')).toBe(
            'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36), and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).'
        );
    });

    it('leaves a clean round enabled on the main Summary item, with no reason list at all (no invented blocker)', () => {
        const view = cleanSummaryPhase();
        const harness = fixtureActions();
        const { container, rerender } = render(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'revision:rv-picked' }}
            />
        );

        // The Revision keeps its own empty-findings line and carries no phase control (R2).
        expect(container.querySelector('.sv-summary-focus-empty')?.textContent).toBe(
            'No Critic findings on this revision yet.'
        );
        expect(container.querySelector('.sv-phase-controls')).toBeNull();

        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // T11/F1: this is enabled because the projection PROVES the review finished — five closed passes
        // for the winner of the round `sampling.round` reports. A projection without them is not clean.
        expect((document.querySelector('.sv-lock-button') as HTMLButtonElement).disabled).toBe(false);
        expect(container.querySelector('.sv-lock-reasons')).toBeNull();
    });

    it('warns over a settled round the deep review has not read yet, and stays live (T11/F1, U1)', () => {
        // Everything the Author controls is done — Goal passing, the round settled on its
        // winner — and the review family has dispatched no pass. The desk names the missing evidence; it does
        // not hold the Author's sign-off for it (U1: the owed passes are the crew's bar, L-36's shape).
        // Accept is a phase-① Summary control (U1), so this case reads it on the main Summary item.
        render(
            <StoryView
                view={{ ...cleanSummaryPhase(), runs: [] }}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'summary' }}
            />
        );

        const lock = document.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        // The owed passes are the crew's bar; they are not printed beside the Author's button.
        expect(document.querySelector('.sv-lock-reasons')).toBeNull();
        expect(document.querySelector('[data-testid="lock-advice"]')).toBeNull();
    });
});

describe('StoryView — the phase-① controls live on the main Summary item, never on a Revision (U1)', () => {
    /**
     * Phase ① the way the screenshot had it: the Summary on record, THREE revisions in the rail, an open
     * critical finding on the winner, and a Goal that has not passed. Every line of the reported block
     * therefore has content — the `Accept final Summary` control (live, since U1: the desk states
     * these waits rather than enforcing them), the failing-Goal bullet, the still-in-this-round bullet, the
     * awaiting-approval bullet, `Request another revision round`, and L-31's "Nothing is locked yet…" sentence
     * — so "the block is not on the Revision" can never be an artifact of a gate that had nothing to say.
     *
     * `f-r2` names ONE draft in `related_refs`, so the three revisions carry different Findings counts
     * (1 · 2 · 1). That is what separates R2's two halves: the phase block is gone from a Revision while
     * the findings that intrinsically belong to that Revision stay on it.
     */
    function screenshotView() {
        const base = summaryPhaseView();

        const row = (
            id: string,
            state: Revision['state'],
            at: string,
            premise: string,
            extra: Partial<Revision> = {}
        ): Revision => ({
            id,
            rev: 1,
            created_at: at,
            updated_at: at,
            story_id: 's1',
            unit_kind: 'summary',
            unit_ref: 'sum1',
            body: { fields: { premise } },
            run_ref: 'r-pick',
            template_ref: 't-builtin',
            state,
            verdict_refs: [],
            ...extra
        });

        // Whole-artifact: no `related_refs` names a draft, so it is every revision of this Summary's
        // business (T11/F4) — which is also why the screenshot showed the gate on every one of them.
        const blocker: Finding = {
            id: 'f-block',
            rev: 1,
            created_at: '2026-11-11T10:31:00.000Z',
            updated_at: '2026-11-11T10:31:00.000Z',
            story_id: 's1',
            target_ref: 'sum1',
            criterion_ref: 'C-14',
            title: 'The Summary promises a voice it never uses',
            evidence: 'round 1, \u00b61 — the promise is unmentioned after the opening.',
            cost: 'critical',
            fingerprint: 'fp-block',
            state: 'confirmed',
            seen_count: 1,
            // T4 (AC1) — whole-Summary blocker: `phrase_key` names the Summary phrase.
            phrase_key: 'summary'
        };
        const onSecond: Finding = {
            ...blocker,
            id: 'f-r2',
            created_at: '2026-11-11T10:36:00.000Z',
            updated_at: '2026-11-11T10:36:00.000Z',
            title: 'Revision 2 drops the citation line',
            evidence: 'round 1, \u00b64 — the refusal is narrated instead of quoted.',
            fingerprint: 'fp-r2',
            // A draft the round already parked: scope `superseded`, so it holds neither the gate (T11/F4)
            // nor any other revision's list.
            related_refs: ['rv-shot-2']
        };

        return {
            ...base,
            // The dial is OFF, so a `confirmed` critical sits on the Author's desk (D-34) — the state the
            // screenshot was in.
            story: { ...base.story, auto_approve: [] },
            // The crew's bar is exactly what the gate reports: the Goal,
            // the unsettled round, and the finding.
            ideas: [],
            revisions: [
                ...base.revisions.filter((revision) => revision.unit_kind !== 'summary'),
                row('rv-shot-1', 'selected', '2026-11-11T10:30:00.000Z', 'Round one: the city remembers by drowning.', {
                    round: 1
                }),
                row('rv-shot-2', 'discarded', '2026-11-11T10:35:00.000Z', 'Round one, the cut nobody kept.', {
                    round: 1,
                    discard_reason: 'the kept draft quotes the refusal'
                }),
                // The live draft of the same round: not superseded, so it IS the round still in flight, and
                // it is the row the rail opens as Revision 3.
                row('rv-shot-3', 'drafted', '2026-11-11T10:40:00.000Z', 'Round two, still being written.', { round: 1 })
            ],
            findings: [blocker, onSecond],
            // The winner's deep review is complete (T11/F1), so the gate owes no passes and the bullet list
            // stays the three above — a clean claim this test can pin exactly.
            runs: [...base.runs, ...fixtureReviewRuns('rv-shot-1')]
        };
    }

    /**
     * Every node of the reported block, counted per root. Pinning the same map on `document` and on
     * `.sv-summary-column` is what proves "exactly once, under the main Summary item"; the zero map on a
     * Revision render proves "zero times under every Revision", and a stray control fails naming its class.
     */
    function phaseMarkers(root: HTMLElement | Document): Record<string, number> {
        return {
            'sv-phase-controls': root.querySelectorAll('.sv-phase-controls').length,
            'sv-lock-button': root.querySelectorAll('.sv-lock-button').length,
            'sv-lock-statement': root.querySelectorAll('.sv-lock-statement').length,
            'sv-lock-reasons li': root.querySelectorAll('.sv-lock-reasons li').length,
            'sv-summary-revise-button': root.querySelectorAll('.sv-summary-revise-button').length,
            'sv-backtrack-block': root.querySelectorAll('.sv-backtrack-block').length,
            'sv-backtrack-none': root.querySelectorAll('.sv-backtrack-none').length
        };
    }

    /** The zero map, spelled out so a leaked control names the class that leaked. */
    const NO_PHASE_CONTROLS = {
        'sv-phase-controls': 0,
        'sv-lock-button': 0,
        'sv-lock-statement': 0,
        'sv-lock-reasons li': 0,
        'sv-summary-revise-button': 0,
        'sv-backtrack-block': 0,
        'sv-backtrack-none': 0
    };

    it('renders the phase block exactly once, inside the main Summary item, over three revisions (R1, R4)', () => {
        const { container } = render(
            <StoryView
                view={screenshotView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'summary' }}
            />
        );

        const column = container.querySelector('.sv-summary-column') as HTMLElement;

        // The Summary pane and its controls are one surface, and the block exists once inside it (R4).
        expect(column.querySelector('.sv-summary')).toBeTruthy();
        expect(phaseMarkers(document)).toEqual({
            'sv-phase-controls': 1,
            'sv-lock-button': 1,
            'sv-lock-statement': 0,
            'sv-lock-reasons li': 0,
            'sv-summary-revise-button': 1,
            'sv-backtrack-block': 0,
            'sv-backtrack-none': 0
        });
        expect(phaseMarkers(column)).toEqual(phaseMarkers(document));

        // The block's words: the label, the live control, and the click's sentence on its `title`.
        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.textContent).toBe('Accept final Summary');
        // U1 (2026-11-29) — LIVE, with all three gate bullets outstanding. The report this case is named for was a
        // disabled Accept; the desk no longer disables it, and the gate's reasons stay on `lockCheck` rather than
        // being printed beside the button.
        expect(lock.disabled).toBe(false);
        expect(container.querySelector('.sv-lock-reasons')).toBeNull();
        expect(container.querySelector('[data-testid="lock-advice"]')).toBeNull();
        expect(container.querySelector('.sv-lock-statement')).toBeNull();
        // T4 — an UNSIGNED Summary's confirmation states the ACCEPT's acts, because on this desk the control IS
        // the accept: the lock, the swept leftovers, and the start of Phrase ② from the compiled Summary (D-72). The
        // sentence has to match the label on the button, or the Author reads one act and presses another.
        expect(lock.getAttribute('title')).toBe(
            'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36), and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).'
        );
        expect(container.querySelector('.sv-backtrack-block')).toBeNull();
    });

    // T4 (W4) — THE LINE THAT ANSWERS "THE ACCEPT SEEMS TO DO NOTHING". The receipt renders under the control that
    // produced it, on exactly one state: a Summary this Author HAS accepted, over a Phrase ② the accept did NOT
    // open. The sentence itself is `story-contract.phaseLockReceiptNotice`'s (pinned verbatim there); what this case
    // owns is that the pane prints it, prints it once, and prints NOTHING on the two states that have nothing to
    // report — a frame with no receipt, and a phrase the accept did open (the rail already moved, and the landing
    // card is the report).
    it('prints the accept\u2019s receipt line only over a Phrase 2 the accept did not open (T4)', () => {
        /** The same unsigned Summary, with the frame's phrase proof and last receipt set per case. */
        const withReceipt = (
            phraseStarted: boolean,
            receipt: PhaseLockReceipt | null | undefined
        ): ReturnType<typeof fixtureView> => ({
            ...summaryPhaseView(),
            phrase_started: { summary: true, plotlines: phraseStarted },
            summary_compiled: true,
            ...(receipt === undefined ? {} : { phaseLockReceipt: receipt })
        });
        // Typed as the wire shape, so `phase` is checked against `StoryPhase` here rather than widening to `string`
        // at the call site — the receipt's phase is the discriminator the notice reads.
        const shutReceipt: PhaseLockReceipt = {
            phase: 'summary',
            deleted_ideas: 2,
            next_phase: 'plotlines',
            voided_findings: 3,
            wontfixed_tasks: 1,
            phrase_started: false,
            phrase_start_reason: 'this Story has no compiled Summary to start the plotlines Phrase from (R5, D-76).'
        };

        const shut = renderView({ view: withReceipt(false, shutReceipt) });

        expect(shut.container.querySelectorAll('[data-testid="phase-lock-receipt"]')).toHaveLength(1);
        // THE ROUTE'S OWN REASON, verbatim — the desk quotes the sentence rather than re-storying it (L-13) — and the
        // counts the receipt reported, which is what contradicts "nothing happened".
        expect(shut.container.querySelector('[data-testid="phase-lock-receipt"]')?.textContent).toBe(
            'The accept landed: the Summary is signed off, and the Plotlines phrase did not open — this Story has no compiled Summary ' +
                'to start the plotlines Phrase from (R5, D-76). It voided 3 open findings, closed 1 open task as wontfix ' +
                'and closed 2 internal proposals. ' +
                '“Start Plotlines from the compiled Summary” on the handoff card is the verb that finishes the handoff (D-72).'
        );
        // It is a statement, not an error strip: the request succeeded, and the lock's own gate block is still the
        // only place the refusals are listed.
        expect(shut.container.querySelector('.sv-lock-receipt')?.closest('.sv-lock-reasons')).toBeNull();

        // THE PHRASE OPENED — no line, on either proof.
        for (const view of [
            withReceipt(true, { ...shutReceipt, phrase_started: true, phrase_start_reason: '' }),
            withReceipt(true, shutReceipt),
            withReceipt(false, { ...shutReceipt, phrase_started: true, phrase_start_reason: '' })
        ]) {
            const opened = renderView({ view });

            expect(opened.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
        }

        // NO RECEIPT AT ALL — the frame before any lock, and the wire that answers the row without the nested
        // object. The pane invents no account of an accept it was never given.
        expect(
            renderView({ view: withReceipt(false, undefined) }).container.querySelector(
                '[data-testid="phase-lock-receipt"]'
            )
        ).toBeNull();
        expect(
            renderView({ view: withReceipt(false, null) }).container.querySelector('[data-testid="phase-lock-receipt"]')
        ).toBeNull();
        // A receipt from ANOTHER phase's lock is not this pane's business: its acts belong to that phase's own pane
        // (the rule T4 pinned, and T6 keeps it — the plotlines leg got ITS OWN sentence, printed under the Plotlines
        // accept, not under this one). Phase ③'s receipt is the third case: its lock IS `status:'completed'` (L-25a),
        // so there is no next phrase for any pane to report and the completion surfaces own that answer.
        const otherReceipts: PhaseLockReceipt[] = [
            { ...shutReceipt, phase: 'plotlines', next_phase: 'chapters' },
            { ...shutReceipt, phase: 'chapters', next_phase: null }
        ];

        for (const receipt of otherReceipts) {
            expect(
                renderView({ view: withReceipt(false, receipt) }).container.querySelector(
                    '[data-testid="phase-lock-receipt"]'
                )
            ).toBeNull();
        }
    });

    it('keeps the Author wiring on the main Summary item: request-another-round writes its route (R3)', async () => {
        const view = screenshotView();
        const harness = fixtureActions();

        render(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // "Not final yet" is still one queue entry on the same route, from the main item.
        await click(screen.getByRole('button', { name: 'Request another revision round' }));

        expect(harness.calls.requestSummaryRevision).toEqual([['s1']]);
    });

    it('shows no phase control on any Revision, and keeps that Revision and its Findings (R2, R4)', () => {
        const view = screenshotView();
        const harness = fixtureActions();
        const { container, rerender } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        // Baseline, so a zero below cannot mean "the Summary panel vanished".
        expect(container.querySelectorAll('.sv-phase-controls')).toHaveLength(1);

        for (const revision of [
            {
                ref: 'revision:rv-shot-1',
                title: 'Summary — Revision 1',
                badge: 'selected \u00b7 1 finding',
                premise: 'Round one: the city remembers by drowning.',
                titles: ['The Summary promises a voice it never uses']
            },
            {
                ref: 'revision:rv-shot-2',
                title: 'Summary — Revision 2',
                badge: 'discarded \u00b7 2 findings',
                premise: 'Round one, the cut nobody kept.',
                titles: ['The Summary promises a voice it never uses', 'Revision 2 drops the citation line']
            },
            {
                ref: 'revision:rv-shot-3',
                title: 'Summary — Revision 3',
                badge: 'drafted \u00b7 1 finding',
                premise: 'Round two, still being written.',
                titles: ['The Summary promises a voice it never uses']
            }
        ]) {
            rerender(
                <StoryView
                    view={view}
                    actions={harness.actions}
                    now={NOW}
                    selection={{ panel: 'summary', ref: revision.ref }}
                />
            );

            const pane = screen.getByRole('region', { name: revision.title });

            // R2 — the whole phase block is gone, document-wide: this view has no other host for it. The
            // Revision column is still mounted, so the zeros are the fix, not a missing panel.
            expect(container.querySelector('.sv-summary-column')).toBeTruthy();
            expect(phaseMarkers(document)).toEqual(NO_PHASE_CONTROLS);
            expect(document.body.textContent).not.toContain('Accept final Summary');
            expect(document.body.textContent).not.toContain('Request another revision round');
            expect(document.body.textContent).not.toContain('Nothing is locked yet');

            // And the Revision itself is intact: its own state badge, its own prose, and exactly the
            // Findings that belong to it (the whole-Summary critique plus, for Revision 2, its own row).
            expect(pane.querySelector('.sv-pane-badge')?.textContent).toBe(revision.badge);
            expect(within(pane).getByText(revision.premise)).toBeTruthy();
            expect(Array.from(pane.querySelectorAll('.find-title')).map((row) => row.textContent)).toEqual(
                revision.titles
            );
        }

        // The Author's controls are not lost, only relocated: back on the main item the block is there again.
        rerender(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        expect(phaseMarkers(document)).toEqual({
            'sv-phase-controls': 1,
            'sv-lock-button': 1,
            'sv-lock-statement': 0,
            'sv-lock-reasons li': 0,
            'sv-summary-revise-button': 1,
            'sv-backtrack-block': 0,
            'sv-backtrack-none': 0
        });
    });
});

describe('StoryView — the workspace Knowledge panes (T2: R1, R6, R9)', () => {
    // T2 (2026-11-28) — this block used to pin "the cast sheet": rows out of `view.cast`, a Start button that
    // only appeared while the cast was EMPTY, and an Update labelled "from the Summary". All three claims are
    // gone: the rows are the WORKSPACE's (`GET /knowledge`, no Story filter, D-9), the frame arrives as the
    // `knowledge` prop rather than inside the Story payload, and both buttons are directives to the Editor.
    //
    // The empty state is now built from a LANDED surface with no rows (`entries: {characters: []}`), not from a
    // missing read — "no characters yet" is a claim about the workspace, and an unread desk is not entitled to it.
    it('asks the Editor to build the subdirectory when the workspace has none, and only then', async () => {
        const harness = fixtureActions();
        render(
            <StoryView
                view={fixtureView()}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'characters' }}
                knowledge={fixtureKnowledgeFrame({ entries: { characters: [], locations: [], items: [], skills: [] } })}
            />
        );

        expect(screen.getByText('No characters yet')).toBeTruthy();
        // R1/R2 (2026-12-01) — the empty state explains the preset categories in a SECOND muted line, so a new
        // Author knows what a complete row records without the shelf's existing copy changing.
        expect(screen.getByTestId('knowledge-empty-presets').textContent).toContain('Appearance');
        expect(screen.getByTestId('knowledge-empty-presets').textContent).toContain(
            'Voice (speech patterns plus a dozen sample lines)'
        );
        await click(screen.getByRole('button', { name: 'Start Characters' }));
        // The directive is story-scoped (the route is `POST /stories/:id/directives`) even though the rows
        // are not: the id is the one story-shaped argument the pane still takes.
        expect(harness.calls.sendDirective?.[0]?.[0]).toBe('s1');
        expect(String(harness.calls.sendDirective?.[0]?.[1])).toContain('Build the workspace Characters');
    });

    it('prints the workspace entries and offers the same update verb', async () => {
        const harness = fixtureActions();
        render(
            <StoryView
                view={fixtureView()}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'characters' }}
                knowledge={fixtureKnowledgeFrame()}
            />
        );

        // The fixture's Characters rows, by name. Since T11 the wire DOES carry fields, and the pane renders
        // this entry's want/need/arc/voice/state as separate labelled facts rather than one `detail` paragraph.
        expect(screen.getByTestId('knowledge-entry-kn-char-hale').textContent).toContain('Hale');
        expect(screen.getByTestId('knowledge-entry-kn-char-hale').textContent).toContain(
            'archivist → trespasser → author of the record'
        );
        expect(screen.getByTestId('knowledge-entry-kn-char-hale').textContent).toContain(
            'holds the refusal citation and no longer trusts the badge system'
        );

        await click(screen.getByRole('button', { name: 'Update Characters' }));
        expect(String(harness.calls.sendDirective?.[0]?.[1])).toContain('Update the workspace Characters');
    });

    // R9 — THE CONSISTENCY RULE, PINNED AS A LOOP. Three hand-written panes is how one keeps the request form
    // and another quietly loses it, so the assertion is the same for all three kinds and it asserts the SHAPE
    // (identical class family, identical testids), not just three titles.
    it('gives all four subdirectories the identical edit affordances (R9)', () => {
        for (const panel of ['characters', 'locations', 'items', 'skills'] as const) {
            const { unmount } = render(
                <StoryView
                    view={fixtureView()}
                    actions={fixtureActions().actions}
                    now={NOW}
                    selection={{ panel }}
                    knowledge={fixtureKnowledgeFrame()}
                />
            );

            expect(screen.getByRole('region', { name: KNOWLEDGE_TITLES[panel] })).toBeTruthy();
            // One renderer (`knowledge-pane.tsx`), so the DOM shape is literally the same for all three. The
            // Researcher request is the shell bar's press now, and since T6 (2026-12-01) the cross-kind request list
            // lives at its OWN Knowledge destination — a shelf pane lists its entries, not the whole queue.
            expect(screen.queryByTestId('knowledge-requests')).toBeNull();
            expect(screen.queryByTestId('knowledge-request-form')).toBeNull();
            // An update button, because every fixture category has rows; the Start button is the empty state's.
            expect(screen.getByTestId('knowledge-update')).toBeTruthy();
            expect(screen.queryByTestId('knowledge-start')).toBeNull();

            unmount();
        }
    });
});

describe('StoryView — the Research Requests destination (T6, R6)', () => {
    it('lists every research request with its state and brief, across kinds, and says so when there are none', () => {
        render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'research-requests' }}
                knowledge={fixtureKnowledgeFrame()}
            />
        );

        // THE DESTINATION IS A PANE OF ITS OWN (T6): the region is named for the rail row, and the list inside it is
        // the one `KnowledgeRequestList` renderer — the same rows, not a second queue.
        expect(screen.getByRole('region', { name: 'Research Requests' })).toBeTruthy();

        const list = screen.getByTestId('knowledge-requests');
        const rows = Array.from(list.querySelectorAll('.kn-request')) as HTMLElement[];

        // The fixture list is deliberately mixed-kind and mixed-state, so a pane filtered to its own kind
        // (or to `pending`) fails here rather than looking plausible.
        expect(rows.map((row) => row.getAttribute('data-testid'))).toEqual([
            ...fixtureKnowledgeRequests().map((request) => `knowledge-request-${request.id}`)
        ]);
        expect(rows.map((row) => row.querySelector('.kn-request-state')?.getAttribute('data-state'))).toEqual(
            fixtureKnowledgeRequests().map((request) => request.status)
        );
        // The kind chip is per-row so a mixed list still reads correctly in one subdirectory (the list is
        // deliberately not filtered to this pane's kind).
        expect(rows.map((row) => row.getAttribute('data-kind'))).toEqual(
            fixtureKnowledgeRequests().map((request) => request.kind)
        );
        // T6 — the brief the request was filed with is on the row now, so the list says WHAT was asked, not only the
        // subject. Only rows that carry a brief print one.
        expect(
            Array.from(list.querySelectorAll('[data-testid^="knowledge-request-brief-"]')).map((brief) => ({
                id: brief.getAttribute('data-testid'),
                text: brief.textContent
            }))
        ).toEqual([
            { id: 'knowledge-request-brief-kreq-bell', text: 'what it signals, and when it lies' },
            { id: 'knowledge-request-brief-kreq-road', text: 'what a crossing costs' },
            { id: 'knowledge-request-brief-kreq-vance', text: 'a living surveyor, written as fiction' },
            { id: 'knowledge-request-brief-kreq-archive', text: 'whether the flood year is on the record' }
        ]);

        // The empty list is its own honest state, not a hidden block.
        const { unmount } = render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'research-requests' }}
                knowledge={fixtureKnowledgeFrame({ requests: [] })}
            />
        );

        expect(screen.getByTestId('knowledge-requests-empty')).toBeTruthy();
        unmount();
    });

    // T6 — NO KIND SHELF repeats the queue any more, and the destination is where the rows live. This is the shape
    // the Author asked for ("Research Requests should go under Knowledge"): one list, one selected row, one pane.
    it('keeps the request list out of the four shelves and renders it only at the destination', () => {
        for (const panel of ['characters', 'locations', 'items', 'skills'] as const) {
            const { unmount } = render(
                <StoryView
                    view={fixtureView()}
                    actions={fixtureActions().actions}
                    now={NOW}
                    selection={{ panel }}
                    knowledge={fixtureKnowledgeFrame()}
                />
            );

            expect(screen.queryByTestId('knowledge-requests')).toBeNull();
            unmount();
        }

        render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'research-requests' }}
                knowledge={fixtureKnowledgeFrame()}
            />
        );

        expect(screen.getByTestId('knowledge-requests')).toBeTruthy();
    });

    // T6 — A FULFILLED REQUEST'S LINK STILL NAVIGATES BY EXACT ADDRESS. The row is a button that opens the entry it
    // names; the panel moves through the same `onSelect` the rail uses, so the request list did not lose the join when
    // it left the shelf.
    it('opens the fulfilled entry through the destination’s navigation verb', () => {
        const selections: StorySelection[] = [];

        render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'research-requests' }}
                knowledge={fixtureKnowledgeFrame()}
                onSelect={(next) => selections.push(next)}
            />
        );

        fireEvent.click(screen.getByTestId('knowledge-request-entry-kreq-bell'));

        expect(selections).toEqual([{ panel: 'items', ref: 'kn-item-bell' }]);
    });

    // T6 — THE UNREAD HALF. With no frame the shell hands the pane `UNREAD_WORKSPACE_KNOWLEDGE`, whose request state is
    // `requestsLanded: false`: the destination prints the pending line and does NOT mount a list that would claim
    // "nothing requested yet" over a requests read it never saw. (`entries: null` alone is NOT this state — the routes
    // answer independently and the pane reads only `requestsLanded`/`requestsError`.)
    it('says the requests read is in flight rather than claiming an empty queue', () => {
        render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'research-requests' }}
            />
        );

        expect(screen.getByTestId('knowledge-requests-pending').textContent).toBe(
            'reading the workspace’s research requests…'
        );
        expect(screen.queryByTestId('knowledge-requests')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests-empty')).toBeNull();
    });

    // THE UNREAD STATE IS NOT THE EMPTY STATE. `entries: null` means the read is in flight or refused; printing
    // "no characters yet" there would claim an empty workspace from a desk that has not read one.
    it('says the read is in flight rather than claiming an empty workspace, and prints the server sentence when it refused', () => {
        const unread = render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'characters' }}
            />
        );

        expect(screen.getByTestId('knowledge-pending').textContent).toBe('reading the workspace characters…');
        expect(screen.queryByTestId('knowledge-empty')).toBeNull();
        unread.unmount();

        render(
            <StoryView
                view={fixtureView()}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'locations' }}
                knowledge={fixtureKnowledgeFrame({ entries: null, error: 'the knowledge route is offline' })}
            />
        );

        expect(screen.getByTestId('knowledge-error').textContent).toContain('the knowledge route is offline');
        expect(screen.queryByTestId('knowledge-empty')).toBeNull();
    });
});

describe('StoryView — the folders keep their own verbs (U-10a, U-14, U-15, D-35)', () => {
    it('retires the Ideas tray: the panel that names it renders no list and no Select verb (U-15, D-29)', () => {
        const harness = fixtureActions();
        const { container } = render(
            <StoryView view={fixtureView()} actions={harness.actions} now={NOW} selection={{ panel: 'ideas' }} />
        );

        // The tray was a place to decide what the CREW weighs by itself, so the upgrade removed it. IDEAS
        // (2026-11-29) closed the last alternative the comment used to name: the rail draws no Idea mark
        // (`story-nav.storyAttention`) and the queue publishes no idea row
        // (`server/api/projections.ts:queueItems`), so nothing on the desk offers the decision at all. The retired
        // key therefore renders no list, no rows, and no `selectIdea` press to make.
        expect(container.querySelector('.sv-ideas')).toBeNull();
        expect(container.querySelectorAll('.sv-idea-verified')).toHaveLength(0);
        expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
        // `fixtureActions` opens a call list only when a verb actually fires, so an absent key IS "no press made".
        expect(harness.calls.selectIdea).toBeUndefined();
        // The verb itself stays on the actions contract (`state.ts:selectIdea` → `POST /ideas/:id/select`): what the
        // upgrade removed is the second surface that pressed it, not the route behind it.
        expect(typeof harness.actions.selectIdea).toBe('function');
    });

    it('keeps the auto-approve dial as one write of the whole set (D-35, D-35b)', async () => {
        const harness = fixtureActions();
        render(
            <StoryView view={fixtureView()} actions={harness.actions} now={NOW} selection={{ panel: 'settings' }} />
        );

        expect((screen.getByLabelText('critical auto-approve') as HTMLInputElement).checked).toBe(true);
        expect((screen.getByLabelText('taste auto-approve') as HTMLInputElement).checked).toBe(false);

        await click(screen.getByLabelText('major auto-approve'));
        expect(harness.calls.setAutoApprove).toEqual([['s1', ['critical']]]);
    });

    it('puts completion on the Chapters pane, with the discard counted before the accept (U-14, L-25b)', async () => {
        const harness = fixtureActions();
        const view = fixtureView({ completion: fixtureCompletion() });
        render(
            <StoryView
                view={view}
                actions={harness.actions}
                now={NOW}
                ledgerState="ledger: clean"
                selection={{ panel: 'chapters' }}
            />
        );

        const prompt = document.querySelector('.sv-completion') as HTMLElement;
        expect((prompt.querySelector('.sv-completion-discard') as HTMLElement).textContent).toBe(
            '47 findings and 12 internal proposals will be closed without action, the oldest from chapter 2 (L-25b).'
        );
        expect(within(prompt).getByText('ledger: clean')).toBeTruthy();

        await click(screen.getByRole('button', { name: 'Accept completion' }));
        expect(harness.calls.acceptCompletion).toEqual([['s1']]);
    });

    it('renders no Digest: the second telling of the phrase panes is retired (D-12a, D-14)', () => {
        const { container } = renderView({ selection: { panel: 'digest' } });

        // The Digest restated what the Summary and Plotlines panes already print, so the upgrade removed the panel
        // rather than keeping a surface whose only content was a summary of other surfaces. Its rows and its
        // engine-derived provenance line are gone with it — and no pane replaces it, which is what the count says.
        expect(container.querySelector('.sv-digest')).toBeNull();
        expect(container.querySelector('.sv-digest-meta')).toBeNull();
        expect(container.querySelectorAll('.sv-pane')).toHaveLength(0);
    });

    it('leaves the employee rail to the shell (U-8)', () => {
        const { container } = renderView({ selection: { panel: 'summary' } });

        expect(container.querySelector('.sv-story-rail')).toBeNull();
        expect(screen.queryByRole('complementary', { name: 'Templates' })).toBeNull();
    });
});

describe('StoryView — the stalled review still lands on the Summary (U-1a, L-23)', () => {
    it('shows the review surface and its four exits when the loop is stalled', () => {
        const view = fixtureView();
        const stalled = {
            ...view,
            story: { ...view.story, status: 'pending' as const, pending_kind: 'stalled' as const }
        };
        const { container } = render(
            <StoryView view={stalled} actions={fixtureActions().actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        expect(container.querySelectorAll('.sv-stalled-review').length).toBe(1);
        expect(container.querySelectorAll('.sv-stalled-exits .sv-exit').length).toBe(4);
        expect((container.querySelector('.sv-story-status') as HTMLElement).className).toContain('sv-status-stalled');
    });

    it('does not show the review surface on a calm awaiting Story', () => {
        const { container } = renderView();
        expect(container.querySelectorAll('.sv-stalled-review').length).toBe(0);
    });
});

describe('StoryView — the research pipeline surfaces (§10, §3.3, §6.6)', () => {
    it('states the sampling round on the Story meta while the Story is in phase ①', () => {
        const view = summaryPhaseView();

        const { container, rerender } = render(
            <StoryView
                view={{ ...view, sampling: { round: 3, active_round: 4, history: [] } }}
                actions={fixtureActions().actions}
                now={NOW}
            />
        );

        expect(container.querySelector('.sv-story-sampling')?.textContent).toBe('Sampling round 3');

        // Later phases do not sample, so the line is off there even when the payload carries a round.
        const inChapters = { ...view, story: { ...view.story, phase: 'chapters' as const } };
        rerender(
            <StoryView
                view={{ ...inChapters, sampling: { round: 3, active_round: 4, history: [] } }}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'chapters' }}
            />
        );

        expect(container.querySelector('.sv-story-sampling')).toBeNull();
    });

    it('shows the Editor’s accepted brief on Phrase ①’s Seed without replacing the Seed (P5, U-25)', () => {
        const view = summaryPhaseView();
        const { container } = render(
            <StoryView
                view={{
                    ...view,
                    // R2 (2026-12-02) — THE ORIGIN SHEET IS A STARTED RECEIPT, NOT THE UNSTARTED FORM. The cleaned
                    // Seed leaf no longer renders "Where this Summary Seed came from" (R2.2); the started Summary
                    // receipt keeps it (R2.4), so this test mounts the receipt and still proves the P5 sheet end to
                    // end. The unstarted absence is pinned in `PhraseSeedPane.test.tsx`.
                    phrase_started: { summary: true },
                    seed_brief: {
                        id: 'seed_brief_1',
                        seed_hash: 'seed-hash-current',
                        logline: 'A cartographer maps a sea that remembers her fleet.',
                        protagonist: 'Ilsa Vane',
                        want: 'a chart that is true',
                        obstacle: 'the sea recolours every line',
                        stakes: 'her name is next',
                        setting: 'a drowned chart',
                        promise: 'every sounding answers',
                        status: 'accepted'
                    }
                }}
                actions={fixtureActions().actions}
                now={NOW}
                // U-25 — the Seed is a Phrase ① CHILD, addressed by the synthetic ref on the phrase's own panel.
                // There is no `panel:'seed'` selection any more, and a ref `selectionExists` did not accept would be
                // dropped by `StoryView`'s stale-ref guard, landing this render on the Summary instead of the Seed.
                selection={{ panel: 'summary', ref: phraseSeedRef() }}
            />
        );

        // U-25 — the heading names WHICH phrase's Seed is open, in the same composition the rail's row and
        // `selectionTitle` use.
        // SEED-ONE-PRESS (2026-11-30 / R4) — the Seed row is ONE card now. The premise sheet used to be stacked above
        // `PhraseSeedPane`, so a Summary Seed row printed two headings about one Seed and the field the Author came for
        // was under the second one. The leaf's heading is the first; the sheet's own title survives inside the
        // collapsed "where this Seed came from" line, so the naming rule U-25 pinned still holds end to end.
        expect(container.querySelector('.sv-pane-title')?.textContent).toBe('summary · Seed');
        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.sv-pane-title')).map((node) => node.textContent ?? '')
        ).toContain("summary · Seed — the Author's idea");
        // P5 — THE BADGE IS THE REQUIREMENT, not decoration: it is the desk's only standing statement that no agent
        // may write this text, on the one pane an agent could be thought to own. Pinned as the literal the pane
        // prints (`story-folders.tsx:55-57`), so rewording it is a decision with a failing test in front of it.
        // SEED-ONE-PRESS (R4) — the sheet lives inside the leaf's collapsed "where this Seed came from" line, so the
        // badge is pinned ON THE SHEET rather than as the pane's first badge (the leaf's own state word comes first).
        expect(container.querySelector('.sv-seed-pane .sv-pane-badge')?.textContent).toBe(
            'Author-written · read-only for every agent, every phrase, forever (P5)'
        );
        // The Summary's own surface is gone: the Seed row opens its pane, not the phrase's overview.
        expect(container.querySelector('.sv-summary')).toBeNull();
        // The Seed is still the Author's text, verbatim and first (P5)…
        expect(container.querySelector('.sv-seed-body')?.textContent).toBe(view.story.idea);
        // …and the brief is a labelled, derived line under it.
        expect(container.querySelector('.sv-seed-brief')?.textContent).toBe(
            "The Editor's brief: A cartographer maps a sea that remembers her fleet."
        );
        // R4 (W2) — THE DECLARATION, NOT THE DEFAULT. The old line printed `summaries.chapter_count` under a sentence
        // that read like the Author's own measure, so a book the Editor sized was shown a count nobody named. The
        // fixture Story carries no `chapter_count_request` — a book written before the create asked — and the pane
        // says exactly that, then the count the book actually runs on. Pinned as the literal (L-13).
        expect(container.querySelector('.sv-seed-measure')?.textContent).toBe(
            'No chapter count was recorded on this book — it was written before the create asked, so the number below is ' +
                'what the Story runs on, not a number you named (D-3b). The number the book counts against is 7, and C-0 fails on any other count (D-3b).'
        );
    });

    // R4 (W2) — THE OTHER TWO STATES OF THE SAME FIELD, on the surface the Author reads them on. A declared number
    // and "the Editor decides" are different answers the Author gave at the create, and the desk may not print the
    // running count as though it were either.
    it('states a declared chapter count as the declaration it is, and an omitted one as the Editor’s (R4, D-3b)', () => {
        const declared = render(
            <StoryView
                view={{
                    ...fixtureView(),
                    // R2.4 — the chapter-count sheet lives in the STARTED Summary receipt's origin area now; the
                    // unstarted Seed form no longer renders it (R2.2). Mounting the receipt keeps this P5/D-3b pin.
                    phrase_started: { summary: true },
                    story: { ...fixtureView().story, chapter_count_request: 9 }
                }}
                selection={{ panel: 'summary', ref: phraseSeedRef() }}
            />
        );

        expect(declared.container.querySelector('.sv-seed-measure')?.textContent).toBe(
            'You asked for 9 chapters — a declared count is Author truth, and nothing downstream may disagree with it silently (D-3b). ' +
                'The number the book counts against is 7, and C-0 fails on any other count (D-3b).'
        );

        const editorDecides = render(
            <StoryView
                view={{
                    ...fixtureView(),
                    // R2.4 — same started receipt as above: the origin sheet is where the count states itself.
                    phrase_started: { summary: true },
                    story: { ...fixtureView().story, chapter_count_request: null }
                }}
                selection={{ panel: 'summary', ref: phraseSeedRef() }}
            />
        );

        expect(editorDecides.container.querySelector('.sv-seed-measure')?.textContent).toBe(
            'You left the chapter count to the Editor: “you choose” was the answer you gave at the create, and that ' +
                'suppresses the old default rather than falling back to it (D-3b). The number the book counts against is 7, and C-0 fails on any other count (D-3b).'
        );
        // What all three readings share: the count is quoted as the number the book COUNTS AGAINST, never as a request.
        expect(editorDecides.container.querySelector('.sv-seed-measure')?.textContent).not.toContain('You asked for 7');
    });
});

describe('StoryView — phases hidden by the focused view still write their routes', () => {
    it('offers the plotline lock on the Plotlines pane when that is the current phase', () => {
        const view = fixtureView();
        const inPlotlines = {
            ...view,
            story: { ...fixtureStory(), phase: 'plotlines' as const, summary_locked: true, plotlines_locked: false }
        };
        render(
            <StoryView
                view={inPlotlines}
                actions={fixtureActions().actions}
                now={NOW}
                selection={{ panel: 'plotlines' }}
            />
        );

        expect(screen.getByRole('button', { name: 'Lock phase Plotlines' })).toBeTruthy();
    });
});
