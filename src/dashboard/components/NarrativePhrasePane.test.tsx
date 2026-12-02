// T6 (2026-11-28) — PHRASE ③'s own surface: the card that opens the phrase, the chapter-prose overview, and ONE
// chapter's prose write.
//
// WHY THIS FILE EXISTS BESIDE the shared `PhraseEntries` suite: the rows, the badges, the locks and the finding chips
// are the SHARED components driven by `NARRATIVE_SURFACE`, and `SummaryGroupPane.*`/`PlotlinesPhrasePane.test.tsx`
// already pin them per surface. What only Phrase ③ owns, and what breaks if it drifts, is:
//   1. the Open card's states and its DOOR to the Seed pane — B4 (2026-12-02) removed the card's own
//      `{source:'compiled'}` press, because it bypassed the source + clean-version choice that is now the one start
//      surface (`InstanceStartForm` in the rail, and the phrase's Seed pane);
//   2. the statement's per-state clauses, including the classic-lane sentence that says NO composed Seed exists
//      (T3's pin #4) — a card with no control and no sentence is the U-16 defect;
//   3. the surface's own id namespace (`narrative-*`) — the ids the rail, the store's cache and the pane share;
//   4. the ONE hand write this phrase has: chapter PROSE through the generic group verb, with no contract editor
//      beside it (the beats are Phrase ②'s artifact), the reading copy rendered and the editor starting EMPTY
//      (R-T2/F6).
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { NarrativeEntryPane, NarrativeOpenCard, NarrativeOverviewPane } from './NarrativePhrasePane';
import { NARRATIVE_SURFACE } from './PhraseEntries';
import { narrativeSurfaceView, type StoryViewData } from './story-contract';
import { narrativeGroupRef } from './story-nav';
import { fixtureActions, fixtureView } from '../testing/story-fixtures';
import { narrativeDetailView } from '../testing/shell-fakes';
import type { PhraseDetailView } from '../api';
import type { Story } from '../../types';
import type { StoryActions } from './story-contract';

// The prose read, and the frames named for the state each one is in.
const NARRATIVE = narrativeDetailView('s1');

function frame(
    overrides: {
        story?: Partial<Story>;
        narrativeDetail?: PhraseDetailView;
        narrativeDetailError?: string;
        started?: Record<string, boolean>;
    } = {}
): StoryViewData {
    const base = fixtureView();

    return {
        ...base,
        story: { ...base.story, plotlines_locked: false, ...(overrides.story ?? {}) },
        ...(overrides.narrativeDetail === undefined ? {} : { narrativeDetail: overrides.narrativeDetail }),
        ...(overrides.narrativeDetailError === undefined
            ? {}
            : { narrativeDetailError: overrides.narrativeDetailError }),
        ...(overrides.started === undefined ? {} : { phrase_started: overrides.started })
    };
}

/** The frame the Open card's verb is LIVE on: plotlines signed on the chapter-entry lane, Narrative unopened. */
function readyFrame() {
    return frame({ story: { plotlines_locked: true, plotlines_mode: 'groups' } });
}

/** Narrative started, read landed — the frame the entry rows exist on. */
function startedFrame(overrides: Partial<PhraseDetailView> = {}) {
    return frame({
        story: { plotlines_locked: true, phase: 'chapters' },
        narrativeDetail: narrativeDetailView('s1', overrides),
        started: { plotlines: true, narrative: true }
    });
}

/** The pane always renders through the swapped frame, exactly as `StoryView` routes it. */
function paneView(view: StoryViewData): StoryViewData {
    return narrativeSurfaceView(view);
}

