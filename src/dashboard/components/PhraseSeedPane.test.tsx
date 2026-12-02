// U-25 — the Seed row under Phrase ② shows THAT phrase's Seed.
//
// The Author's words this suite exists for: "The Seed (The Author's Idea) belongs to the Phrase 1 … Phrase 2 have
// different seed (which is really the compiled version of Phrase 1 used as seed, but Author can paste his own seed
// in). Each Phrase are discrete, separate from each other". The desk used to answer a Seed question with `story.idea`
// for every phrase, so a Seed row under Phrase ② printed the Author's idea and read as if that were the phrase's
// own text. Three things have to hold, and each is pinned against the wire's fields rather than a paraphrase:
//
//   1. THE TEXT IS THE PHRASE'S OWN — with R3 the read carries the WHOLE copy as `phraseDetail.seed`
//      (`api.ts:PhraseDetailView`), never `story.idea`, and the pane proves it by following a changed Seed while
//      `story.idea` stands still; the 400-character `seed_head` is the fallback for a read without the new key;
//   2. THE START CHOICE IS HERE while the phrase has no copied text — the compiled Phrase ① Overview, or the
//      Author's paste — and each arm sends exactly one source (`routes.ts:PhraseStartBody` refuses both keys);
//   3. A STARTED PHRASE IS READ-ONLY, because D-72 makes the copied Seed the text every chapter entry, revision
//      and claim key is written against; the pane states the rule instead of showing a button the route 409s.
//
// Copy is asserted as the literals the component prints, and the two refusal sentences come from the contract
// module's helpers — the same call the pane makes — so a copy edit lands in one place and this suite says so.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PhraseSeedPane } from './PhraseSeedPane';
import {
    customSeedRefusal,
    phraseInstanceStarted
} from './story-contract';
import { ALL_STORY_PHRASES, phraseInstanceSpec } from './story-nav';
import {
    SEED_IDEA,
    fixtureActions,
    fixturePhrase,
    fixturePhraseInstances,
    fixtureStory,
    fixtureView
} from '../testing/story-fixtures';
import { PHRASE_INSTANCE_ROWS } from '../testing/product-values';
import { phraseDetailView } from '../testing/shell-fakes';
import type { PhraseDetailView, PhraseInstanceRow, PhraseView } from '../api';
import type { StoryPhraseSpec } from './story-nav';
import type { StorySeedActions, StoryViewData } from './story-contract';

/** The phrase this pane is built for: the one the platform starts from a copied Seed. */
const PHRASE_TWO: StoryPhraseSpec = ALL_STORY_PHRASES[1]!;
/**
 * A phrase the desk has no start verb for, so its Seed row has nothing to read.
 *
 * T6 (2026-11-28) — NAMED BY KEY, NOT BY POSITION. This row used to be `ALL_STORY_PHRASES[2]`, which was the third
 * phrase before Phrase ③ existed; the rail's third row is now `narrative`, and that phrase DOES have a copied Seed
 * (its Start copies whichever Seed the Author chooses — a clean version of any started phrase or their own text —
 * and the desk reads that phrase's read). The phrase with no Start route of its own is the classic lane's `chapters`
 * row, and that is the absence this suite pins — so the lookup says the reason rather than betting on an index.
 */
const PHRASE_NO_SEED: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'chapters')!;

/**
 * The grouped book with the two projected facts the pane reads, set by the caller. `phraseDetail` is the Phrase ②
 * read its own — `summary_compiled` and `phrase_started` are the two flags the route's own refusals are computed
 * from, so a control here can never disagree with the 409 it is aiming at.
 */
function seedView(
    over: {
        compiled?: boolean;
        started?: boolean;
        detail?: PhraseDetailView | null;
        error?: string;
        /** R6 — the Summary read this pane compares its copied Seed against; the fixture's is `pending`.
         * `null` is the OTHER absent: the read has not landed, which is not the same claim as `pending`. */
        phrase?: PhraseView | null;
        /** SEED PICKER (2026-12-01) — the rail's rows, when a case is about the visible source select. Absent keeps
         * the fixture's own frame, which carries no instance list. */
        instances?: PhraseInstanceRow[];
    } = {}
): StoryViewData {
    // `phrase: null` is the read NOT having landed; anything else (including `undefined`, i.e. the caller
    // asking for nothing) is the fixture's own pending book.
    const view = fixtureView({
        ...(over.phrase === null ? {} : { phrase: over.phrase ?? fixturePhrase() }),
        // B4 — a STARTED kind's receipt needs the row it is about. `started:true` supplies the branched fixture unless
        // the case names its own rows; the pane derives `started` from that ROW now, never from the kind flag alone.
        ...(over.instances === undefined
            ? over.started === true
                ? { phraseInstances: fixturePhraseInstances() }
                : {}
            : { phraseInstances: over.instances })
    });

    if (over.phrase === null) {
        return {
            ...view,
            phrase: null,
            plotlines_mode: 'groups' as const,
            phrase_started: { summary: true, plotlines: over.started === true },
            summary_compiled: over.compiled === true,
            ...(over.detail === undefined ? {} : { phraseDetail: over.detail })
        };
    }

    return {
        ...view,
        plotlines_mode: 'groups',
        phrase_started: { summary: true, plotlines: over.started === true },
        summary_compiled: over.compiled === true,
        ...(over.detail === undefined ? {} : { phraseDetail: over.detail }),
        // A failed read is `phraseDetail: null` plus this field (`state.ts`), and the pane prints the server's
        // sentence from it — the two travel together, so the helper sets them together.
        ...(over.error === undefined ? {} : { phraseDetailError: over.error })
    };
}

/**
 * R6 — a Phrase ① read in the state the Summary tab branches on, with the Overview text the tab would print.
 * `ready` prints `reviewed.overview` and `chosen` prints `chosen.overview` (`story-contract.ts:reviewedSummaryText`),
 * which is the text the pane compares the copied Seed against, so the fixture sets the field that decides it.
 */
function summaryRead(state: 'ready' | 'chosen', overview: string) {
    const base = fixturePhrase();

    return fixturePhrase({
        overview,
        reviewed: {
            ...base.reviewed,
            state,
            complete: state === 'ready',
            overview: state === 'ready' ? overview : '',
            chosen:
                state === 'chosen'
                    ? { vector: {}, vector_hash: 'vh-chosen', at: '2026-11-26T12:00:00.000Z', overview, scores: {} }
                    : base.reviewed.chosen
        }
    });
}

/**
 * Mounts the pane for one phrase, returning the recording action stub the click assertions read.
 *
 * T5 / T7 C2 — THE `phrase` ARGUMENT IS THE WHOLE NAMING QUESTION. The pane prints no word of its own about the
 * phrase: the heading, the sentences and the downstream line all read the spec it is handed, which since C2
 * is "the trimmed per-instance label, else the phrase ID". The default below is therefore a KIND spec (`ALL_STORY_PHRASES`),
 * so every case that does not pass one is pinning the UNNAMED arm (`plotlines`, `chapters`); the instance arm — an
 * instance the Author named, arriving as `phraseInstanceSpec(row)` from `StoryView`'s selection — is pinned beside it.
 */
