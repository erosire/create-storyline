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
// has (`POST /stories/:id/phrases/:key/start`). The ask is for a BRAND-NEW phrase, so its one Seed arm is the Author's
// own text (`source:'custom'`); a picked parent (`source:'phrase'` + `from_phrase_id`) belongs on an existing phrase's
// Seed pane, not on the create dialog.
//
// Row queries go through `testing/rail-queries.ts`: on a branched rail a role query on "Summary" matches the row AND its
// descendants, and a child list is addressed by the header's `aria-controls` because three instances of one kind cannot
// share one list id.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION } from './story-nav';
import { railChildRows, railKindGroups, railPhraseRow, railRowGroup, railRowLabels } from '../testing/rail-queries';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';
import {
    fixturePhrase,
    fixturePhraseInstances,
    fixturePhraseVersions,
    fixtureView
} from '../testing/story-fixtures';
import type { PhraseCatalogEntry, PhraseInstanceRow, PhraseStartInput, PhraseVersionsResult } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryViewData } from './story-contract';

/** A book that has branched, focused on the row the caller names (the default is the server's first Summary).
 *  `extraInstances` (C3) is how a case adds a row the desk no longer ships — a legacy custom lane — without
 *  restating the branched book. */
function branchView(
    activePhraseId: string | null = 'ph_summary_1',
    extraInstances: PhraseInstanceRow[] = []
): StoryViewData {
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
        /**
         * B4 — the clean-version read the start form's source picker uses. Absent is the shell that binds no read:
         * the form renders its text arm alone, exactly as before B4.
         */
        loadVersions?: (phraseId: string) => Promise<PhraseVersionsResult> | PhraseVersionsResult;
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
                : {
                      onStartPhrase: (key: string, input: PhraseStartInput) => starts.push([key, input]),
                      onLoadPhraseVersions: props.loadVersions
                  })}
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
            'Summary 2',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'narrative'
        ]);
        // B4 — the flat, KIND-GROUPED rail. The headings are the three kinds in `STORY_PHRASES` order, and they do not
        // wear `.outline-name` (that span is a ROW's label, and `railRowLabels` above counts rows by it).
        expect(railKindGroups(rail)).toEqual([
            'outline-kind-summary',
            'outline-kind-plotlines',
            'outline-kind-narrative'
        ]);
        expect(railRowLabels(rail).filter((label) => /Phrase\s*\d/.test(label))).toEqual([]);
        // The `Phrase N` chip is gone from every row — AC4's other half, and the reason a custom row and a preset row
        // are now told apart by their names alone.
        expect(document.querySelectorAll('.outline-index')).toHaveLength(0);
    });

    it('puts every row in its KIND section, whatever instance its Seed came from', () => {
        const { rail } = mount();

        // B4 — FLAT BY KIND. `Plotlines 3`'s `parent_phrase_id` is `ph_summary_2`, and it still renders in the
        // Plotlines section: lineage is data on the spec, not a rail nest.
        expect(railRowGroup(rail, 'Summary 1')).toBe('outline-kind-summary');
        expect(railRowGroup(rail, 'Summary 2')).toBe('outline-kind-summary');
        expect(railRowGroup(rail, 'Plotlines 1')).toBe('outline-kind-plotlines');
        expect(railRowGroup(rail, 'Plotlines 3')).toBe('outline-kind-plotlines');
        // The old depth hooks are gone from the DOM entirely.
        expect(rail.querySelector('[data-depth]')).toBeNull();
        expect(rail.querySelector('[class*="outline-phase--depth-"]')).toBeNull();
        // A sibling instance that is not focused still owns no record rows.
        expect(railChildRows(rail, 'Summary 2')).toHaveLength(0);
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

    it("offers a pasted Seed only, and sends it as `source:'custom'` with its text", () => {
        const { starts, find, absent } = openForm();

        // The kind select defaults to the FIRST enabled catalog row (`summary`) — the order is the server's.
        expect((find('outline-instance-kind') as HTMLSelectElement).value).toBe('summary');
        // THIS IS A BRAND-NEW PHRASE: there is no earlier row to hand a Seed down, so the create ask has no
        // seed-source picker. That choice belongs on an existing phrase's own Seed pane.
        expect(absent('outline-instance-parent')).toBe(true);

        fireEvent.change(find('outline-instance-seed'), { target: { value: '  A book about the sea.  ' } });
        fireEvent.click(find('outline-instance-start'));

        // The exact body: trimmed text and the kind the form shows. The route's own
        // `{ source:'custom', text }` arm is the only thing this may look like.
        expect(starts).toEqual([['summary', { source: 'custom', text: 'A book about the sea.' }]]);
        // The form closes and resets, so a second press starts a third instance rather than resending the last one.
        expect(absent('outline-start-instance-form')).toBe(true);
    });

    it('orders the fields kind, then Label, then Seed', () => {
        const { find } = openForm();

        const labels = Array.from(find('outline-start-instance-form').querySelectorAll('.outline-add-label')).map(
            (node) => node.textContent
        );

        // The requested order: the name the row will carry sits above the Seed it describes.
        expect(labels).toEqual(['start', 'Label (optional)', 'Seed']);
    });

    it('refuses an empty pasted Seed before the round-trip, in the route’s own terms', () => {
        const { starts, find } = openForm();

        fireEvent.click(find('outline-instance-start'));

        // A `custom` start with no text is the 409 the route answers; the desk says so first and sends NOTHING.
        expect(find('outline-start-instance-error').textContent).toBe('a new phrase needs a Seed — paste the text');
        expect(starts).toEqual([]);
        expect(find('outline-start-instance-form')).toBeTruthy();
    });

    it('starts a derived kind with the compiled body when no Seed is pasted, and a paste overrides it', () => {
        const { starts, find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'narrative' } });

        // A DERIVED KIND still writes its own Seed when the box is empty; the note says so, and there is no parent
        // picker on this brand-new-phrase ask.
        expect(absent('outline-instance-derived-note')).toBe(false);
        expect(find('outline-instance-derived-note').textContent).toContain('writes its own Seed');
        expect(absent('outline-instance-parent')).toBe(true);
        expect(absent('outline-instance-seed')).toBe(false);

        fireEvent.click(find('outline-instance-start'));

        // No paste sends the EMPTY input, which the route reads as `source:'compiled'`.
        expect(starts).toEqual([['narrative', {}]]);
        expect(absent('outline-start-instance-form')).toBe(true);

        // The same kind, this time with the Author's own words: the supplied arm wins over the composed default.
        fireEvent.click(find('outline-start-instance'));
        fireEvent.change(find('outline-instance-kind'), { target: { value: 'narrative' } });
        fireEvent.change(find('outline-instance-seed'), { target: { value: '  The sea knows every drowned name.  ' } });
        fireEvent.click(find('outline-instance-start'));

        expect(starts[1]).toEqual(['narrative', { source: 'custom', text: 'The sea knows every drowned name.' }]);
    });

    it('keeps the pasted Seed field on every supplied kind, with no Seed-from picker', () => {
        const { find, absent } = openForm();

        fireEvent.change(find('outline-instance-kind'), { target: { value: 'plotlines' } });

        // `seed_source:'supplied'` means the Seed arrives in the body, so the paste field is the one arm on screen.
        expect(absent('outline-instance-derived-note')).toBe(true);
        expect(absent('outline-instance-parent')).toBe(true);
        expect(absent('outline-instance-seed')).toBe(false);
    });

    it('renders no instance form where the shell wires no start verb', () => {
        // The rail offers a press only behind a real route (`onCreatePhrase`'s rule, same reason): a host that binds
        // no `onStartPhrase` renders no "+ new phrase" control at all.
        const { absent } = mount({ noStart: true });

        expect(absent('outline-start-instance')).toBe(true);
    });
});

