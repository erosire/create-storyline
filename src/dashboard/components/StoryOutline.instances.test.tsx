// S2 (2026-11-29) — THE RAIL PAINTS THE TREE, NAMES ROWS BY THE PROJECTION, AND OFFERS BOTH STARTS.
//
// The model in `story-nav.ts` is only worth having if the rail actually draws it, and the Author's complaints name the
// three defects this suite refuses to accept:
//
//   - A ROW NAMED BY THE DESK. The rail used to print `Phrase 1 / Phrase 2 / Phrase 3` (AC4). It prints the projection's
//     `label` now — `Summary 1`, `Plotlines 3` — verbatim, with no index chip beside it, because two instances of one
//     kind are two rows and a number on the rung says nothing about which one you are on.
//   - THE WRONG PARENT. "Phrase 2 is displaying under Phrase 1. This is incorrect. … It is like a family tree."
//     `Plotlines 3` is seeded from `Summary 2`, so it renders UNDER `Summary 2`, and the depth the rail paints is the
//     `parent_phrase_id` edge rather than the row's kind (AC1).
//   - A FLAT LIST OF EVERYTHING. The frame holds ONE instance's record rows at a time (`?phrase=`), so a sibling instance
//     that is not focused lists NOTHING: rows it does not own would be a claim about a phrase the Author is not looking
//     at, and clicking the row is what focuses it and refetches.
//
// The two STARTS are the other half of AC5, and they are two different routes: `+ phrase` adds a workspace KIND
// (`POST /phrases`, pinned in `StoryOutline.phrases.test.tsx`), "+ new phrase" starts an INSTANCE of a kind this book
// has (`POST /stories/:id/phrases/:key/start`). The form's two arms mirror the route's two arms exactly — a pasted Seed
// sends `source:'custom'` plus its text, a picked parent sends `source:'phrase'` plus `from_phrase_id` — and the
// candidate list is the SAME rule the Seed pane's picker uses, so the rail cannot offer a parent the pane refuses.
//
// Row queries go through `testing/rail-queries.ts`: on a branched rail a role query on "Summary" matches the row AND its
// spawn button, and a child list is addressed by the header's `aria-controls` because three instances of one kind cannot
// share one list id.
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION, phraseSeedRef } from './story-nav';
import { railChildRows, railPhraseRow, railRowDepth, railRowLabels } from '../testing/rail-queries';
import { PHRASE_CATALOG_ROWS } from '../testing/product-values';
import { fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseStartInput } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryViewData } from './story-contract';

/** A book that has branched, focused on the row the caller names (the default is the server's first Summary). */
function branchView(activePhraseId: string | null = 'ph_summary_1'): StoryViewData {
    // `phrase: fixturePhrase()` is the SUMMARY GROUP read, so the focused row's child list is the five real groups
    // rather than the classic pane's rows — the frame the Author is actually in on a grouped book.
    return fixtureView({ phrase: fixturePhrase(), phraseInstances: fixturePhraseInstances(), activePhraseId });
}

function mount(
    props: {
        view?: StoryViewData;
        selection?: StorySelection;
        /** `noStart` is the ABSENT prop spelled deliberately: the rail renders no instance form without a verb. */
        noStart?: boolean;
    } = {}
) {
    const selections: StorySelection[] = [];
    const starts: Array<[string, PhraseStartInput]> = [];
    const view = render(
        <StoryOutline
            view={props.view ?? branchView()}
            phrases={PHRASE_CATALOG_ROWS}
            selection={props.selection ?? DEFAULT_STORY_SELECTION}
            onSelect={(selection) => selections.push(selection)}
            {...(props.noStart === true
                ? {}
                : { onStartPhrase: (key: string, input: PhraseStartInput) => starts.push([key, input]) })}
        />
    );

    // Scoped to THIS render, not `screen`: a case that mounts a second rail (the read-failed pair) would otherwise
    // find two of every test id.
    const rail = view.container.querySelector<HTMLElement>('[data-testid="story-outline"]')!;

    return {
        ...view,
        selections,
        starts,
        rail,
        /** One element by test id inside this rail, with the id in the message rather than a bare `null`. */
        find: (testId: string): HTMLElement => {
            const found = rail.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

            if (found === null) throw new Error(`no [data-testid="${testId}"] in the rail`);

            return found;
        },
        /** The same query allowed to answer nothing, for an affordance that must NOT exist. */
        absent: (testId: string): boolean => rail.querySelector(`[data-testid="${testId}"]`) === null
    };
}