function mount(
    view: StoryViewData,
    phrase: StoryPhraseSpec = PHRASE_TWO,
    withActions = true,
    // SEED-ONE-PRESS (2026-11-30) — the composed verb's ANSWER, which is what decides the Author's draft. `null` is
    // the desk's refusal (`state.ts:mutate`), anything else is a write whose rows arrive with the refresh.
    submit?: (storyId: string, phraseKey: string, body: unknown) => Promise<unknown> | unknown
) {
    const { actions: fixture, calls } = fixtureActions();
    // SEED PICKER (2026-12-01) — the pane's widened verb. It is recorded into the same `calls` map so a case can
    // assert the exact `(storyId, key, rowId)` the select produced; the default answer is one fixed text, and the
    // suite that owns the read's own states (`PhraseSeedPane.instances.test.tsx`) overrides it.
    const actions: StorySeedActions = {
        ...fixture,
        loadPhraseSeedText: (storyId: string, phraseKey: string, phraseId: string) => {
            (calls.loadPhraseSeedText ??= []).push([storyId, phraseKey, phraseId]);

            return PICKED_TEXT;
        }
    };

    if (submit !== undefined) actions.submitPhraseSeed = submit;

    // B4 — A KIND SPEC OF A STARTED KIND RESOLVES TO ITS ROW. The old pane read `phrase_started.<key>` and printed a
    // receipt for the KIND; the new rule is row-derived. These cases provide the started row through `seedView`, so
    // the default kind spec is upgraded to that row's instance spec here — while a case that passes `{panel}` with no
    // started row (the "kind placeholder stays startable" case) keeps the kind spec and gets the live start form.
    const row =
        phrase.id === undefined && view.phrase_started?.[phrase.key] === true
            ? (view.phraseInstances ?? []).find(
                  (candidate) => candidate.key === phrase.key && phraseInstanceStarted(candidate)
              )
            : undefined;
    const spec = row === undefined ? phrase : phraseInstanceSpec(row);

    const rendered = render(<PhraseSeedPane view={view} actions={withActions ? actions : {}} phrase={spec} />);

    return { ...rendered, actions, calls };
}

/** The text the picker's read answers with in this suite (the read's own states belong to the instances suite). */
const PICKED_TEXT = '## Premise\nThe compiled Overview of Summary 1.';