describe('StoryOutline — the start form’s source + clean-version choice (B4)', () => {
    /** The select's options as `[value, text]` pairs. */
    function options(select: HTMLElement): Array<[string, string]> {
        return Array.from((select as HTMLSelectElement).querySelectorAll('option')).map((option) => [
            option.value,
            option.textContent ?? ''
        ]);
    }

    /** Opens the Plotlines group's `+`, with the version read the caller names (default: the fixture pair). */
    function openVersioned(
        load: (phraseId: string) => Promise<PhraseVersionsResult> | PhraseVersionsResult = (id) =>
            fixturePhraseVersions(id)
    ) {
        const mounted = mount({ loadVersions: load });

        fireEvent.click(mounted.find('outline-start-instance-plotlines'));

        return mounted;
    }

    it('opens each KIND section’s + on that kind, never on the catalog’s first row', () => {
        // B4 — the `+` lives beside each kind heading. The section that was pressed is the kind the form starts on,
        // so "New Plotlines instance" cannot open on Summary.
        for (const key of ['summary', 'plotlines', 'narrative'] as const) {
            const mounted = mount();

            fireEvent.click(mounted.find(`outline-start-instance-${key}`));

            expect((mounted.find('outline-instance-kind') as HTMLSelectElement).value).toBe(key);
            mounted.unmount();
        }
    });

    it('lists every started phrase as a source, Summary first and signed off first', () => {
        const { find } = openVersioned();

        expect(options(find('outline-instance-source'))).toEqual([
            ['', 'Take the Seed from another phrase…'],
            ['ph_summary_1', 'Summary · Summary 1 — signed off'],
            ['ph_summary_2', 'Summary · Summary 2 — open'],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
    });

    it('reads the chosen source’s clean versions, fills the field, and starts with the chosen hash', async () => {
        const loads: string[] = [];
        const { find, starts } = openVersioned((id) => {
            loads.push(id);

            return fixturePhraseVersions(id);
        });

        fireEvent.change(find('outline-instance-source'), { target: { value: 'ph_summary_2' } });

        // THE SOURCE PICK IS A READ of that ROW's versions — not a start, and not the row's kind.
        expect(loads).toEqual(['ph_summary_2']);
        expect(starts).toEqual([]);

        await waitFor(() =>
            expect(options(find('outline-instance-version'))).toEqual([
                ['', 'Choose a clean version…'],
                ['vhash_clean_2', 'Premise v2 · Promise v1'],
                ['vhash_clean_1', 'Premise v1 · Promise v1']
            ])
        );

        // Until a version is chosen the press is shut: the text in the box is not a provenance claim yet.
        const start = find('outline-instance-start') as HTMLButtonElement;

        expect(start.disabled).toBe(true);
        expect(start.getAttribute('title')).toBe('Choose a clean version from that phrase first.');

        fireEvent.change(find('outline-instance-version'), { target: { value: 'vhash_clean_1' } });

        // The chosen version's bytes are the field's text, which is what makes the press a phrase arm.
        expect((find('outline-instance-seed') as HTMLTextAreaElement).value).toBe(
            '## Premise\nThe earlier clean compiled text.'
        );
        expect((find('outline-instance-start') as HTMLButtonElement).disabled).toBe(false);

        fireEvent.click(find('outline-instance-start'));

        expect(starts).toEqual([
            [
                'plotlines',
                {
                    source: 'phrase',
                    from_phrase_id: 'ph_summary_2',
                    from_vector_hash: 'vhash_clean_1'
                }
            ]
        ]);
    });

    it('shuts the press and says “No clean version yet” when the source has none', async () => {
        const { find, starts } = openVersioned((id) => fixturePhraseVersions(id, []));

        fireEvent.change(find('outline-instance-source'), { target: { value: 'ph_plotlines_1' } });

        await waitFor(() =>
            expect(find('outline-instance-version-empty').textContent).toBe(
                'No clean version yet — that phrase has nothing certified to hand on. Paste a Seed instead, or pick another phrase.'
            )
        );
        expect(options(find('outline-instance-version'))).toEqual([['', 'No clean version yet']]);
        expect((find('outline-instance-version') as HTMLSelectElement).disabled).toBe(true);

        const start = find('outline-instance-start') as HTMLButtonElement;

        expect(start.disabled).toBe(true);
        expect(start.getAttribute('title')).toBe(
            'No clean version yet — that phrase has nothing certified to hand on.'
        );

        fireEvent.click(start);
        expect(starts).toEqual([]);
    });

    it('sends the Author’s own text after an edit, with no lineage keys', async () => {
        const { find, starts } = openVersioned();

        fireEvent.change(find('outline-instance-source'), { target: { value: 'ph_summary_1' } });
        await waitFor(() => expect(options(find('outline-instance-version'))).toHaveLength(3));
        fireEvent.change(find('outline-instance-version'), { target: { value: 'vhash_clean_2' } });
        // ONE EDIT turns the same press into the custom arm — the field is now the Author's bytes, not the version's.
        fireEvent.change(find('outline-instance-seed'), {
            target: { value: '  the flood, told from the index  ' }
        });

        expect((find('outline-instance-start') as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(find('outline-instance-start'));

        expect(starts).toEqual([
            ['plotlines', { source: 'custom', text: 'the flood, told from the index' }]
        ]);
    });

    it('prints the version read’s failure, and still lets the Author paste a Seed', async () => {
        const { find, starts } = openVersioned(() => Promise.reject(new Error('the versions route is offline')));

        fireEvent.change(find('outline-instance-source'), { target: { value: 'ph_summary_1' } });

        await waitFor(() =>
            expect(find('outline-instance-version-error').textContent).toBe(
                'Could not read Summary · Summary 1 — signed off: the versions route is offline'
            )
        );
        // The failed read leaves an empty versions list, which shuts the phrase arm for THIS source. Clearing the
        // source returns the form to the plain paste arm — the shape it had before any pick.
        fireEvent.change(find('outline-instance-source'), { target: { value: '' } });
        fireEvent.change(find('outline-instance-seed'), { target: { value: 'a brief of my own' } });
        fireEvent.click(find('outline-instance-start'));

        expect(starts).toEqual([['plotlines', { source: 'custom', text: 'a brief of my own' }]]);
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
            'Summary 2',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'narrative'
        ]);
        // B4 — the flat, KIND-GROUPED rail. The headings are the three kinds in `STORY_PHRASES` order, and they do not
        // wear `.outline-name` (that span is a ROW's label, and `railRowLabels` above counts rows by it).
        expect(railKindGroups(rail)).toEqual([
            'outline-kind-summary',
            'outline-kind-plotlines',
            'outline-kind-narrative'
        ]);
        expect(railRowLabels(rail).some((label) => label.includes('World'))).toBe(false);
    });

    it('offers exactly the three preset kinds in the start form, whatever the catalog still lists', () => {
        const { find, absent } = legacyMount({ openForm: true });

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
        // A brand-new phrase asks only for the kind, its optional name and its Seed: no legacy row also means no
        // seed-source picker to populate.
        expect(absent('outline-instance-parent')).toBe(true);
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