describe('NarrativePhrasePane — the card that opens Phrase ③, and the frames that shut it', () => {
    it("offers the door to the Seed pane — the source/version choice — on the frame the handoff did not cover (B4)", () => {
        const onOpenSeed = vi.fn();
        const { container } = render(<NarrativeOpenCard view={readyFrame()} onOpenSeed={onOpenSeed} />);

        // B4 — THE CARD NO LONGER STARTS ANYTHING. Its old press fired `{source:'compiled'}` and bypassed the
        // source + clean-version choice; the door below opens the Seed pane where that choice lives.
        expect(container.querySelector('[data-testid="narrative-open-card"]')?.getAttribute('data-state')).toBe(
            'ready'
        );
        const badge = screen.getByTestId('narrative-open-state');

        expect(badge.textContent).toBe('not started yet');
        expect(badge.getAttribute('data-tone')).toBe('ready');
        // THE STATEMENT IS THE CONTRACT'S, and B4-C1 (2026-12-02) replaced its phase-coupled arms. The old copy said
        // a Start signed Plotlines off and moved the loop's pointer into phase 3; a Start now mints one independent
        // instance from the chosen Seed and touches nothing else. B4-C2 removed the false claim C1 left behind — that
        // a start leaves Plotlines signed off — and the statement now says Plotlines is untouched in BOTH arms.
        const statement = screen.getByTestId('narrative-open-statement').textContent ?? '';

        expect(statement).toBe(
            'Opening Narrative starts an independent Narrative instance from the Seed you choose — any started phrase and one of its clean compiled versions, or a Seed you write. The prose loop writes the chapters from that Seed, each expanded into full prose beat for beat, and the Critic verifies every chapter against it — holding the beats in order, the guardrails exactly, and the active-voice story format (L-25a, D-72). Starting Narrative leaves the Plotlines and every other phrase untouched: a Plotlines sign-off is your own act, never this press, and Plotlines keeps refining until you stop or sign it off. This instance opens on its own from the Seed you chose — it moves no loop pointer — and stays refinable until you stop or sign it off. You can start another instance at any time.'
        );
        // THE RETIRED CLAIMS ARE ABSENT: no sign-off of another phrase, no claim Plotlines is signed off, no global
        // pointer move, no "phase 3".
        expect(statement).not.toContain('The plotlines are signed off');
        expect(statement).not.toContain('plotlines are signed off');
        expect(statement).not.toContain('signs them off');
        expect(statement).not.toContain('moves the loop’s pointer');
        expect(statement).not.toContain('phase 3');
        // THE CONTROL, and the absence of every start verb on the card (B4): no `narrative-open`, no textarea, no
        // compiled body — the one press below only navigates.
        const button = screen.getByTestId('narrative-open-seed');

        expect(button.textContent).toBe('Choose a Seed and a clean version');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(button.getAttribute('title')).toBe(
            'Open Narrative’s Seed pane: choose any started phrase and one of its clean compiled versions, or write a Seed of your own.'
        );
        expect(screen.queryByTestId('narrative-open')).toBeNull();
        expect(container.querySelectorAll('textarea')).toHaveLength(0);

        fireEvent.click(button);

        expect(onOpenSeed).toHaveBeenCalledTimes(1);
        // The rail notice names the same surface for a new INSTANCE, so the card has one story about starting.
        expect(screen.getByTestId('narrative-open-rail').textContent).toBe(
            'Start a Narrative instance with the + beside Narrative in the Phrases rail: choose any started phrase and one of its clean compiled versions, or write a Seed of your own. Every start is independent — it stops and signs off nothing else.'
        );
    });

    it('names the missing navigation when the card has no way to open the Seed pane (U-16)', () => {
        render(<NarrativeOpenCard view={readyFrame()} />);
        const button = screen.getByTestId('narrative-open-seed');

        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'This pane was rendered without the rail’s navigation, so there is no Seed pane to open.'
        );
        // The rail notice is still printed: the + route exists even when this instance has no door.
        expect(screen.getByTestId('narrative-open-rail')).toBeTruthy();
        expect(screen.queryByTestId('narrative-open-refusal')).toBeNull();
    });

    it('waits on the Plotlines accept in the card’s state, while the Seed door stays open (L-7)', () => {
        const onOpenSeed = vi.fn();
        const { container } = render(<NarrativeOpenCard view={frame()} onOpenSeed={onOpenSeed} />);

        expect(container.querySelector('[data-testid="narrative-open-card"]')?.getAttribute('data-state')).toBe(
            'waiting'
        );
        // B4 — THE BADGE IS THE STARTED/UNSTARTED WORD ONLY: the wait lives in the card's `data-state` and the
        // statement's unsigned clause, not in a second state vocabulary on the badge.
        expect(screen.getByTestId('narrative-open-state').textContent).toBe('not started yet');
        expect(screen.getByTestId('narrative-open-state').getAttribute('data-tone')).toBe('ready');
        // THE UNSIGNED ARM (B4-C1, corrected by B4-C2): the Start leaves Plotlines untouched and signs nothing off.
        const statement = screen.getByTestId('narrative-open-statement').textContent ?? '';

        expect(statement).toContain(
            'Starting Narrative leaves the Plotlines and every other phrase untouched: this Start signs nothing off, stops nothing, pauses nothing and kills no runs, and Plotlines keeps refining until you stop or sign it off.'
        );
        expect(statement).not.toContain('The plotlines are signed off');
        expect(statement).not.toContain('plotlines are signed off');
        expect(statement).not.toContain('signs them off in its own act');
        expect(statement).not.toContain('moves the loop’s pointer');
        expect(statement).not.toContain('phase 3');
        // THE DOOR IS NOT GATED HERE. The Seed pane owns the source/version rules, and the route still refuses the
        // composed arm on an unsigned book; the card states the wait rather than removing the way to the surface.
        expect(screen.getByTestId('narrative-open-seed').hasAttribute('disabled')).toBe(false);
        expect(screen.queryByTestId('narrative-open-refusal')).toBeNull();
    });

    // S2 (2026-11-29) — THE CARD ON AN OPEN PHRASE POINTS AT THE NEXT INSTANCE, NOT A DEAD BUTTON. A kind is a family
    // now ("Narrative 1, Narrative 2"), so the + below starts the next instance from a chosen clean version. What the
    // card must NOT do is print a bare "Open Narrative" over a phrase that is open - the Author would read a re-open
    // of the same phrase, and D-72 says a copied Seed never moves. So the state word, the title and the notice all say
    // "another one", and no refusal line renders at all.
    it('says the phrase is open and points at the + for ANOTHER instance (S2 / D-72)', () => {
        render(<NarrativeOpenCard view={startedFrame()} onOpenSeed={vi.fn()} />);

        expect(screen.getByTestId('narrative-open-card').getAttribute('data-state')).toBe('started');
        expect(screen.getByTestId('narrative-open-state').textContent).toBe('open — start another');
        expect(screen.getByTestId('narrative-open-seed').hasAttribute('disabled')).toBe(false);
        expect(screen.queryByTestId('narrative-open-refusal')).toBeNull();
        expect(screen.getByTestId('narrative-open-another').textContent).toBe(
            'Narrative is open on this Story already. The rail’s + starts a SECOND Narrative instance beside it; the one that is open keeps its own Seed and its chapter entries (D-72).'
        );
        // The door names the same choice as the +: any started phrase and one of its clean compiled versions.
        expect(screen.getByTestId('narrative-open-rail').textContent).toContain(
            'choose any started phrase and one of its clean compiled versions'
        );
    });
});