describe('PhraseSeedPane — a started phrase’s Seed is its own text, read-only (U-25 / D-72)', () => {
    // T5 / T7 C2 — THE LABELED ARM, MOUNTED. The review's defect was that a labeled instance reached this pane as a
    // KIND spec, so the rail could read `Summary 1` while the pane under it read `Plotlines`. `StoryView` now hands
    // the pane `story-nav.phraseSurfaceSpec`'s result — the row the selection addresses — so the test that matches
    // the desk is the one that hands the pane the row too: one label, printed in the heading, the accessible name and
    // the copied-Seed sentence, and no kind word anywhere on the pane.
    it('prints the label of the instance it was handed — heading and prose, one string (C2)', () => {
        const row = { ...PHRASE_INSTANCE_ROWS[1], label: 'the salt road' };
        const { container } = mount(
            seedView({ compiled: true, started: true, detail: phraseDetailView('s1') }),
            phraseInstanceSpec(row)
        );

        // THE HEADING AND THE ACCESSIBLE NAME — `story-nav.phraseSeedTitle`, the same call `selectionTitle` makes for
        // this selection, so the title bar cannot say something the heading does not.
        expect(container.querySelector('.sv-pane-title')?.textContent).toBe('the salt road · Seed');
        expect(screen.getByTestId('phrase-seed-pane').getAttribute('aria-label')).toBe('the salt road · Seed');
        // THE PROSE, with the label where the kind word used to sit.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            `the salt road started on its own Seed: these 71 characters, copied once at Start — the compiled Summary Overview, or the words you typed instead.`
        );
        // AND NO SECOND WORD FOR ONE ROW: the kind title is nowhere on this pane, because a pane and the rail row
        // above it that disagree about a phrase are two objects pretending to be one.
        expect(container.textContent).not.toContain('Plotlines');
    });

    it('names an UNLABELED instance by its phrase key, in the same two places (C2)', () => {
        // The projection's unlabeled state is `label: 'summary'` — the row's own id (`api.ts:PhraseInstanceRow.label`)
        // — and the rule has no exception for a pane: `plotlines · Seed` here is the same string the rail row prints.
        const row = { ...PHRASE_INSTANCE_ROWS[1], label: 'plotlines' };
        const { container } = mount(
            seedView({ compiled: true, started: true, detail: phraseDetailView('s1') }),
            phraseInstanceSpec(row)
        );

        expect(container.querySelector('.sv-pane-title')?.textContent).toBe('plotlines · Seed');
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            `plotlines started on its own Seed: these 71 characters, copied once at Start — the compiled Summary Overview, or the words you typed instead.`
        );
    });

    it('titles two instances of one kind by their OWN labels, never by the shared kind word (C2)', () => {
        // Both rows are `key: 'plotlines'` and neither label is the key, so a pane that resolved by kind could print
        // only one of them — the label is the identity here, and the pane prints whichever row it was handed.
        const first = mount(seedView({ compiled: true, started: true, detail: phraseDetailView('s1') }), phraseInstanceSpec({ ...PHRASE_INSTANCE_ROWS[1], label: 'salt road one' }));
        const second = mount(seedView({ compiled: true, started: true, detail: phraseDetailView('s1') }), phraseInstanceSpec({ ...PHRASE_INSTANCE_ROWS[2], label: 'salt road two' }));

        expect(first.container.querySelector('.sv-pane-title')?.textContent).toBe('salt road one · Seed');
        expect(second.container.querySelector('.sv-pane-title')?.textContent).toBe('salt road two · Seed');
    });


    it('prints the copied Seed the phrase read carries, and never the Author’s idea', () => {
        const { container } = mount(seedView({ compiled: true, started: true, detail: phraseDetailView('s1') }));

        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('started');
        // `seed_chars` is the wire's true length, printed beside the text so the number always describes the
        // whole copy — with R3 the read carries that copy (`PhraseDetailView.seed`), so the number and the block
        // below are the same bytes rather than a count of something off-screen.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            // The pinned sentence is byte-for-byte what `real-server-seed.test.tsx` and spec §18.13 pin (those
            // strings are outside this wave's scope); R3's honesty lives in the block below it, and `R6`'s
            // preview notice only prints for a read that carries the prefix and nothing more.
            // B4 — THE NAME IS THE ROW'S: the default spec is the `plotlines` KIND, and `mount` upgrades a started
            // kind to the fixture's own `ph_plotlines_1` row (`label: 'Plotlines 1'`), so the sentence prints that
            // label. The unlabeled arm is pinned above by passing the row itself.
            `Plotlines 1 started on its own Seed: these 71 characters, copied once at Start — the compiled Summary Overview, or the words you typed instead.`
        );
        expect(screen.getByTestId('phrase-seed-head').textContent).toBe(
            'A smuggler pays the tide to cross the salt road, and the road collects.'
        );
        // THE DEFECT THIS REQUIREMENT RETIRES, pinned as an absence: the Author's idea belongs to Phrase ①, and a
        // pane that printed it here is what made the Author say the Seed belonged to Phrase 1.
        expect(container.textContent).not.toContain(SEED_IDEA);
        // Read-only, so neither Start control exists: a live one would promise a write the route refuses (D-72).
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom')).toBeNull();
        // R4 (SEED-ONE-PRESS 2026-11-30) — the sentence is TRUE. The old one told the Author a new Seed meant a new
        // STORY, which the rail contradicts on this very row: every Start mints an INSTANCE of the kind, and D-72
        // guards one instance's copied text. So the pane names the rule and the way forward in the same breath.
        expect(screen.getByTestId('phrase-seed-oneway').textContent).toBe(
            `Read-only, and there is nothing here to re-seed it: this instance’s Seed is copied once at Start and never rewritten (D-72). A new Seed is a new INSTANCE — press the + in the Phrases heading — never a rewrite of this row and never a new Story.`
        );
    });

    it('follows the phrase read rather than the Story, with the same idea on the Story', () => {
        // Same book, two different copied Seeds: only the phrase read moved, so a pane reading `story.idea` would
        // render these two identically and this test would fail.
        // R3 — `seed` is the text the pane renders, so a test that moved only `seed_head` would now be watching
        // the fixture's standing default. Both fields move together, exactly as the read writes them.
        const first = phraseDetailView('s1', {
            seed: '## Premise\nA keeper starts lying to the sea, and the sea believes her.',
            seed_head: '## Premise\nA keeper starts lying to the sea, and the sea believes her.',
            seed_chars: 74
        });
        const second = phraseDetailView('s1', {
            seed: 'The archive burns at dawn, and the courier is already gone.',
            seed_head: 'The archive burns at dawn, and the courier is already gone.',
            seed_chars: 59
        });

        const firstView = mount(seedView({ compiled: true, started: true, detail: first }));
        expect(within(screen.getByTestId('phrase-seed-head')).getByRole('heading', { name: 'Premise' })).toBeTruthy();
        expect(screen.getByTestId('phrase-seed-chars').textContent).toContain('these 74 characters');
        // The copied Seed IS markdown (it is the compiled Overview's bytes), so it renders as structures.
        expect(within(screen.getByTestId('phrase-seed-head')).getByRole('paragraph').textContent).toBe(
            'A keeper starts lying to the sea, and the sea believes her.'
        );
        firstView.unmount();

        mount(seedView({ compiled: true, started: true, detail: second }));
        expect(screen.getByTestId('phrase-seed-head').textContent).toBe(
            'The archive burns at dawn, and the courier is already gone.'
        );
        expect(screen.getByTestId('phrase-seed-chars').textContent).toContain('these 59 characters');
    });

    it('says the read is on its way while the phrase has started and its text has not landed', () => {
        mount(seedView({ compiled: true, started: true }));

        // `phraseDetail === undefined` is "on its way", and it is NOT renderable as "no Seed": the pane prints the
        // projected fact alone, with no invented prefix. B4 — the row's own label, as above.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            `Plotlines 1 has started on this Story: its Seed is copied, and every chapter entry, revision and claim key is written against it (D-72).`
        );
        expect(screen.getByTestId('phrase-seed-pending').textContent).toBe('reading this phrase’s Seed…');
        expect(screen.queryByTestId('phrase-seed-head')).toBeNull();
    });

    it('answers a failed phrase read with the server’s own sentence', () => {
        // The store's failure shape: the read is `null` and its error string rides beside it, so the pane prints
        // the server's sentence rather than an empty Seed.
        mount(seedView({ compiled: true, started: true, detail: null, error: 'the phrase read answered 503' }));

        const line = screen.getByTestId('phrase-seed-error');
        expect(line.textContent).toBe('This phrase’s Seed is unread: the phrase read answered 503');
        // The raw failure rides the `title` so the Author can read it without opening the console.
        expect(line.getAttribute('title')).toBe('the phrase read answered 503');
        expect(screen.queryByTestId('phrase-seed-head')).toBeNull();
    });

    it('gives a phrase with no copied Seed on the wire the clean leaf: picker, field and one Start', () => {
        const { container } = mount(seedView({ compiled: true, started: true }), PHRASE_NO_SEED);

        // A phrase with no Start route has no copied Seed: the honest answer is the absence, and printing the
        // Author's idea in its place is the defect this requirement retires. T6 — this is the classic lane's
        // `chapters` row; the rail's ③ row (`narrative`) has a Seed now, and its pins are in
        // `StoryView.narrative.test.tsx`.
        // R2 (2026-12-02) — the old status chip and supply note are gone from the unstarted leaf. The four things the
        // Author asked for are the title, the picker (when the read is bound), the field and the Start.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-unavailable')).toBeNull();
        expect(container.textContent).not.toContain(SEED_IDEA);
        // No compiled arm and no origin details: this kind has no composed result of its own, and the primary leaf
        // no longer prints either.
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-origin')).toBeNull();
        // The live leaf is still the one field and its one Start.
        expect(screen.getByTestId('phrase-seed-custom-text')).toBeTruthy();
        expect(screen.getByTestId('phrase-seed-custom-submit').textContent).toBe('Start Chapters from this Seed');
    });
});

// ---------------------------------------------------------------------------
// R6 / AC4 — THE PREVIEW SAYS WHERE IT STOPS, AND THE COPY SAYS WHAT IT IS
//
// The Author's report was "it doesn't copy the complete compile Seed correctly" on a book whose Seed was
// complete: `seed_head` is a 400-character prefix by contract (`projections.ts:SEED_HEAD_CHARS`, D-76) and the
// pane rendered it with no boundary, so a 3,602-character copy looked truncated and its last word was cut in
// half. These pins are about the WINDOW, not about changing it: `seed_head`/`seed_chars` go out exactly as the
// OpenAPI contract and `phrase-start-routes.test.ts:513` (`seed_head.length === 400`) already pin them, and what
// changed is that the pane states the cut and names the text the cut stands for.
// ---------------------------------------------------------------------------

/** A prose block long enough to be a real compiled Overview, and the window the read would carry for it.
 * The 53-character unit is chosen so the 400-cut lands mid-WORD, which is the shape the Author read as an
 * incomplete copy (a cut after a space would hide the very thing this pin is about). */
const LONG_SEED = `## Premise\n${'The chart disagrees with the coast she drew herself. '.repeat(80)}`;
const SEED_HEAD_400 = LONG_SEED.slice(0, 400);

/** THE FALLBACK ARM'S READ (R3): a 400-character prefix with NO whole text on it, which is the only state left
 *  that prints the window notice, and the shape of a build that answers before `PhraseDetailView.seed` ships.
 *  `seed_source` is absent too, so the pins below stay about the comparison the desk can prove from the wire
 *  rather than the source field the row would answer with (`phrase-seed-provenance`, further down). */
function prefixRead(head: string, chars: number): PhraseDetailView {
    return phraseDetailView('s1', { seed: undefined, seed_source: undefined, seed_head: head, seed_chars: chars });
}

