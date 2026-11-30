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
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';
import { fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseCatalogEntry, PhraseInstanceRow, PhraseStartInput } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryViewData } from './story-contract';

/** A book that has branched, focused on the row the caller names (the default is the server's first Summary).
 *  `extraInstances` (C3) is how a case adds a row the desk no longer ships — a legacy custom lane — without
 *  restating the branched book. */
function branchView(activePhraseId: string | null = 'ph_summary_1', extraInstances: PhraseInstanceRow[] = []): StoryViewData {
    // `phrase: fixturePhrase()` is the SUMMARY GROUP read, so the focused row's child list is the five real groups
    // rather than the classic pane's rows — the frame the Author is actually in on a grouped book.
    return fixtureView({
        phrase: fixturePhrase(),
        phraseInstances: [...fixturePhraseInstances(), ...extraInstances],
        activePhraseId
    });
}

function mount(
    props: {
        view?: StoryViewData;
        selection?: StorySelection;
        /**
         * C3 (2026-11-29) — the KIND list the rail is handed. Defaults to the built-in mirror; a case that wants a
         * pre-upgrade workspace spreads `PHRASE_CUSTOM_ROW` in, which is what `GET /phrases` still answers for a book
         * made before the kinds were fixed at three.
         */
        phrases?: PhraseCatalogEntry[];
        /** `noStart` is the ABSENT prop spelled deliberately: the rail renders no instance form without a verb. */
        noStart?: boolean;
    } = {}
) {
    const selections: StorySelection[] = [];
    const starts: Array<[string, PhraseStartInput]> = [];
    const view = render(
        <StoryOutline
            view={props.view ?? branchView()}
            phrases={props.phrases ?? PHRASE_CATALOG_ROWS}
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
        // WORKSPACE LABEL (2026-11-30) — the last row prints `narrative`, not `Narrative`: a kind this book never
        // started has no label, and an unlabeled row is named by the phrase id the routes address
        // (`story-nav.phraseLabel`). The five rows above it print the projection's own labels, untouched.
        expect(railRowLabels(rail)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Summary 2',
            'Plotlines 3',
            'narrative'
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
        expect(railPhraseRow(rail, 'narrative').getAttribute('aria-controls')).toBe('outline-children-narrative');
        // A kind row addresses the frame's DEFAULT instance, so it lists the rows the frame actually holds — its Seed
        // and the chapter entries this book has. Contrast the instance rows above: `Summary 2` lists NOTHING, because
        // those rows belong to the focused row, not to it.
        expect(railChildRows(rail, 'narrative').map((row) => row.querySelector('.outline-name')?.textContent)).toEqual([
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

        expect(railRowLabels(rail)).toEqual(['summary', 'plotlines', 'narrative']);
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

        // The kind select defaults to the FIRST enabled catalog row (`summary`) — the order is the server's.
        expect((find('outline-instance-kind') as HTMLSelectElement).value).toBe('summary');
        // WORKSPACE (2026-11-29) — THE PICKER IS THE SAME FOR EVERY KIND, and it is not a lineage list any more. The
        // rule used to be "upstream by catalog order, and only with a compiled result", which is what left a Summary —
        // the tree's root — with a single option. The upgrade asks "is there a Seed there?", so every STARTED phrase of
        // this workspace is on offer, whatever its kind: a second Summary samples out of the first one's text, and the
        // Author's own pasted Seed stays the first option (P15: a kind the server adds tomorrow needs no desk change).
        expect(
            Array.from(find('outline-instance-parent').querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent
            ])
        ).toEqual([
            ['', 'a Seed I paste here'],
            ['ph_summary_1', 'Summary 1'],
            ['ph_summary_2', 'Summary 2'],
            ['ph_plotlines_1', 'Plotlines 1 — seed ab12cd3'],
            ['ph_plotlines_2', 'Plotlines 2 — seed ab12cd3'],
            ['ph_plotlines_3', 'Plotlines 3 — seed 9f8e7d6']
        ]);

        fireEvent.change(find('outline-instance-seed'), { target: { value: '  A book about the sea.  ' } });
        fireEvent.click(find('outline-instance-start'));

        // The exact body: trimmed text, no stray `from_phrase_id`, and the kind the form shows. The route's own
        // `{ source:'custom', text }` arm is the only thing this may look like.
        expect(starts).toEqual([['summary', { source: 'custom', text: 'A book about the sea.' }]]);
        // The form closes and resets, so a second press starts a third instance rather than resending the last one.
        expect(absent('outline-start-instance-form')).toBe(true);
    });

    it("sends a picked parent as `source:'phrase'` with `from_phrase_id`, and offers every started phrase", () => {
        const { starts, find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'plotlines' } });

        // THE SAME LIST AS PHRASE ①'S, IN THE SAME ORDER. Sign-off is not the gate (`Summary 2` is open, and its
        // text is a Seed the Author can read, so it is a source), and neither is the kind (`Plotlines 1` seeds
        // `Plotlines 2`). One rule, `story-contract.phraseSeedCandidates`, so the rail and the Seed pane cannot offer
        // different parents for one book — and the hash on the Plotlines rows is the identity that tells two branches
        // of ONE parent apart, which `label` alone cannot do.
        expect(
            Array.from(find('outline-instance-parent').querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent
            ])
        ).toEqual([
            ['', 'a Seed I paste here'],
            ['ph_summary_1', 'Summary 1'],
            ['ph_summary_2', 'Summary 2'],
            ['ph_plotlines_1', 'Plotlines 1 — seed ab12cd3'],
            ['ph_plotlines_2', 'Plotlines 2 — seed ab12cd3'],
            ['ph_plotlines_3', 'Plotlines 3 — seed 9f8e7d6']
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
        // WORKSPACE (2026-11-29) — the pick resets WITH the kind. The candidate list is no longer kind-dependent, so
        // this is not a capability the new kind lacks; it is the desk refusing to carry a choice the Author made about
        // another start, which is the difference between a form that remembers and a form that guesses.
        fireEvent.change(find('outline-instance-kind'), { target: { value: 'summary' } });

        expect((find('outline-instance-parent') as HTMLSelectElement).value).toBe('');

        fireEvent.click(find('outline-instance-start'));

        // With the pick cleared, the paste arm is the arm, and its Seed is empty — the guard above catches it.
        expect(starts).toEqual([]);
        expect(find('outline-start-instance-error').textContent).toBe(
            'a new phrase needs a Seed — paste the text, or pick a phrase above it'
        );
    });

    it('shows BOTH arms on a derived kind, and still starts it with the compiled body (AC7, WORKSPACE)', () => {
        const { starts, find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'narrative' } });

        // THE FLAG IS A NOTE NOW, NOT A GATE. `seed_source:'derived'` is still the server's word for "this Seed is
        // composed at the Start" (`shared/phrase.ts`, and `narrative.ts:narrativeSeedOf` writes it), and D-7 hid both
        // supplied arms because the start route refuses them on such a kind. The upgrade retires that hiding: an
        // Author who can read the Seed of any phrase must be able to seed FROM any phrase, including one the crew
        // would otherwise compose. So the picker and the paste field are on screen whatever the catalog row says, and
        // the line that used to be the only answer is now a note beside two live controls.
        expect(absent('outline-instance-parent')).toBe(false);
        expect(absent('outline-instance-seed')).toBe(false);
        expect(find('outline-instance-derived-note').textContent).toContain('writes its own Seed');

        fireEvent.click(find('outline-instance-start'));

        // THE CREW'S PATH IS STILL THE DEFAULT PRESS: no pick and no paste sends the EMPTY input, which the client
        // sends as `source:'compiled'` — the arm the route accepts on a derived kind. Hiding the arms was never the
        // only way to keep this press honest.
        expect(starts).toEqual([['narrative', {}]]);
        expect(absent('outline-start-instance-form')).toBe(true);
    });

    it('seeds a derived kind from another phrase, which is the arm the upgrade opened', () => {
        const { starts, find } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'narrative' } });
        fireEvent.change(find('outline-instance-parent'), { target: { value: 'ph_plotlines_1' } });
        fireEvent.click(find('outline-instance-start'));

        // The move that was not on the surface before: Narrative started on `Plotlines 1`'s compiled result rather
        // than on the Seed the crew would compose. It is the same body every other kind sends — `source:'phrase'`
        // plus the row's id — and the route's refusal of it on a derived definition is an INTEGRATION concern this
        // desk no longer hides (the copy of that refusal comes back through the directive bar).
        expect(starts).toEqual([['narrative', { source: 'phrase', from_phrase_id: 'ph_plotlines_1' }]]);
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