describe('NarrativePhrasePane — the overview answers the three read questions before it answers any other', () => {
    it('shows ONLY the card while the phrase is not started, because the entries do not exist yet', () => {
        const { container } = render(
            <NarrativeOverviewPane view={paneView(readyFrame())} actions={fixtureActions().actions} />
        );

        expect(screen.getByTestId('narrative-open-card')).toBeTruthy();
        expect(container.querySelector('[data-testid="narrative-group-rows"]')).toBeNull();
        expect(container.textContent).not.toContain('chapters written');
    });

    it("names the classic lane instead of listing zero chapters (T3's pin #4)", () => {
        const classic = frame({ story: { plotlines_locked: true } });
        const { container } = render(
            <NarrativeOverviewPane view={paneView(classic)} actions={fixtureActions().actions} />
        );

        expect(screen.getByTestId('narrative-overview-legacy')).toBeTruthy();
        expect(screen.getByTestId('narrative-overview-legacy').textContent).toContain(NARRATIVE_SURFACE.legacyLine);
        // And it does NOT offer the verb the server would refuse for this book.
        expect(container.querySelector('[data-testid="narrative-open-card"]')).toBeNull();
    });

    it('separates "the prose is on its way" from "the read failed" from "there are no chapters" (U6, R-T2/F2)', () => {
        // IN FLIGHT: the phrase row exists, the read has not, and there is no failure sentence to print.
        const pending = frame({ started: { narrative: true } });

        render(<NarrativeOverviewPane view={paneView(pending)} actions={fixtureActions().actions} />);
        // B4-C2 — the line names "the Seed this Narrative copied", not a Plotlines seed: a Narrative may be seeded
        // from any started phrase or the Author's own text, and the entry list is not a Plotlines fact.
        expect(screen.getByTestId('narrative-overview-pending').textContent).toContain(
            'This Narrative phrase is written as one chapter entry per chapter the Seed this Narrative copied declares. The prose arrives with the phrase read.'
        );
        expect(screen.getByTestId('narrative-overview-pending').textContent).not.toContain('Plotlines seed');

        // FAILED: the store's cached sentence, verbatim, plus the notice that says the chapters exist anyway.
        const failed = frame({
            started: { narrative: true },
            narrativeDetailError: 'fetch failed: 503 — the phrase read timed out'
        });

        const failedPane = render(<NarrativeOverviewPane view={paneView(failed)} actions={fixtureActions().actions} />);

        expect(screen.getByTestId('narrative-overview-error')).toBeTruthy();
        expect(screen.getByTestId('narrative-read-error').textContent).toContain(
            'The Narrative chapter rows could not be read:'
        );
        expect(screen.getByTestId('narrative-read-error').textContent).toContain(
            'fetch failed: 503 — the phrase read timed out'
        );
        expect(failedPane.container.textContent).toContain(
            'This Story started its Narrative phrase on the chapter-prose pipeline, so its chapters exist — the read that lists their state failed.'
        );
    });

    it("lists the chapters through the shared rows, under the surface's own ids, and names the queue", () => {
        const selections: Array<{ panel: string; ref?: string }> = [];
        // Chapter 3 has never been written (`revision: 0`, the loop's own line), and the phrase's review block says so
        // too — the badge below prints the SERVER's count, so a frame where the two disagree is a wire bug, not a
        // pane bug, and the fixture keeps them consistent rather than hiding the question.
        const unwritten = NARRATIVE.groups.map((entry) =>
            entry.id === 'entry-narrative_chapter_3' ? { ...entry, revision: 0 } : entry
        );

        const { container } = render(
            <NarrativeOverviewPane
                view={paneView(startedFrame({ groups: unwritten, review: { ...NARRATIVE.review, written_groups: 2 } }))}
                actions={fixtureActions().actions}
                onSelect={(next) => selections.push(next)}
            />
        );

        expect(screen.getByTestId('narrative-overview')).toBeTruthy();
        // B4-C2 — THE OVERVIEW'S PROVENANCE SENTENCE NAMES THE COPIED SEED. The chapters are one entry per chapter
        // that Seed declares, each one a chapter contract from it; only a Plotlines-seeded Narrative could claim the
        // Plotlines seed / Plotlines contracts, and this phrase may be seeded from any started phrase or custom text.
        expect(container.querySelector('.sv-pane-subtitle')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'The chapters below are the Narrative surface: one entry per chapter the Seed this Narrative copied declares, each one a chapter contract from that Seed expanded BEAT FOR BEAT in active voice and story format, verified by the Critic against that whole Seed for consistency and contradiction, and scored by the Reader like every phrase before it. Each chapter is its own pane in the rail: its revisions, its findings, its marks and its lock live there.'
        );
        // THE SERVER'S OWN COUNT, not a count this pane took off the rows.
        expect(screen.getByTestId('narrative-written').textContent).toBe('2 of 3 chapters written');
        expect(
            Array.from(document.querySelectorAll('[data-testid^="narrative-entry-chapter_"]')).map((row) =>
                row.getAttribute('data-testid')
            )
        ).toEqual(['narrative-entry-chapter_1', 'narrative-entry-chapter_2', 'narrative-entry-chapter_3']);
        // R1's queue sentence: `revision: 0` is the loop's own "never written" line, and the rows are named.
        expect(screen.getByTestId('narrative-unwritten').textContent).toBe(
            '1 of 3 chapters have no prose yet: Chapter 3 — The Salt Road.'
        );

        // A row click navigates by the PREFIXED ref — the address the pane and the rail both resolve. THE ROW IS THE
        // PANE (R-T2/F4), so the clickable control is the row's own button, not the list item around it.
        fireEvent.click(screen.getByTestId('narrative-entry-chapter_2').querySelector('button') as HTMLButtonElement);

        expect(selections).toEqual([{ panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') }]);
    });

    it('says the Seed declared no chapters, when the phrase started with an empty entry set', () => {
        render(
            <NarrativeOverviewPane view={paneView(startedFrame({ groups: [] }))} actions={fixtureActions().actions} />
        );

        expect(screen.getByTestId('narrative-empty').textContent).toBe(
            'No chapter entries yet — the Narrative phrase copied its Seed, and that Seed declared no chapters to expand.'
        );
        expect(screen.queryByTestId('narrative-unwritten')).toBeNull();
    });
});

describe('NarrativePhrasePane — one chapter, and the ONE write its Author has', () => {
    /**
     * The entry pane for chapter 2, addressed the way the rail addresses it.
     *
     * `calls` is the recording harness's log, and it is meaningful only when the caller let the pane run on the
     * harness's own actions (the refusal cases pass a partial `actions` precisely to have NO verb to record).
     */
    function entryPane(view: StoryViewData = startedFrame(), actions?: StoryActions) {
        const harness = fixtureActions();
        const bound = actions ?? harness.actions;
        const rendered = render(
            <NarrativeEntryPane
                view={paneView(view)}
                actions={bound}
                selection={{ panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') }}
            />
        );

        return { ...rendered, calls: harness.calls, actions: bound };
    }

    it("renders the chapter through the phrase's own pane id, with the prose as prose and no contract editor", () => {
        const { container } = entryPane();

        expect(screen.getByTestId('narrative-pane-chapter_2')).toBeTruthy();
        // R2 / U3 — the fixture's chapter is on Revision 2 with a real `previous_content`, so the reading copy is the
        // LABELLED WORD DIFF: deletions struck, additions added, and the label naming which revision it reads against
        // (U-18: the diff is prose, not a patch viewer). Both sides' words are on the page.
        expect(screen.getByTestId('group-diff-from').textContent).toBe(' · diff against Revision 1');
        const diff = screen.getByTestId('group-content');

        expect(diff.textContent).toContain('The smuggler paid the tide in advance, which was the first mistake.');
        expect(diff.textContent).toContain('quay and had not blinked while doing it.');
        expect(diff.querySelectorAll('del').length).toBeGreaterThan(0);
        expect(diff.querySelectorAll('ins').length).toBeGreaterThan(0);
        // NO CONTRACT EDITOR ON A PROSE ENTRY: the beats are Phrase ②'s artifact, so there is nothing here to decode
        // into ordered rows, and a second contract editor would renegotiate a contract this phrase only expands.
        expect(screen.queryByTestId('group-plotpoints-fields')).toBeNull();
        expect(screen.queryByTestId('group-beat-label')).toBeNull();
        expect(screen.queryByTestId('group-guardrail-label')).toBeNull();
        expect(container.textContent).not.toContain('Beats: *');
    });

    it('renders a first revision as MARKDOWN, not as `##` source, when there is nothing to diff against (T2)', () => {
        // The other branch of the same rule: `previous_content` is `''` at Revision 1, so the whole text is the
        // reading copy — and a chapter of prose read as its Markdown source is the defect T2/AC3 removed.
        const firstDraft = startedFrame({
            groups: NARRATIVE.groups.map((entry) =>
                entry.id === 'entry-narrative_chapter_2'
                    ? {
                          ...entry,
                          revision: 1,
                          previous_content: '',
                          content: '## The Tide Ledger\n\nThe ledger opened, and the debt spoke in her own voice.'
                      }
                    : entry
            )
        });

        entryPane(firstDraft);

        expect(screen.queryByTestId('group-diff-from')).toBeNull();
        const content = screen.getByTestId('group-content');

        expect(content.querySelector('h2')?.textContent).toBe('The Tide Ledger');
        expect(content.querySelector('p')?.textContent).toBe('The ledger opened, and the debt spoke in her own voice.');
        expect(content.textContent).not.toContain('##');
    });

    it('starts the editor EMPTY and refuses an empty write (R-T2/F6, R2)', () => {
        const { container } = entryPane();
        const field = screen.getByLabelText('Rewrite Chapter 2 — The Salt Road') as HTMLTextAreaElement;

        // The reading copy is already on screen; pre-filling the textarea would read the chapter twice to a screen
        // reader, and the diff the Author is aiming at would be buried in their own copy.
        expect(field.value).toBe('');
        expect(container.querySelectorAll('textarea')).toHaveLength(1);

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.textContent).toBe('Revise this chapter');
        expect(submit.hasAttribute('disabled')).toBe(true);
        expect(submit.getAttribute('title')).toBe(NARRATIVE_SURFACE.emptyWriteLine);
    });

    it('sends the prose through the generic group verb, with a body that carries the text and nothing invented', () => {
        const { calls } = entryPane();

        fireEvent.change(screen.getByLabelText('Rewrite Chapter 2 — The Salt Road'), {
            target: { value: 'The ledger opened, and the debt spoke in her own voice.' }
        });

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.textContent).toBe('Send this text');
        expect(submit.hasAttribute('disabled')).toBe(false);
        expect(submit.getAttribute('title')).toBe('Send this text to the chapter as a new revision (R2).');

        fireEvent.click(submit);

        // THE ADDRESS AND THE BODY, exactly: the UUID the rail carries, and `{content}` — the shape the group revise
        // route takes. No `plotpoints` key: this is prose, not a contract.
        expect(calls.revisePhraseGroup).toEqual([
            ['s1', 'entry-narrative_chapter_2', { content: 'The ledger opened, and the debt spoke in her own voice.' }]
        ]);
        expect(calls.revisePhraseEntry).toBeUndefined();
    });

    it('adds the note key only when the Author wrote one', () => {
        const { calls } = entryPane();

        fireEvent.change(screen.getByLabelText('Rewrite Chapter 2 — The Salt Road'), { target: { value: ' colder ' } });
        fireEvent.click(screen.getByTestId('group-revise-submit'));

        expect(calls.revisePhraseGroup).toEqual([['s1', 'entry-narrative_chapter_2', { content: ' colder ' }]]);

        fireEvent.change(screen.getByLabelText('Rewrite Chapter 2 — The Salt Road'), { target: { value: 'colder' } });
        fireEvent.change(screen.getByLabelText('Note for the Editor'), {
            target: { value: 'the middle loses the guardrail' }
        });
        fireEvent.click(screen.getByTestId('group-revise-submit'));

        expect(calls.revisePhraseGroup).toEqual([
            ['s1', 'entry-narrative_chapter_2', { content: ' colder ' }],
            ['s1', 'entry-narrative_chapter_2', { content: 'colder', note: 'the middle loses the guardrail' }]
        ]);
    });

    it('refuses the write on a LOCKED chapter, naming the lock rather than a busy flag (R1)', () => {
        entryPane(
            startedFrame({
                groups: NARRATIVE.groups.map((entry) =>
                    entry.id === 'entry-narrative_chapter_2'
                        ? {
                              ...entry,
                              locked: true,
                              locked_revision: 2,
                              locked_by: 'author' as const,
                              locked_at: '2026-11-11T09:00:00.000Z'
                          }
                        : entry
                )
            })
        );

        expect(screen.getByTestId('group-revise-locked').textContent).toBe(
            'Locked content is settled and cannot be revised (R1). Unlock Chapter 2 — The Salt Road to write the next revision.'
        );
        expect((screen.getByLabelText('Rewrite Chapter 2 — The Salt Road') as HTMLTextAreaElement).disabled).toBe(true);

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.hasAttribute('disabled')).toBe(true);
        // THE REASON IS THE LOCK, checked before the busy flag: an author told to wait for a Writer who was never
        // busy would wait for a flag that was never the blocker.
        expect(submit.getAttribute('title')).toBe(
            'Chapter 2 — The Salt Road is locked in — locked content is settled and cannot be revised (R1). Unlock it first to write a new revision.'
        );
    });

    it("refuses the write while the Writer holds the chapter, with the route's own refusal (R4)", () => {
        entryPane(
            startedFrame({
                groups: NARRATIVE.groups.map((entry) =>
                    entry.id === 'entry-narrative_chapter_2' ? { ...entry, writer_busy: true } : entry
                )
            })
        );

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.hasAttribute('disabled')).toBe(true);
        expect(submit.getAttribute('title')).toBe(
            'The Writer is rewriting this chapter right now — the revise route refuses the write until it lands (R4).'
        );
        expect((screen.getByLabelText('Rewrite Chapter 2 — The Salt Road') as HTMLTextAreaElement).disabled).toBe(true);
    });

    it('says the chapter is gone, and offers the phrase again, when the ref names no live row', () => {
        const withoutTwo = frame({
            narrativeDetail: narrativeDetailView('s1', { groups: NARRATIVE.groups.slice(0, 1) }),
            started: { narrative: true }
        });

        render(
            <NarrativeEntryPane
                view={paneView(withoutTwo)}
                actions={fixtureActions().actions}
                selection={{ panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') }}
            />
        );

        expect(screen.getByTestId('narrative-pane-stale').textContent).toContain(NARRATIVE_SURFACE.staleLine);
        expect(screen.getByTestId('narrative-pane-stale').textContent).toContain(NARRATIVE_SURFACE.staleAction);
    });

    it("prints the surface's pending line while the prose read is in flight (B4-C2)", () => {
        // The entry pane is reachable on a started phrase whose read has not landed (the rail's `narrative-group:`
        // ref resolves before the read does), and it is the only Narrative surface that prints this line WITHOUT an
        // override — so this is where `NARRATIVE_SURFACE.pendingLine` reaches the Author.
        const { container } = render(
            <NarrativeEntryPane
                view={paneView(frame({ started: { narrative: true } }))}
                actions={fixtureActions().actions}
                selection={{ panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') }}
            />
        );

        expect(screen.getByTestId('narrative-pane-pending')).toBeTruthy();
        expect(container.textContent).toBe(
            'This Narrative phrase is written as one chapter entry per chapter the Seed this Narrative copied declares. Their prose arrives with the phrase read.'
        );
        expect(container.textContent).not.toContain('Plotlines seed');
    });

    it('names the missing shell verb rather than a dead editor, when the shell binds no revise route', () => {
        entryPane(startedFrame(), { revisePhraseGroup: undefined } as StoryActions);

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.hasAttribute('disabled')).toBe(true);
        expect(submit.getAttribute('title')).toBe('The chapter revise route is not available in this shell.');
    });
});