describe('PhraseSeedPane — a prefix-only read still says where it stops (R6 / AC4, R3’s fallback)', () => {
    it('names the window it shows and the residue the read does not carry', () => {
        // A mid-word cut, which is the shape the Author read as "an incomplete copy".
        expect(SEED_HEAD_400.length).toBe(400);
        expect(SEED_HEAD_400.endsWith(' ')).toBe(false);

        mount(
            seedView({
                compiled: true,
                started: true,
                detail: prefixRead(SEED_HEAD_400, LONG_SEED.length)
            })
        );

        const preview = screen.getByTestId('phrase-seed-preview');

        expect(preview.getAttribute('data-cut')).toBe('true');
        // R3 — the window is now the FALLBACK, and the line says which arm the Author is looking at: `data-whole`
        // is false precisely because the read carries no `seed` to render.
        expect(preview.getAttribute('data-whole')).toBe('false');
        expect(preview.textContent).toBe(
            `A preview, not the whole Seed: this read carries the first 400 of ${LONG_SEED.length} characters and stops mid-word (D-76). The other ${LONG_SEED.length - 400} characters are on the phrase’s row and are part of the Seed — the copy is ${LONG_SEED.length} characters long, and nothing about the preview shortens it.`
        );
        // AC4, the other half: the window itself is the wire's `seed_head`, unchanged — heading and all.
        expect(screen.getByTestId('phrase-seed-head').textContent).toContain('Premise');
    });

    it('says the whole Seed is on the read when the read carries the whole text (R3)', () => {
        const whole = 'A smuggler pays the tide to cross the salt road, and the road collects.';

        mount(seedView({ compiled: true, started: true, detail: phraseDetailView('s1', { seed: whole }) }));

        const preview = screen.getByTestId('phrase-seed-preview');

        expect(preview.getAttribute('data-cut')).toBe('false');
        expect(preview.getAttribute('data-whole')).toBe('true');
        expect(preview.textContent).toBe(
            `The whole Seed is on this read — all ${whole.length} characters, every section of it, with nothing cut off (D-76) — and it is read-only, exactly as it was copied (D-72).`
        );
    });

    it('names the accepted Summary as the text the copy is, when it is the Summary the rail shows (AC1 on the desk)', () => {
        // The recovered book's state, at fixture scale: the rail prints the reviewed Overview, and the copied Seed
        // is that same text — so the pane says so, in characters, rather than leaving the Author to diff two panes.
        mount(
            seedView({
                compiled: true,
                started: true,
                phrase: summaryRead('ready', LONG_SEED),
                detail: prefixRead(SEED_HEAD_400, LONG_SEED.length)
            })
        );

        const provenance = screen.getByTestId('phrase-seed-provenance');

        expect(provenance.getAttribute('data-match')).toBe('match');
        expect(provenance.textContent).toBe(
            `This Seed is the Summary this rail shows you today: the same ${LONG_SEED.length} characters, the reviewed Overview the crew stands behind (D-67, D-78). Accepting the Summary copies THAT text whole.`
        );
    });

    it('says out loud when the copy and today’s Summary differ, and that a differ is not a truncated copy', () => {
        // D-72's normal case: the Seed is a copy and the Summary kept moving under it. The pane names both
        // lengths and the rule, which is the "visible and explained" half of R6.
        const moved = `${LONG_SEED}\n\n## Ending\nending was rewritten after the Start.`;

        mount(
            seedView({
                compiled: true,
                started: true,
                phrase: summaryRead('chosen', moved),
                detail: prefixRead(SEED_HEAD_400, LONG_SEED.length)
            })
        );

        const provenance = screen.getByTestId('phrase-seed-provenance');

        expect(provenance.getAttribute('data-match')).toBe('differs');
        expect(provenance.textContent).toBe(
            `This Seed is ${LONG_SEED.length} characters; the Summary this rail shows today is ${moved.length}. They are different texts, and that is expected, not a truncated copy: a Seed is copied ONCE and never re-seeded (D-72), so a Summary that moved after the Start leaves this Seed where it was — and this read carries no source field, so it cannot tell that apart from a Seed you typed yourself (D-76).`
        );
    });

    it('prints no provenance claim at all while the Summary read has not landed', () => {
        // An absent Phrase ① read is a read in flight, not a book without a reviewed Summary (R-T2/F1's
        // distinction). Saying "this Story has no reviewed Summary to accept" over it would be exactly the
        // un-kept promise the pane's other absent states are written to avoid.
        mount(
            seedView({
                compiled: true,
                started: true,
                phrase: null,
                detail: prefixRead(SEED_HEAD_400, LONG_SEED.length)
            })
        );

        // The preview line is the phrase's own read, so it prints; the comparison against the Summary does not.
        expect(screen.getByTestId('phrase-seed-preview').getAttribute('data-cut')).toBe('true');
        expect(screen.queryByTestId('phrase-seed-provenance')).toBeNull();
    });

    it('names the composed Overview as the source when the book has no reviewed Summary to accept', () => {
        // The `pending` arm of `compiledSummaryOf`: the rail shows no Overview text at all, so what the Start
        // copied is the live composed Overview — the one difference the Summary tab never shows, and the pane
        // does. `fixturePhrase()` is already a pending book, so this is its live `overview`.
        const live = fixturePhrase();

        mount(
            seedView({
                compiled: true,
                started: true,
                phrase: live,
                detail: prefixRead(SEED_HEAD_400, LONG_SEED.length)
            })
        );

        const provenance = screen.getByTestId('phrase-seed-provenance');

        expect(provenance.getAttribute('data-match')).toBe('pending');
        expect(provenance.textContent).toBe(
            `This Seed is ${LONG_SEED.length} characters, and this Story has no reviewed Summary to accept: the rail shows no Overview text, so what the Start copied is the Overview the five groups held as they stood (D-78). Its ${live.overview.length} characters are the live composed Overview, which the Summary tab prints nowhere (D-67).`
        );
    });
});

// ---------------------------------------------------------------------------
// R3 / AC1 — THE WHOLE SEED ON SCREEN, NOT THE FIRST 400 CHARACTERS OF IT
//
// The requirement in the Author's own words: the Seed pane has to show the complete text, because the report it is
// supposed to answer ("it doesn't copy the complete compile Seed correctly") was a five-section Seed whose last
// section the 400-character window never reached. These pins therefore put a Seed on the read that IS longer than
// the window, and require the section BEYOND the cut to be on screen — a pane still rendering `seed_head` passes
// every preview pin above and fails this one.
// ---------------------------------------------------------------------------

/** Five sections, blank-line separated (so markdown renders five headings), long enough that the read's own
 *  400-character prefix stops inside Theme and never reaches Ending. */
const WHOLE_SEED = [
    '## Premise',
    'A lighthouse keeper starts lying to the sea, and the sea believes her — which is how the town keeps its ships.',
    '## Promise',
    'The lie has to cost her something the ledger cannot hold, and the reader has to see the day it comes due.',
    '## Theme',
    'A promise kept by an institution is still a promise; the question is only who pays the interest when the ledger runs short.',
    '## Tone',
    'Salt, paperwork, and dry humour — the uncanny arrives as a line item, and nobody in the room calls it uncanny.',
    '## Ending',
    'THE LAST SECTION THE WINDOW NEVER REACHED: she signs the sea out of the ledger, and the town goes dark on schedule.'
].join('\n\n');