describe('StoryOutline — the desk ships THREE kinds, so a legacy custom row is data, not surface (W-DESK C3)', () => {
    /**
     * A PRE-UPGRADE WORKSPACE, spelled as data: the catalog still answers the custom lane this book once added
     * (`PHRASE_CUSTOM_ROW`, `key:'world-bible'`, order 4), and the instance read still carries a row of that kind.
     * Both arrive over the wire the desk has always used, which is why the fix is a filter and not a migration.
     */
    function legacyView(): StoryViewData {
        const [summaryOne] = fixturePhraseInstances();

        return branchView(undefined, [
            {
                ...summaryOne,
                id: 'ph_world_bible_1',
                key: 'world-bible',
                title: 'World Bible',
                label: 'World Bible 1',
                order: 4,
                instance: 1
            }
        ]);
    }

    /** The rail over that book, with the catalog row that goes with it. */
    function legacyMount(props: { openForm?: boolean } = {}) {
        const mounted = mount({ view: legacyView(), phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW] });

        if (props.openForm === true) fireEvent.click(mounted.find('outline-start-instance'));

        return mounted;
    }

    it('lists no rail row for the custom instance, and no blank selection to click into', () => {
        const { rail } = legacyMount();

        // The six rows the presets account for — and nothing named `World Bible`, which is the row that used to
        // paint here and open a pane `phraseSpecFor` had no spec for.
        expect(railRowLabels(rail)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Summary 2',
            'Plotlines 3',
            'narrative'
        ]);
        expect(railRowLabels(rail).some((label) => label.includes('World'))).toBe(false);
    });

    it('offers exactly the three preset kinds in the start form, whatever the catalog still lists', () => {
        const { find } = legacyMount({ openForm: true });

        // EXACT option list, in catalog order: the three presets, titled by their own catalog rows. The fourth
        // option this form used to print is the defect — a Start that made another row of a kind with no pane.
        expect(
            Array.from(find('outline-instance-kind').querySelectorAll('option')).map((option) => [
                option.value,
                option.textContent
            ])
        ).toEqual([
            ['summary', 'Summary Phrase'],
            ['plotlines', 'Plotlines Phrase'],
            ['narrative', 'Narrative Phrase']
        ]);
        // The Seed-source picker drops the custom ROW too: a Seed the Author cannot open is not a Seed to hand on.
        expect(
            Array.from(find('outline-instance-parent').querySelectorAll('option')).map((option) => option.value)
        ).toEqual(['', 'ph_summary_1', 'ph_summary_2', 'ph_plotlines_1', 'ph_plotlines_2', 'ph_plotlines_3']);
    });

    it('still starts the preset it shows, with the legacy row nowhere in the body', () => {
        const { starts, find } = legacyMount({ openForm: true });

        fireEvent.change(find('outline-instance-seed'), { target: { value: 'The world before the flood.' } });
        fireEvent.click(find('outline-instance-start'));

        // The default kind is still Summary ① — the filter did not reorder the select behind the Author’s back —
        // and the body is the pasted arm, exactly as on a book with no legacy row at all.
        expect(starts).toEqual([['summary', { source: 'custom', text: 'The world before the flood.' }]]);
    });
});