describe('StoryOutline — the rail is a tree of instance rows (AC1 / AC4)', () => {
    it('lists one row per instance, named as the server named it, in the rail’s order', () => {
        const { rail } = mount();

        // EXACT, top to bottom: both Summaries at the top, each child under its own parent, and the unstarted
        // Narrative keeping its kind row at the end. No `Phrase 1/2/3` anywhere (AC4), and the ordinals are the wire's.
        expect(railRowLabels(rail)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Summary 2',
            'Plotlines 3',
            'Narrative'
        ]);
        expect(railRowLabels(rail).filter((label) => /Phrase\s*\d/.test(label))).toEqual([]);
        // The `Phrase N` chip is gone from every row — AC4's other half, and the reason a custom row and a preset row
        // are now told apart by their names alone.
        expect(document.querySelectorAll('.outline-index')).toHaveLength(0);
    });

    it('hangs a row under the instance its Seed came from, not under its kind’s ancestor (AC1)', () => {
        const { rail } = mount();

        // `Plotlines 3`'s `parent_phrase_id` is `ph_summary_2`, so the rail nests it there — the exact case the fixed
        // rail drew wrong by putting every Plotlines row under the first Summary.
        expect(railRowDepth(rail, 'Summary 1')).toBe('0');
        expect(railRowDepth(rail, 'Summary 2')).toBe('0');
        expect(railRowDepth(rail, 'Plotlines 1')).toBe('1');
        expect(railRowDepth(rail, 'Plotlines 3')).toBe('1');
        // And the nesting is real DOM containment, not a margin: the row lives inside `Summary 2`'s own child list.
        const secondSummary = railChildRows(rail, 'Summary 2');

        expect(secondSummary).toHaveLength(0);
        // (Focused-instance rule, pinned below: the list is empty while the frame is on `Summary 1`, so the containment
        // claim is pinned on the depth attribute AND on the row that owns the list.)
        const focused = railPhraseRow(rail, 'Summary 1');

        expect(focused.getAttribute('aria-controls')).toBe('outline-children-ph_summary_1');
        expect(document.getElementById('outline-children-ph_summary_1')).not.toBeNull();
        // A KIND row addresses the frame's DEFAULT instance, so it keeps the list id it has always had —
        // `outline-children-narrative`, the one every pre-instance test and stylesheet rule already names. Only an
        // INSTANCE row's list is per-row, which is what keeps two Summaries off one IDREF.
        expect(railPhraseRow(rail, 'Narrative').getAttribute('aria-controls')).toBe('outline-children-narrative');
        // A kind row addresses the frame's DEFAULT instance, so it lists the rows the frame actually holds — its Seed
        // and the chapter entries this book has. Contrast the instance rows above: `Summary 2` lists NOTHING, because
        // those rows belong to the focused row, not to it.
        expect(railChildRows(rail, 'Narrative').map((row) => row.querySelector('.outline-name')?.textContent)).toEqual([
            'Seed',
            'Chapter 1 — The Sealed Stack',
            'Chapter 2 — Ghost Index',
            'Chapter 3 — The Water Line',
            'Chapter 4 — Act Two, Drowned'
        ]);
    });

    it('lists record rows only on the focused instance, and focuses the sibling on the press', () => {
        const { rail, selections } = mount();

        // The frame's rows belong to `Summary 1` (the focused row), so only it lists its Seed and its five groups.
        expect(railChildRows(rail, 'Summary 1').map((row) => row.querySelector('.outline-name')?.textContent)).toEqual([
            'Seed',
            'Premise',
            'Promise',
            'Theme',
            'Tone',
            'Ending'
        ]);
        // `Summary 2` is a real row the Author can open, and it claims NO rows: the frame is not showing it.
        expect(railChildRows(rail, 'Summary 2')).toEqual([]);
        expect(railPhraseRow(rail, 'Summary 2').getAttribute('aria-controls')).toBeNull();
        // The press addresses THAT row — this is what moves `?phrase=` and brings its groups on screen.
        fireEvent.click(railPhraseRow(rail, 'Summary 2'));

        expect(selections).toEqual([{ panel: 'summary', phrase: 'ph_summary_2' }]);
    });

    it('opens the downstream kind’s Seed pane with this row preselected, from "+ from this Seed"', () => {
        const { rail, selections, find, absent } = mount();

        // The press starts nothing by itself: it moves the selection to the NEXT kind in catalog order (the target is
        // catalog data, not a hardcoded chain), on that phrase's Seed ref, and carries the row as the Seed source on
        // BOTH fields — `phrase` focuses the frame, `seedFrom` is what the picker preselects and what the start body
        // sends as `from_phrase_id`.
        fireEvent.click(find('outline-spawn-ph_summary_1'));

        expect(selections).toEqual([
            {
                panel: 'plotlines',
                ref: phraseSeedRef(),
                phrase: 'ph_summary_1',
                seedFrom: 'ph_summary_1'
            }
        ]);
        // The last kind in the catalog has nothing downstream, so its press targets its own kind rather than inventing
        // a fourth pipeline step.
        selections.length = 0;
        fireEvent.click(find('outline-spawn-ph_plotlines_1'));

        expect(selections).toEqual([
            { panel: 'narrative', ref: phraseSeedRef(), phrase: 'ph_plotlines_1', seedFrom: 'ph_plotlines_1' }
        ]);
        // A KIND row has no Seed of its own to hand on, so it grows no affordance at all.
        // A kind row has no Seed of its own to hand on, so it grows no affordance at all.
        expect(absent('outline-spawn-narrative')).toBe(true);
    });

    it('says the read failed over the kind-level fallback, rather than showing a rail that looks empty', () => {
        // A 503 on the instance list is NOT "this book has no phrases": the rail still lists the three kinds, and the
        // server's own sentence (L-13) is the actionable line above them.
        const { rail, find } = mount({
            view: { ...fixtureView(), phraseInstances: null, phraseInstancesError: 'the instance route is offline' }
        });

        expect(railRowLabels(rail)).toEqual(['Summary', 'Plotlines', 'Narrative']);
        expect(find('outline-instances-error').textContent).toBe(
            'phrase instances unread: the instance route is offline'
        );
        // The `title` carries the same sentence for a pointer user; no line at all when the read is merely in flight.
        expect(find('outline-instances-error').getAttribute('title')).toBe('the instance route is offline');

        const inFlight = mount({ view: { ...fixtureView(), phraseInstances: null } });

        expect(inFlight.rail.querySelector('[data-testid="outline-instances-error"]')).toBeNull();
    });
});