describe('PhraseSeedPane — the whole Seed is rendered, not the first 400 characters (R3 / AC1)', () => {
    it('shows every section of a Seed too long for the 400-character window', () => {
        // The shape of the report: the read's prefix ends mid-Theme, so a pane rendering the prefix cannot show
        // the Ending at all. Checked here rather than assumed, so the pin below is a proof and not a coincidence.
        expect(WHOLE_SEED.length).toBeGreaterThan(400);
        expect(WHOLE_SEED.slice(0, 400)).not.toContain('THE LAST SECTION');

        mount(
            seedView({
                compiled: true,
                started: true,
                detail: phraseDetailView('s1', {
                    seed: WHOLE_SEED,
                    seed_head: WHOLE_SEED.slice(0, 400),
                    seed_chars: WHOLE_SEED.length,
                    seed_source: 'compiled'
                })
            })
        );

        const head = screen.getByTestId('phrase-seed-head');

        // All five sections, as the markdown structures the Author reads.
        for (const section of ['Premise', 'Promise', 'Theme', 'Tone', 'Ending']) {
            expect(within(head).getByRole('heading', { name: section })).toBeTruthy();
        }
        // AC1, the exact half: the text beyond the cut is on screen, byte for byte, in order.
        const paragraphs = within(head).getAllByRole('paragraph');

        expect(paragraphs).toHaveLength(5);
        expect(paragraphs.map((p) => p.textContent)).toEqual([
            'A lighthouse keeper starts lying to the sea, and the sea believes her — which is how the town keeps its ships.',
            'The lie has to cost her something the ledger cannot hold, and the reader has to see the day it comes due.',
            'A promise kept by an institution is still a promise; the question is only who pays the interest when the ledger runs short.',
            'Salt, paperwork, and dry humour — the uncanny arrives as a line item, and nobody in the room calls it uncanny.',
            'THE LAST SECTION THE WINDOW NEVER REACHED: she signs the sea out of the ledger, and the town goes dark on schedule.'
        ]);
        // The wire's own length is the number on screen, and it describes the text the Author is looking at.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toContain(`these ${WHOLE_SEED.length} characters`);
        expect(screen.getByTestId('phrase-seed-preview').getAttribute('data-whole')).toBe('true');
        expect(screen.getByTestId('phrase-seed-preview').getAttribute('data-cut')).toBe('false');
    });

    it('names the source the row itself recorded, with no Summary read in the frame (R12)', () => {
        // `'custom'` is the Author's own press, `'compiled'` is the Overview Phrase ① wrote (`routes.ts:recordSeedSource`).
        // The field outranks the desk's inference, so the line prints even with the Phrase ① read absent — where the
        // inferred arm below prints nothing at all.
        const own = mount(
            seedView({
                compiled: true,
                started: true,
                phrase: null,
                detail: phraseDetailView('s1', { seed_source: 'custom' })
            })
        );

        expect(screen.getByTestId('phrase-seed-provenance').getAttribute('data-match')).toBe('custom');
        expect(screen.getByTestId('phrase-seed-provenance').textContent).toBe(
            'This Seed is your own text: you pressed Start on it, the phrase copied it whole, and nothing has rewritten it since (R12, D-72). Its 71 characters are the bytes every chapter entry, revision and claim key is written against.'
        );
        own.unmount();

        mount(
            seedView({
                compiled: true,
                started: true,
                phrase: null,
                detail: phraseDetailView('s1', { seed_source: 'compiled' })
            })
        );

        expect(screen.getByTestId('phrase-seed-provenance').getAttribute('data-match')).toBe('compiled');
        expect(screen.getByTestId('phrase-seed-provenance').textContent).toBe(
            "This Seed is the compiled Summary Overview, copied whole at the Start (R12, D-72): its 71 characters came from the crew's Summary, not from a brief you typed, and nothing has rewritten them since."
        );
    });
});

