// T6 (2026-11-28) — PHRASE ③'s own surface: the card that opens the phrase, the chapter-prose overview, and ONE
// chapter's prose write.
//
// WHY THIS FILE EXISTS BESIDE the shared `PhraseEntries` suite: the rows, the badges, the locks and the finding chips
// are the SHARED components driven by `NARRATIVE_SURFACE`, and `SummaryGroupPane.*`/`PlotlinesPhrasePane.test.tsx`
// already pin them per surface. What only Phrase ③ owns, and what breaks if it drifts, is:
//   1. the Open card's FOUR frames, and the compiled-arm-only verb — the one press whose body has no text field
//      because the route has no custom arm (T3's pin #5);
//   2. the refusal copy per frame, including the classic-lane sentence that says NO verb is owed (T3's pin #4) — a
//      shut control with no sentence is the U-16 defect, and a classic book offered a verb is a promise the server
//      refuses;
//   3. the surface's own id namespace (`narrative-*`) — the ids the rail, the store's cache and the pane share;
//   4. the ONE hand write this phrase has: chapter PROSE through the generic group verb, with no contract editor
//      beside it (the beats are Phrase ②'s artifact), the reading copy rendered and the editor starting EMPTY
//      (R-T2/F6).
import { describe, expect, it } from 'vitest';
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
    it("offers the compiled-arm verb on the one frame the handoff did not cover, and sends only `{source:'compiled'}`", () => {
        const harness = fixtureActions();
        const { container } = render(<NarrativeOpenCard view={readyFrame()} actions={harness.actions} />);

        expect(container.querySelector('[data-testid="narrative-open-card"]')?.getAttribute('data-state')).toBe(
            'ready'
        );
        const badge = screen.getByTestId('narrative-open-state');

        expect(badge.textContent).toBe('ready to open');
        expect(badge.getAttribute('data-tone')).toBe('ready');
        // THE STATEMENT IS THE CONTRACT'S, and C5 (2026-11-29) moved its last clause. It used to end "there is no
        // brief of your own to type: this phrase has the compiled arm only", which the route no longer backs
        // (`routes.ts` S3 takes `custom`/`phrase` on a derived kind); the sentence now names THIS press's Seed and
        // points at the other two arms, which live on the phrase's Seed row (`PhraseSeedPane`).
        expect(screen.getByTestId('narrative-open-statement').textContent).toBe(
            'Opening Narrative composes this phrase’s Seed out of its Plotlines sign-off — the accepted Summary that sign-off froze, then every chapter’s contract, in chapter order — and writes one chapter entry per chapter the contracts declare, each expanded into full prose beat for beat, so the Seed the prose is written from carries the Overview AND the contracts; the Critic verifies every chapter against that whole Seed, so the prose has to hold the beats in order, the guardrails exactly, and the active-voice story format (L-25a, D-72). The plotlines are signed off, so this press only opens the phrase and moves the loop’s pointer into phase 3. That composed Seed is the default, not the only Seed: the phrase’s Seed row offers the other two arms as well — start the phrase from another phrase’s text, or write a Seed of your own (S3).'
        );
        // THE CONTROL, and the absence of every paste arm Phrase ②'s card has (T3's pin #5): one press, one body.
        const button = screen.getByTestId('narrative-open');

        expect(button.textContent).toBe('Open Narrative from the Summary and contracts');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(button.getAttribute('title')).toBe(
            'Open Narrative from the Seed its Plotlines sign-off composes — the accepted Summary plus every chapter contract (L-25a / D-72).'
        );
        expect(container.querySelectorAll('textarea')).toHaveLength(0);
        expect(screen.queryByTestId('narrative-open-refusal')).toBeNull();

        fireEvent.click(button);

        // THE ARGUMENTS, not a boolean: the phrase key, and a body with ONE key. A `text` field here would be the
        // desk inventing an arm the route refuses.
        expect(harness.calls.startPhrase).toEqual([['s1', 'narrative', { source: 'compiled' }]]);
    });

    it('names the missing shell verb when the start route is not bound (U-16)', () => {
        const { container } = render(
            <NarrativeOpenCard view={readyFrame()} actions={{ ...fixtureActions().actions, startPhrase: undefined }} />
        );
        const button = screen.getByTestId('narrative-open');

        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'The phrase start route is not available in this shell, so Narrative cannot be opened from here.'
        );
        // The sentence is PRINTED, not only parked in a tooltip: the wait is above the card, and a grey rectangle
        // does not tell the Author which wait this is.
        expect(screen.getByTestId('narrative-open-refusal').textContent).toBe(
            'The phrase start route is not available in this shell, so Narrative cannot be opened from here.'
        );
        expect(container.querySelector('[data-testid="narrative-open-card"]')?.getAttribute('data-state')).toBe(
            'ready'
        );
    });

    it('waits on the Plotlines accept, and says which artifact has to exist first (L-7)', () => {
        const { container } = render(<NarrativeOpenCard view={frame()} actions={fixtureActions().actions} />);

        expect(container.querySelector('[data-testid="narrative-open-card"]')?.getAttribute('data-state')).toBe(
            'waiting'
        );
        expect(screen.getByTestId('narrative-open-state').textContent).toBe('waiting on the Plotlines');
        expect(screen.getByTestId('narrative-open-state').getAttribute('data-tone')).toBe('pending');
        expect(screen.getByTestId('narrative-open').hasAttribute('disabled')).toBe(true);
        expect(screen.getByTestId('narrative-open-refusal').textContent).toBe(
            'Accept the final Plotlines first: opening Narrative composes its Seed out of the accepted Summary and the chapter contracts that sign-off leaves behind, so there is nothing to hand over until the plotlines are signed off (L-7).'
        );
        // THE UNSIGN-OFF CLAUSE rides the statement too (T1 / R-T1b): this press would sign the phase below it.
        expect(screen.getByTestId('narrative-open-statement').textContent).toContain(
            'The plotlines are not signed off yet, so this press signs them off in its own act as well'
        );
    });

    // S2 (2026-11-29) — THE OPEN CARD ON AN OPEN PHRASE IS A SPAWN, NOT A DEAD BUTTON. A kind is a family now
    // ("Narrative 1, Narrative 2"), so the press below is live and creates the next instance from the same Plotlines
    // sign-off. What the card must NOT do is print a bare "Open Narrative" over a phrase that is open - the Author
    // would read a re-open of the same phrase, and D-72 says a copied Seed never moves. So the state word, the
    // title and the notice all say "another one", and no refusal line renders at all.
    it('offers the verb on an open phrase and says it starts ANOTHER Narrative phrase (S2 / D-72)', () => {
        render(<NarrativeOpenCard view={startedFrame()} actions={fixtureActions().actions} />);

        expect(screen.getByTestId('narrative-open-card').getAttribute('data-state')).toBe('started');
        expect(screen.getByTestId('narrative-open-state').textContent).toBe('open — start another');
        expect(screen.getByTestId('narrative-open').hasAttribute('disabled')).toBe(false);
        expect(screen.getByTestId('narrative-open').getAttribute('title')).toContain(
            'Open ANOTHER Narrative phrase from the Seed its Plotlines sign-off composes'
        );
        expect(screen.queryByTestId('narrative-open-refusal')).toBeNull();
        expect(screen.getByTestId('narrative-open-another').textContent).toContain(
            'This press starts a SECOND Narrative phrase beside it'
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
        expect(screen.getByTestId('narrative-overview-pending').textContent).toContain(
            'This Narrative phrase is written as one chapter entry per chapter of the Plotlines seed. The prose arrives with the phrase read.'
        );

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

        render(
            <NarrativeOverviewPane
                view={paneView(startedFrame({ groups: unwritten, review: { ...NARRATIVE.review, written_groups: 2 } }))}
                actions={fixtureActions().actions}
                onSelect={(next) => selections.push(next)}
            />
        );

        expect(screen.getByTestId('narrative-overview')).toBeTruthy();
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

    it('names the missing shell verb rather than a dead editor, when the shell binds no revise route', () => {
        entryPane(startedFrame(), { revisePhraseGroup: undefined } as StoryActions);

        const submit = screen.getByTestId('group-revise-submit');

        expect(submit.hasAttribute('disabled')).toBe(true);
        expect(submit.getAttribute('title')).toBe('The chapter revise route is not available in this shell.');
    });
});