describe('StoryOutline — "+ new phrase" starts an instance (AC5)', () => {
    /** Opens the form and returns the mounts' state, so each case starts from a form on screen. */
    function openForm(props: Parameters<typeof mount>[0] = {}) {
        const mounted = mount(props);

        fireEvent.click(mounted.find('outline-start-instance'));

        return mounted;
    }

    it("sends a pasted Seed as `source:'custom'` with its text", () => {
        const { starts, find, absent } = openForm();

        // The kind select defaults to the FIRST enabled catalog row (`summary`) — the order is the server's — and a
        // Summary is the tree's root, so its only parent option is "a Seed I paste here": nothing is upstream of it.
        expect((find('outline-instance-kind') as HTMLSelectElement).value).toBe('summary');
        expect(
            Array.from(find('outline-instance-parent').querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent
            ])
        ).toEqual([['', 'a Seed I paste here']]);

        fireEvent.change(find('outline-instance-seed'), { target: { value: '  A book about the sea.  ' } });
        fireEvent.click(find('outline-instance-start'));

        // The exact body: trimmed text, no stray `from_phrase_id`, and the kind the form shows. The route's own
        // `{ source:'custom', text }` arm is the only thing this may look like.
        expect(starts).toEqual([['summary', { source: 'custom', text: 'A book about the sea.' }]]);
        // The form closes and resets, so a second press starts a third instance rather than resending the last one.
        expect(absent('outline-start-instance-form')).toBe(true);
    });

    it("sends a picked parent as `source:'phrase'` with `from_phrase_id`, and offers only a seedable parent", () => {
        const { starts, find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'plotlines' } });

        // AC3's gate, in the rail's copy of the picker: `Summary 1` (signed off) is a Seed source and the open
        // `Summary 2` is not — the same `phraseSeedCandidates` rule the Seed pane uses, spelled once.
        expect(
            Array.from(find('outline-instance-parent').querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent
            ])
        ).toEqual([
            ['', 'a Seed I paste here'],
            ['ph_summary_1', 'Summary 1']
        ]);

        fireEvent.change(find('outline-instance-parent'), { target: { value: 'ph_summary_1' } });

        // A picked parent means there is nothing to paste: the textarea is UNMOUNTED, so an Author cannot type a Seed
        // the route would ignore (the route reads one arm's keys and refuses a body carrying both).
        expect(absent('outline-instance-seed')).toBe(true);
        fireEvent.click(find('outline-instance-start'));

        expect(starts).toEqual([['plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]]);
    });

    it('refuses an empty pasted Seed before the round-trip, in the route’s own terms', () => {
        const { starts, find } = openForm();

        fireEvent.click(find('outline-instance-start'));

        // A `custom` start with no text is the 409 the route answers; the desk says so first and sends NOTHING.
        expect(find('outline-start-instance-error').textContent).toBe(
            'a new phrase needs a Seed — paste the text, or pick a phrase above it'
        );
        expect(starts).toEqual([]);
        expect(find('outline-start-instance-form')).toBeTruthy();
    });

    it('moves the picked parent when the kind moves, so a row is never seeded from a kind that cannot see it', () => {
        const { starts, find } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'plotlines' } });
        fireEvent.change(find('outline-instance-parent'), { target: { value: 'ph_summary_1' } });
        // The pick belonged to PLOTLINES' candidate list, so moving the kind back to Summary — whose list has no
        // parents at all — clears it rather than starting a Summary from a Summary row the new kind cannot see.
        fireEvent.change(find('outline-instance-kind'), { target: { value: 'summary' } });

        expect((find('outline-instance-parent') as HTMLSelectElement).value).toBe('');

        fireEvent.click(find('outline-instance-start'));

        // With the pick cleared, the paste arm is the arm, and its Seed is empty — the guard above catches it.
        expect(starts).toEqual([]);
        expect(find('outline-start-instance-error').textContent).toBe(
            'a new phrase needs a Seed — paste the text, or pick a phrase above it'
        );
    });

    it('offers NEITHER arm on a derived kind, and starts it with the compiled body (AC7)', () => {
        const { starts, find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'narrative' } });

        // THE GATE IS THE CATALOG ROW, NOT THE PHRASE NAME. `seed_source:'derived'` is the server's word for "this
        // Seed is composed at the Start" (`shared/phrase.ts`, and `narrative.ts:narrativeSeedOf` writes it), and the
        // start route answers `source:'custom'` and `source:'phrase'` on such a kind with a 400. Before D-7 this
        // form offered both arms on Narrative and the Author's press ended in that 400.
        expect(absent('outline-instance-parent')).toBe(true);
        expect(absent('outline-instance-seed')).toBe(true);
        expect(find('outline-instance-derived-note').textContent).toContain('writes its own Seed');

        fireEvent.click(find('outline-instance-start'));

        // An EMPTY input, which the client sends as the compiled arm the route defaults to. No text, and no
        // `from_phrase_id` — the two keys the route refuses here.
        expect(starts).toEqual([['narrative', {}]]);
        expect(absent('outline-start-instance-form')).toBe(true);
    });

    it('keeps both arms on every supplied kind, including the one that starts from a picked parent', () => {
        const { find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'plotlines' } });

        // `seed_source:'supplied'` is the other half of AC7: the Seed arrives in the body, so both arms are real
        // options on this kind, and a gate that keyed on the phrase (or on `order`) would have shut them.
        expect(absent('outline-instance-derived-note')).toBe(true);
        expect((find('outline-instance-parent') as HTMLSelectElement).value).toBe('');
        expect(absent('outline-instance-seed')).toBe(false);
    });

    it('renders no instance form where the shell wires no start verb', () => {
        // The rail offers a press only behind a real route (`onCreatePhrase`'s rule, same reason): a host that binds
        // no `onStartPhrase` renders no "+ new phrase" control at all.
        const { absent } = mount({ noStart: true });

        expect(absent('outline-start-instance')).toBe(true);
    });
});