describe('PhraseSeedPane — an unstarted phrase is offered the clean Seed leaf (R2, U-25 / D-61)', () => {
    it('reduces the leaf to the title, the picker, the field and one Start (R2.1)', () => {
        const { container } = mount(seedView({ compiled: true, instances: fixturePhraseInstances() }));

        // R2.2 — THE STATUS CHIP AND ALL STATIC GUIDES ARE GONE FROM THE UNSTARTED FORM.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-guide')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-premise')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom-notice')).toBeNull();
        // The compiled arm and the origin details are gone; the dropdown replaces the arm (R2.2).
        expect(screen.queryByTestId('phrase-seed-alternatives')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-origin')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-head')).toBeNull();
        expect(container.textContent).not.toContain(SEED_IDEA);
        // THE TITLE still identifies the phrase.
        expect(container.querySelector('.sv-pane-title')?.textContent).toBe('plotlines · Seed');
        // THE DROPDOWN SITS ABOVE THE FIELD (R2.3), and it names itself for assistive tech instead of carrying the
        // retired visible label.
        const source = screen.getByTestId('phrase-seed-source');
        const field = screen.getByTestId('phrase-seed-custom-text');
        expect(source.getAttribute('aria-label')).toBe('Take the Seed from another phrase');
        expect(source.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
        expect(
            Array.from((source as HTMLSelectElement).querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent ?? ''
            ])
        ).toEqual([
            ['', 'Take the Seed from another phrase…'],
            ['ph_summary_1', 'Summary · Summary 1 — signed off'],
            ['ph_summary_2', 'Summary · Summary 2 — open'],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
        // THE FIELD keeps its own hint and placeholder, and the one Start follows it in DOM order.
        expect(field.getAttribute('placeholder')).toBe(
            'the chapter plan you want this phrase built from — e.g. six chapters, alternating timeline, no frame story'
        );
        expect(screen.getByTestId('phrase-seed-custom-submit').textContent).toBe(
            'Start Plotlines from this Seed'
        );
        expect(
            field.compareDocumentPosition(screen.getByTestId('phrase-seed-custom-submit')) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).not.toBe(0);
    });

    it('has no separate compiled press and no alternatives area — the picker replaces them (R2.2)', () => {
        const { calls } = mount(seedView({ compiled: true, instances: fixturePhraseInstances() }));

        // The compiled arm used to be the only way to copy a Seed without typing; the dropdown is that way now.
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-alternatives')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-origin')).toBeNull();
        expect(calls.startPhrase).toBeUndefined();
    });

    it('keeps the field open when the Summary is not compiled — the removed compiled arm cannot block it (AC6, R2.3)', () => {
        const view = seedView({ compiled: false });
        const { calls } = mount(view);

        // R2.2 — the compiled press and its refusal/notice are off this leaf entirely.
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom-notice')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();

        // R7 / AC6 — THE FIELD IS NOT SHUT, and that is the point: `summary_compiled` is the removed compiled arm's
        // Seed problem; the Author's text is the paragraph in their hand, and the Start verb checks an empty `custom`
        // body (400) BEFORE it asks whether anything is compiled (the 409).
        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), {
            target: { value: 'Six chapters, alternating timeline, no frame story.' }
        });
        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        // SEED-ONE-PRESS (R2) — the field's submit presses ONE kind-generic desk action, `submitPhraseSeed`; the
        // delegation to `startPhrase` (and the premise PATCH on a fresh Summary) is the store's decision, and
        // `state.phrase-seed.test.ts` pins it there rather than here.
        expect(calls.submitPhraseSeed).toEqual([
            ['s1', 'plotlines', { source: 'custom', text: 'Six chapters, alternating timeline, no frame story.' }]
        ]);
    });

    it('pastes the Author’s own Seed and starts the phrase on it', async () => {
        const { calls } = mount(seedView({ compiled: true }));

        // R2 — the form's own D-72/P5 paragraphs and the static guide are off this leaf; the field's hint is what is
        // pinned here.
        expect(screen.queryByTestId('phrase-seed-custom-note')).toBeNull();
        expect(screen.getByTestId('phrase-seed-custom-text').getAttribute('placeholder')).toBe(
            'the chapter plan you want this phrase built from — e.g. six chapters, alternating timeline, no frame story'
        );

        // An empty paste is the route's 400, stated as a refusal before the request (D-61).
        const submit = screen.getByTestId('phrase-seed-custom-submit');
        expect(submit.hasAttribute('disabled')).toBe(true);
        expect(submit.getAttribute('title')).toBe(customSeedRefusal(''));

        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), {
            target: { value: '  six chapters, alternating timeline, no frame story  ' }
        });
        expect(submit.hasAttribute('disabled')).toBe(false);

        fireEvent.click(submit);

        // The paste is trimmed, and the body names the OTHER ARM alone (`routes.ts:PhraseStartBody` refuses two
        // sources). SEED-ONE-PRESS (R2) — it goes out under the composed desk action's name, once.
        expect(calls.submitPhraseSeed).toEqual([
            ['s1', 'plotlines', { source: 'custom', text: 'six chapters, alternating timeline, no frame story' }]
        ]);
        // R1 — the field does NOT vanish on send (that was the fake "working" state R2 refuses): the draft is cleared
        // because the press LANDED (`state.ts:mutate` answered a write, not `null`), and the box stays ready.
        await waitFor(() =>
            expect((screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('')
        );
    });

    it('sends nothing while the Author is still writing, and keeps the draft until a press lands', () => {
        // SEED-ONE-PRESS — the Cancel button is gone with the two-step it belonged to. A draft is the Author's text
        // until a press MOVES it, so "nothing typed has been sent" is a state the pane shows by sending nothing.
        const { calls } = mount(seedView({ compiled: true }));

        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), {
            target: { value: 'a brief nobody meant to send' }
        });

        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
        expect((screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(
            'a brief nobody meant to send'
        );

        // Clearing the box is a keystroke, and the submit shuts again on the route's own 400.
        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), { target: { value: '' } });
        expect((screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('');
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId('phrase-seed-custom-submit').getAttribute('title')).toBe(customSeedRefusal(''));
    });

    it('states the shell’s own refusal when no start verb is bound', () => {
        mount(seedView({ compiled: true }), PHRASE_TWO, false);

        // R2.2 — the compiled press is gone from the unstarted leaf; the field stays on screen (it is the leaf's
        // reason to exist) and its submit is shut with the desk's own reason beside it: U-16 asks for the refusal,
        // not for the control to disappear.
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId('phrase-seed-custom-refusal').textContent).toBe(
            'The phrase start route is not available in this shell.'
        );
    });
});

describe('PhraseSeedPane — the Seed arms belong to the phrase, on every kind and every lane (W-DESK C5)', () => {
    /** PHRASE ③, the kind whose Seed the crew composes — and the kind this pane used to give one arm. */
    const NARRATIVE: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'narrative')!;

    /**
     * Phrase ③ unstarted, on the lane the caller names, with the instance rows the Seed-source picker lists.
     * `plotlines_locked: true` puts the classic frame in the state the lane question is actually about (the
     * sign-off has landed; there is no composed Seed because phase ③ on that book is the §4.6 records), and
     * `summary_compiled: true` keeps the shut compiled arm about the LANE rather than about a missing Summary.
     */
    function narrativeView(lane: 'classic' | 'groups'): StoryViewData {
        const view = fixtureView({ phrase: fixturePhrase(), phraseInstances: fixturePhraseInstances() });

        return {
            ...view,
            story: { ...view.story, plotlines_locked: true, plotlines_mode: lane },
            phrase_started: { summary: true, plotlines: true, narrative: false },
            summary_compiled: true
        };
    }

    /** The picker's options as `[value, text]` pairs. */
    function options(): Array<[string, string]> {
        return Array.from(
            (screen.getByTestId('phrase-seed-source') as HTMLSelectElement).querySelectorAll('option')
        ).map((option) => [option.value, option.textContent ?? '']);
    }

    it('on the classic lane the unstarted leaf is clean and the text arms are live (R2)', () => {
        mount(narrativeView('classic'), NARRATIVE);

        // R2.2 — no chip and no compiled arm/refusal: the lane is no longer a visible state word on this leaf, and
        // the separate composed press is gone. The picker is the non-typed way to seed the phrase.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-guide')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();

        // THE FIELD IS THE PATH: its submit is shut only by its own blank content, never by the lane.
        const submit = screen.getByTestId('phrase-seed-custom-submit');

        expect(submit.textContent).toBe('Start Narrative from this Seed');
        expect((submit as HTMLButtonElement).disabled).toBe(true);
        expect(submit.getAttribute('title')).toBe(customSeedRefusal(''));
        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), { target: { value: 'the flood, indexed' } });
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
        expect(screen.queryByTestId('phrase-seed-custom-refusal')).toBeNull();
        // And the picker, with the placeholder naming what it is — a READ that fills the field, not a press.
        expect(options()).toEqual([
            ['', 'Take the Seed from another phrase…'],
            ['ph_summary_1', 'Summary · Summary 1 — signed off'],
            ['ph_summary_2', 'Summary · Summary 2 — open'],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
    });

    it('starts a classic-lane Narrative on the Author’s paste — the press the pane used to refuse', () => {
        const { calls } = mount(narrativeView('classic'), NARRATIVE);

        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), {
            target: { value: '  the flood, told from the index  ' }
        });
        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        // ONE ARM PER REQUEST, on the prose phrase's own key, and the paste trimmed like every other start — and on
        // the composed verb's name (R2), because the field's press is the same act on every kind.
        expect(calls.submitPhraseSeed).toEqual([
            ['s1', 'narrative', { source: 'custom', text: 'the flood, told from the index' }]
        ]);
    });

    it('starts a classic-lane Narrative from another phrase’s clean version', async () => {
        const { calls } = mount(narrativeView('classic'), NARRATIVE);

        // SEED PICKER (2026-12-01) + B4 (2026-12-02) — THE PICK IS TWO READS, NEVER A START: choosing a source
        // fetches its SELECTABLE clean versions, the second select names one, and choosing it fills the field with
        // that version's text for review. A pick that started anything directly would be the "start immediately" the
        // requirement forbids.
        fireEvent.change(screen.getByTestId('phrase-seed-source'), { target: { value: 'ph_plotlines_1' } });

        // The source read is the versions route and names the chosen ROW, not its kind.
        await waitFor(() => expect(calls.loadPhraseVersions).toEqual([['s1', 'ph_plotlines_1']]));
        // Nothing started on the source pick, and the old text read is gone from this path.
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.loadPhraseSeedText).toBeUndefined();

        // THE SECOND SELECT names the clean versions the route answered, newest first, and stays shut until one is
        // chosen (the placeholder is the "choose" state, not a version).
        const version = screen.getByTestId('phrase-seed-version') as HTMLSelectElement;

        await waitFor(() =>
            expect(
                Array.from(version.querySelectorAll('option')).map((option) => [option.value, option.textContent ?? ''])
            ).toEqual([
                ['', 'Choose a clean version…'],
                ['vhash_clean_2', 'Premise v2 · Promise v1 — chosen'],
                ['vhash_clean_1', 'Premise v1 · Promise v1']
            ])
        );

        fireEvent.change(version, { target: { value: 'vhash_clean_2' } });

        const field = screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement;

        // Choosing the version puts THAT version's bytes in the field; the press is now live.
        expect(field.value).toBe('## Premise\nThe clean compiled text of the version.');

        const submit = screen.getByTestId('phrase-seed-custom-submit');

        // The field still holds that version's text, so the press NAMES the source row — and the label says WHICH
        // text will be copied.
        expect(submit.textContent).toBe('Start Narrative from Plotlines · Plotlines 1');
        expect(submit.hasAttribute('disabled')).toBe(false);

        fireEvent.click(submit);

        // ONE PHRASE ARM, WITH THE VERSION HASH: the Start copies that exact clean compiled version and records the
        // lineage (`from_phrase_id` + `from_vector_hash`).
        expect(calls.startPhrase).toEqual([
            [
                's1',
                'narrative',
                {
                    source: 'phrase',
                    from_phrase_id: 'ph_plotlines_1',
                    from_vector_hash: 'vhash_clean_2'
                }
            ]
        ]);
    });

    it('on the prose lane the field and picker are the whole leaf — the composed arm is gone (R2.2)', () => {
        mount(narrativeView('groups'), NARRATIVE);

        // R2.2 — no chip, no composed press and no static open-statement on the unstarted leaf.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();
        // SEED-ONE-PRESS — the field's submit is live as soon as it holds a Seed.
        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), { target: { value: 'the flood, indexed' } });
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
        // The picker's first option is its placeholder: the select lists PHRASES only, and picking one fills the
        // field for review rather than starting anything.
        expect(options()[0]).toEqual(['', 'Take the Seed from another phrase…']);
        // The retired open-statement is nowhere on this leaf; its absence is the cleanup, not a second copy.
        expect(screen.queryByTestId('phrase-seed-guide')).toBeNull();
    });

    it('prints none of the retired claims about the prose phrase’s Seed arms', () => {
        for (const lane of ['classic', 'groups'] as const) {
            const { container } = mount(narrativeView(lane), NARRATIVE);

            // The three sentences this desk used to print, each of which told the Author the route refused a body
            // it accepts (`routes.ts`, S3). A pane that reaches either claim again fails here on both lanes.
            for (const retired of [
                'There is no brief of your own to type',
                'this phrase has the compiled arm only',
                'source:’custom’ with a 400'
            ]) {
                expect([lane, retired, container.textContent?.includes(retired) ?? true]).toEqual([
                    lane,
                    retired,
                    false
                ]);
            }
        }
    });
});

// ---------------------------------------------------------------------------
// SEED-ONE-PRESS (2026-11-30 / R1–R4) — THE SUMMARY'S OWN LEAF, ON THE BOOK THE REPORT DESCRIBES.
// Every case above is Phrase ②'s, and Phrase ② is not the kind the Author was standing on: the Summary is the one
// phrase whose Seed IS the workspace's premise (`server/phrase/catalog.ts:phraseSeedOf` hands Phrase ① `story.idea`),
// so it is the kind on which "I should simply be able to add in the Seed, and the Editor review it and start
// processing" either works or does not. The pins here are the ones only this leaf has:
//
//   R1 — the field and its one Start are on screen with nothing to open first, and the sheet that used to stack
//        above them is one collapsed line BELOW the press;
//   R2 — one submit carries `{source:'custom',text}` through the composed desk action, and the pane forms no
//        opinion about routes;
//   R3 — a second press while the first is in flight sends nothing, and a refused press gives the draft back;
//   R4 — a Summary that has started prints its receipt instead of a field, and a book that already stands on a
//        premise says so before the press rather than after it.
// ---------------------------------------------------------------------------
describe('PhraseSeedPane — the Summary Seed leaf on a name-only workspace (SEED-ONE-PRESS)', () => {
    /** The Summary's own kind spec: the phrase whose Seed is `story.idea`. */
    const PHRASE_ONE: StoryPhraseSpec = ALL_STORY_PHRASES[0]!;
    const SEED = 'a lighthouse keeper answers a ship that sank forty years ago';
    /** A premise the book arrived with — 46 characters, which is the number the pane prints. */
    const WRITTEN = 'a cartographer maps the sea that ate her fleet';

    /**
     * The name-only workspace: a blank premise, no chapters, no plotlines rows and no started Summary — the frame
     * `story-contract.isFirstSummarySeedPress` answers YES to. `fixtureView`'s defaults are the opposite of every
     * one of those, so each is written down here rather than assumed.
     */
    function nameOnly(
        over: { idea?: string; summaryStarted?: boolean; instances?: PhraseInstanceRow[] } = {}
    ): StoryViewData {
        const base = fixtureView();

        return {
            ...base,
            story: { ...base.story, idea: over.idea ?? '' },
            plotlines: [],
            chapters: [],
            // B4 — a STARTED Summary's receipt is row-derived, so a case that asks for the started state must hand
            // in the row it is about (`phrase_started.summary` alone is no longer the question the pane asks).
            phraseInstances: over.instances ?? [],
            phrase_started: { summary: over.summaryStarted === true, plotlines: false },
            summary_compiled: false
        };
    }

    it('puts the title, the picker, the field and its one Start on the leaf, with nothing to open first (R1, R2)', () => {
        const { container } = mount(nameOnly(), PHRASE_ONE);

        // R2.1 — FOUR VISIBLE THINGS, AND THE TITLE IS THE FIRST. The guide, the supply note, the premise note, the
        // status chip and the origin details are all gone from the unstarted form.
        expect(container.querySelector('.sv-pane-title')?.textContent).toBe('summary · Seed');
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-guide')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-premise')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-alternatives')).toBeNull();
        // R2.2 — the origin sheet is not on the unstarted form at all.
        expect(screen.queryByTestId('phrase-seed-origin')).toBeNull();
        expect(container.querySelectorAll('.sv-seed-pane').length).toBe(0);

        // R2.3 — THE PICKER IS ABOVE THE FIELD and conveys the landed-empty state in its placeholder. It stays on
        // screen (the control must not vanish) but is disabled because this workspace has no other started phrase.
        const source = screen.getByTestId('phrase-seed-source') as HTMLSelectElement;
        const field = screen.getByTestId('phrase-seed-custom-text');

        expect(source.getAttribute('aria-label')).toBe('Take the Seed from another phrase');
        expect(source.disabled).toBe(true);
        expect(
            Array.from(source.querySelectorAll('option')).map((option) => [option.value, option.textContent ?? ''])
        ).toEqual([['', 'No other started phrases yet']]);
        expect(source.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);

        expect(field.getAttribute('placeholder')).toBe(
            'the Story you want — e.g. a smuggler paid to cross a salt road, and the road collects its own toll'
        );
        const submit = screen.getByTestId('phrase-seed-custom-submit');

        expect(submit.textContent).toBe('Start Summary from this Seed');
        // An empty field is the route's 400, stated on the control (D-61) — the field is open, not armed.
        expect((submit as HTMLButtonElement).disabled).toBe(true);
        expect(submit.getAttribute('title')).toBe(customSeedRefusal(''));
        // THE PRELIMINARY PRESS IS GONE, and with it the two-step it belonged to.
        expect(screen.queryByTestId('phrase-seed-custom-open')).toBeNull();
        expect(field.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    });

    it('presses one Start that carries the Seed through the composed desk action, and takes no second press (R2, R3)', async () => {
        let settle: ((value: unknown) => void) | undefined;
        const submit = vi.fn(
            () =>
                new Promise<unknown>((resolve) => {
                    settle = resolve;
                })
        );
        mount(nameOnly(), PHRASE_ONE, true, submit);

        const field = screen.getByTestId('phrase-seed-custom-text');
        fireEvent.change(field, { target: { value: SEED } });
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
        expect(screen.getByTestId('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Start Summary on the text in this field. The Editor reviews it and starts working — no second press, and no other pane first.'
        );

        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));
        await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));

        // ONE CALL, the composed verb's own address, and the trimmed text — the pane sends a Seed and nothing else.
        // Whether the premise is written first is `state.ts:submitPhraseSeed`'s decision (pinned there).
        expect(submit.mock.calls).toEqual([['s1', 'summary', { source: 'custom', text: SEED }]]);
        // THE FLIGHT, in the pane's own words, and the guard the request asked for: the button is inert while the
        // press is out, so a double click cannot mint a second phrase behind the Author.
        expect(screen.getByTestId('phrase-seed-status').getAttribute('data-tone')).toBe('pending');
        expect(screen.getByTestId('phrase-seed-status').textContent).toBe(
            'Sending your Seed — the Editor starts on it as soon as the write lands.'
        );
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'That press is still in flight — the Editor is being armed.'
        );
        // The guard is on the button, not on the Author's hands: the draft stays editable mid-flight.
        expect((field as HTMLTextAreaElement).disabled).toBe(false);

        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));
        expect(submit).toHaveBeenCalledTimes(1);

        settle!({ phrase_id: 'ph_summary_1' });
        // The draft is dropped because the press LANDED (`mutate` answered a write), and the flight line is gone with it.
        await waitFor(() => expect((field as HTMLTextAreaElement).value).toBe(''));
        expect(screen.queryByTestId('phrase-seed-status')).toBeNull();
    });

    it('gives the Seed back when the press is refused, and says where the server’s reason is (R3)', async () => {
        const submit = vi.fn(() => Promise.resolve(null));

        mount(nameOnly(), PHRASE_ONE, true, submit);

        const field = screen.getByTestId('phrase-seed-custom-text');
        fireEvent.change(field, { target: { value: SEED } });
        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        await waitFor(() => expect(screen.getByTestId('phrase-seed-status').getAttribute('data-tone')).toBe('warn'));

        expect(screen.getByTestId('phrase-seed-status').textContent).toBe(
            'That press did not land; the server’s own reason is in the desk’s error line. Your Seed is still in this field — press Start to try again.'
        );
        expect((field as HTMLTextAreaElement).value).toBe(SEED);
        // The button is live again, so the retry is a press rather than a reload.
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
        // A keystroke retires the sentence: it describes the LAST press, not the draft now in the box.
        fireEvent.change(field, { target: { value: `${SEED}, slower` } });
        expect(screen.queryByTestId('phrase-seed-status')).toBeNull();
        expect(submit).toHaveBeenCalledTimes(1);
    });

    it('keeps a premise the book already stands on out of the cleaned primary form (R2, R3)', () => {
        const { calls } = mount(nameOnly({ idea: WRITTEN }), PHRASE_ONE);

        // R2.2 — the static premise note is gone. The premise still decides the store's PATCH-then-Start order; the
        // pane does not restate it, and the press sends exactly the Author's text.
        expect(screen.queryByTestId('phrase-seed-premise')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-guide')).toBeNull();
        const field = screen.getByTestId('phrase-seed-custom-text');

        expect(field).toBeTruthy();

        fireEvent.change(field, { target: { value: WRITTEN } });
        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        expect(calls.submitPhraseSeed).toEqual([['s1', 'summary', { source: 'custom', text: WRITTEN }]]);
    });

    it('prints the receipt instead of the field once a started Summary ROW is under the cursor (R4, B4)', () => {
        // B4 — THE RECEIPT BELONGS TO THE ROW, so the frame carries the Summary instance row and `mount` upgrades
        // the kind spec to it. The row's own `seed_source` decides the provenance clause (`'custom'` here: the
        // Author pressed Start on the premise), which is why the receipt no longer says "the premise you wrote" —
        // that sentence belonged to the kind flag, and a kind flag is not an instance.
        mount(
            nameOnly({
                idea: WRITTEN,
                summaryStarted: true,
                instances: [{ ...PHRASE_INSTANCE_ROWS[0], label: 'summary' }]
            }),
            PHRASE_ONE
        );

        // The word the pane used to withhold from a started Summary: `copyable` is false for this kind, and it used
        // to read "a Seed you supply" over a finished book and an empty one alike.
        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('started');
        expect(screen.getByTestId('phrase-seed-receipt').textContent).toBe(
            'summary has started on the Seed you supplied, and the Editor works from that text now. A Seed is copied ONCE, and every group, chapter entry, revision and claim key of this instance is written against it (D-72).'
        );
        // D-72: a started instance has no Seed to write, so the field is not sitting there waiting for a 409.
        expect(screen.queryByTestId('phrase-seed-custom-text')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom-submit')).toBeNull();
    });

    it('does not print a receipt for a kind flag without a row — the kind placeholder stays startable (B4)', () => {
        // THE OLD DEFECT, pinned as the absence that retires it: `phrase_started.summary` true with no instance row
        // used to print a receipt and refuse the live Start, so a NEW Summary instance could never begin. The
        // row-derived rule says this surface is the start form, because `Summary 1`'s started state is its own row's
        // fact and not the kind's.
        mount(nameOnly({ idea: WRITTEN, summaryStarted: true }), PHRASE_ONE);

        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-receipt')).toBeNull();
        expect(screen.getByTestId('phrase-seed-custom-text')).toBeTruthy();
        expect(screen.getByTestId('phrase-seed-custom-submit').textContent).toBe('Start Summary from this Seed');
    });
});
