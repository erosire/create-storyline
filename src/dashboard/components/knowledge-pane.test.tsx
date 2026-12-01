// T11 — THE STRUCTURED KNOWLEDGE PANE, pinned where the Author reads it.
//
// This suite is deliberately about the RECORD, not the rail: field order, every JSON arm, citations,
// typed links and their derived inverse, the two-step delete, the character dialogue block (T6), and the
// standalone Research Requests destination's own read states (`requestsLanded`/`requestsError`, T6
// correction 2026-12-01) with its exact-target navigation. The rail's entity children are pinned in
// `StoryOutline.test.tsx` and the whole desk's wiring in `StorylineApp.knowledge.test.tsx`; this file is
// the renderer's own contract.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorkspaceKnowledgeCategory } from '../../types';
import { fixtureActions, fixtureKnowledgeEntries, fixtureKnowledgeFrame, fixtureKnowledgeRequests } from '../testing/story-fixtures';
import { missingPresetFields, resolveKnowledgeTarget, showsInlineSources } from '../knowledge-links';
import { KnowledgePane, KnowledgeRequestList, ResearchRequestsPane } from './knowledge-pane';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the Knowledge pane — structured fields (T11)', () => {
    it('renders fields in deterministic order and every JsonValue arm without crashing', () => {
        render(<KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-hale" />);

        const card = screen.getByTestId('knowledge-entry-kn-char-hale');

        // R1/R2 (2026-12-01) — the canonical presets first, then the legacy keys, then unknown keys
        // alphabetically. Hale carries every preset and the old `want`/`need`/`arc` set, so this one list
        // pins the whole character reading order.
        expect(Array.from(card.querySelectorAll<HTMLElement>('.kn-field')).map((field) => field.dataset.fieldKey)).toEqual([
            'description',
            'appearance',
            'temperament',
            'goal',
            'voice',
            'chronology',
            'current_state',
            'relationships',
            'aliases',
            'want',
            'need',
            'arc',
            'state_now',
            'case_open',
            'marks',
            'secret'
        ]);
        // The key is humanized for display but never rewritten in the DOM hook above; a preset prints its
        // canonical label (`Current state`), a legacy key still prints naturally.
        expect(card.querySelector('[data-field-key="state_now"] .kn-field-key')?.textContent).toBe('State now');
        expect(card.querySelector('[data-field-key="current_state"] .kn-field-key')?.textContent).toBe('Current state');

        // string, array, boolean and null in one card.
        expect(card.querySelector('[data-field-key="want"] .kn-value')?.textContent).toBe(
            'Wants the sealed stack opened.'
        );
        // Long preset prose keeps the Author's own line breaks; `textContent` carries the newline.
        expect(card.querySelector('[data-field-key="appearance"] .kn-value')?.textContent).toBe(
            'Tall, ink to the wrist.\nWears the old badge on the wrong shoulder.'
        );
        expect(
            Array.from(card.querySelectorAll('[data-field-key="aliases"] .kn-value-list-item')).map(
                (item) => item.textContent
            )
        ).toEqual(['H. Vale', 'the reader', 'the second archivist']);
        expect(
            Array.from(card.querySelectorAll('[data-field-key="relationships"] .kn-value-list-item')).map(
                (item) => item.textContent
            )
        ).toEqual(['The Curator — warden of the stack', 'Professor Vance — the surveyor she cites']);
        expect(card.querySelector('[data-field-key="case_open"] .kn-value')?.textContent).toBe('true');
        expect(card.querySelector('[data-field-key="secret"] .kn-value--null')?.textContent).toBe('—');

        // An OBJECT value is a nested key/value list, keys sorted, no `[object Object]` anywhere.
        expect(
            Array.from(card.querySelectorAll('[data-field-key="marks"] .kn-value-object-row')).map((row) => [
                row.querySelector('.kn-value-object-key')?.textContent,
                row.querySelector('.kn-value-object-value')?.textContent
            ])
        ).toEqual([
            ['Badge revoked', 'true'],
            ['Clearance', '—'],
            ['Left hand', 'ink stain']
        ]);
    });

    it('renders the location presets before the legacy keys and keeps their canonical labels', () => {
        render(<KnowledgePane category="locations" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-loc-stack" />);

        const card = screen.getByTestId('knowledge-entry-kn-loc-stack');

        expect(Array.from(card.querySelectorAll<HTMLElement>('.kn-field')).map((field) => field.dataset.fieldKey)).toEqual([
            'description',
            'geography',
            'chronology',
            'population',
            'atmosphere',
            'inhabitants',
            'notable_sites',
            'access',
            'dangers',
            'rules',
            'economy',
            'what_happens',
            'how_it_reads',
            'forbids',
            'hours'
        ]);
        // The canonical label beats the generic humanizer for the one key that needs more than capitalization.
        expect(card.querySelector('[data-field-key="notable_sites"] .kn-field-key')?.textContent).toBe('Notable sites');
        expect(card.querySelector('[data-field-key="population"] .kn-field-key')?.textContent).toBe('Population');
        expect(card.querySelector('[data-field-key="geography"] .kn-value')?.textContent).toBe(
            'Under the nave, one hatch above the waterline, no windows.'
        );
    });

    it('hides a character’s inline citations while keeping the value, provenance and export affordances', () => {
        render(<KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-vance" />);

        const card = screen.getByTestId('knowledge-entry-kn-char-vance');

        expect(card.querySelector('.kn-card-summary')?.textContent).toBe(
            'A living surveyor written as fiction; the tide-survey method is theirs, the motives are the book’s.'
        );
        expect(card.querySelector('.kn-card-importance')?.getAttribute('data-importance')).toBe('high');
        expect(card.querySelector('.kn-card-importance')?.textContent).toBe('high');
        expect(card.querySelector('.kn-card-author')?.textContent).toBe('researcher');
        expect(card.querySelector('[data-testid="knowledge-provenance-kn-char-vance"]')?.textContent).toBe(
            'origin: researcher · from story s1'
        );
        expect(card.querySelector('[data-testid="knowledge-entry-request-kn-char-vance"]')?.textContent).toBe(
            'from the request kreq-vance'
        );
        // R3 (2026-12-01) — the cited field is still rendered, but Characters hide the inline source list.
        // The citation itself is NOT lost: it stays on the exported field (pinned in knowledge-export.test.ts).
        expect(card.querySelector('[data-field-key="method"] .kn-value')?.textContent).toBe(
            'Cites the 1911 gauge table; will not discuss the flood year.'
        );
        expect(card.querySelector('[data-testid="knowledge-field-sources-method"]')).toBeNull();
        // Both export affordances are on the surface: one row, and the whole workspace from the header.
        expect(screen.getByTestId('knowledge-export-kn-char-vance').textContent).toBe('Export character');
        expect(screen.getByTestId('knowledge-export-workspace').textContent).toBe('Export workspace Knowledge');
    });

    it('hides Location citations, and keeps Item/Skill citations inline', () => {
        const location = render(
            <KnowledgePane category="locations" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-loc-stack" />
        );

        expect(location.container.querySelector('[data-testid="knowledge-field-sources-geography"]')).toBeNull();
        expect(location.container.querySelector('[data-field-key="geography"] .kn-value')?.textContent).toBe(
            'Under the nave, one hatch above the waterline, no windows.'
        );
        location.unmount();

        const items = render(
            <KnowledgePane category="items" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-item-bell" />
        );

        expect(screen.getByTestId('knowledge-field-sources-what_it_is').textContent).toBe(
            'Harbour Foundry Ledger 1888The second foundry cast the tide bell in 1888.2026-11-11T11:00:00.000Z'
        );
        items.unmount();

        render(
            <KnowledgePane category="skills" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-skill-surveying" />
        );

        expect(screen.getByTestId('knowledge-field-sources-ability').textContent).toBe(
            'Tide Survey PrimerA moved shoreline is read against the 1911 gauge table.2026-11-11T11:05:00.000Z'
        );
    });

    it('keeps Items (physical objects) and Skills (abilities) apart in the empty copy', () => {
        const empty = {
            characters: [],
            locations: [],
            items: [],
            skills: []
        };

        const items = render(<KnowledgePane category="items" knowledge={fixtureKnowledgeFrame({ entries: empty })} actions={{}} />);

        expect(screen.getByText('No items yet')).toBeTruthy();
        expect(items.container.querySelector('.kn-empty-hint')?.textContent).toContain('PHYSICAL OBJECTS');
        expect(items.container.querySelector('.kn-empty-hint')?.textContent).toContain('belongs on Skills');

        items.unmount();

        const skills = render(<KnowledgePane category="skills" knowledge={fixtureKnowledgeFrame({ entries: empty })} actions={{}} />);

        expect(screen.getByText('No skills yet')).toBeTruthy();
        expect(skills.container.querySelector('.kn-empty-hint')?.textContent).toContain('ABILITIES');
        expect(skills.container.querySelector('.kn-empty-hint')?.textContent).toContain('belongs on Items');
    });

    it('renders an unknown shelf key safely instead of throwing', () => {
        const unknown = 'artifacts' as WorkspaceKnowledgeCategory;
        const frame = fixtureKnowledgeFrame({
            entries: {
                characters: [],
                locations: [],
                items: [],
                skills: [],
                [unknown]: []
            } as unknown as ReturnType<typeof fixtureKnowledgeEntries>
        });

        render(<KnowledgePane category={unknown} knowledge={frame} actions={{}} />);

        expect(screen.getByRole('region', { name: 'Artifacts' })).toBeTruthy();
        expect(screen.getByText('No artifacts yet')).toBeTruthy();
    });
});

// ---------------------------------------------------------------------------
// R1/R2/R7 (2026-12-01) — THE PRESET GUIDANCE
//
// The user's brief names the categories a complete Character/Location records. The desk's answer is ORDERING
// and a QUIET note: the missing-preset sentence names only the canonical categories (the optional related
// fields are never nagged about), the sample-dialogue line counts under the 12-line aim, and neither ever
// blocks a save or hides a recorded fact. Items/Skills have no presets and print neither line.
// ---------------------------------------------------------------------------
describe('the Knowledge pane — preset guidance (R1/R2/R7)', () => {
    it('names the missing character presets and counts sample dialogue under the 12-line aim', () => {
        render(<KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-curator" />);

        // The Curator has `want`/`need`/`voice`/`state_now`/`aliases`: the canonical presets it lacks, in
        // preset order (Voice is present), and not one optional related field.
        expect(screen.getByTestId('knowledge-missing-presets-kn-char-curator').textContent).toBe(
            'Missing preset categories: Description, Appearance, Temperament, Goal, Chronology.'
        );
        expect(screen.getByTestId('knowledge-sample-hint-kn-char-curator').textContent).toBe(
            'Sample dialogue: 0 (aim for 12+).'
        );
        // GUIDANCE IS NOT A GATE: the row and its controls are still present and enabled.
        expect(screen.getByTestId('knowledge-export-kn-char-curator')).toBeTruthy();
        expect(screen.getByTestId('knowledge-entry-kn-char-curator').querySelector('[data-field-key="want"]')).toBeTruthy();
    });

    it('stops missing-nagging and stops the sample hint at the full preset set with 12 lines', () => {
        const base = fixtureKnowledgeEntries().characters[0]!;
        const samples = Array.from({ length: 12 }, (_, index) => ({
            key: `dialogue_sample_${index + 1}`,
            value: `Line ${index + 1}.`
        }));
        const entry = {
            ...base,
            id: 'kn-char-filled',
            name: 'Filled',
            fields: [
                { key: 'description', value: 'A complete character.' },
                { key: 'appearance', value: 'Complete.' },
                { key: 'temperament', value: 'Complete.' },
                { key: 'goal', value: 'Complete.' },
                { key: 'voice', value: 'Complete.' },
                { key: 'chronology', value: 'Complete.' },
                ...samples
            ]
        };

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame({ entries: { ...fixtureKnowledgeEntries(), characters: [entry] } })}
                actions={{}}
                selectedRef="kn-char-filled"
            />
        );

        expect(screen.queryByTestId('knowledge-missing-presets-kn-char-filled')).toBeNull();
        expect(screen.queryByTestId('knowledge-sample-hint-kn-char-filled')).toBeNull();
        // All twelve sample slots render: the server's maximum is 24, well past the guidance aim.
        expect(screen.getByTestId('knowledge-dialogue-count-kn-char-filled').textContent).toBe('12 lines');
    });

    it('names only a location’s missing presets and never prints a sample-dialogue hint', () => {
        render(<KnowledgePane category="locations" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-loc-road" />);

        expect(screen.getByTestId('knowledge-missing-presets-kn-loc-road').textContent).toBe(
            'Missing preset categories: Description, Geography, Chronology, Population.'
        );
        expect(screen.queryByTestId('knowledge-sample-hint-kn-loc-road')).toBeNull();
    });

    it('prints no preset lines for Items and Skills', () => {
        const items = render(
            <KnowledgePane category="items" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-item-bell" />
        );

        expect(items.container.querySelector('[data-testid^="knowledge-missing-presets-"]')).toBeNull();
        expect(items.container.querySelector('[data-testid^="knowledge-sample-hint-"]')).toBeNull();
        items.unmount();

        const skills = render(
            <KnowledgePane category="skills" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-skill-surveying" />
        );

        expect(skills.container.querySelector('[data-testid^="knowledge-missing-presets-"]')).toBeNull();
        expect(skills.container.querySelector('[data-testid^="knowledge-sample-hint-"]')).toBeNull();
    });

    it('explains the character and location presets in their empty states, and only there', () => {
        const empty = {
            characters: [],
            locations: [],
            items: [],
            skills: []
        };

        const characters = render(
            <KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame({ entries: empty })} actions={{}} />
        );

        expect(screen.getByTestId('knowledge-empty-presets').textContent).toBe(
            'Presets: Description (short — who they are at a glance) · Appearance (full — what they look like) · Temperament (full — how they behave under pressure) · Goal (what they are driving at) · Voice (speech patterns plus a dozen sample lines) · Chronology (timeline — how they change across the book). Related: Current state · Relationships · Aliases.'
        );
        // The shelf's existing copy is untouched; the preset line is a SECOND paragraph.
        expect(characters.container.querySelector('.kn-empty-hint')?.textContent).toContain('Characters are the people');
        characters.unmount();

        const locations = render(
            <KnowledgePane category="locations" knowledge={fixtureKnowledgeFrame({ entries: empty })} actions={{}} />
        );

        expect(screen.getByTestId('knowledge-empty-presets').textContent).toBe(
            'Presets: Description (what the place is) · Geography (where it sits and how it is laid out) · Chronology (timeline — how the place changes) · Population (scale-dependent — who is there). Related: Atmosphere · Inhabitants · Notable sites · Access · Dangers · Rules · Economy.'
        );
        locations.unmount();

        for (const category of ['items', 'skills'] as const) {
            const shelf = render(
                <KnowledgePane category={category} knowledge={fixtureKnowledgeFrame({ entries: empty })} actions={{}} />
            );

            expect(shelf.container.querySelector('[data-testid="knowledge-empty-presets"]')).toBeNull();
            shelf.unmount();
        }
    });

    it('reports optional related fields only when asked, matches keys case-insensitively and never reports Items/Skills', () => {
        const curator = fixtureKnowledgeEntries().characters.find((row) => row.id === 'kn-char-curator')!;
        const item = fixtureKnowledgeEntries().items.find((row) => row.id === 'kn-item-bell')!;

        expect(missingPresetFields(curator).map((preset) => preset.key)).toEqual([
            'description',
            'appearance',
            'temperament',
            'goal',
            'chronology'
        ]);
        // The optional related fields are reported only on request; `aliases` is already present, so it is not
        // in either list, while `current_state`/`relationships` join the wider report.
        expect(missingPresetFields(curator, { includeOptional: true }).map((preset) => preset.key)).toEqual([
            'description',
            'appearance',
            'temperament',
            'goal',
            'chronology',
            'current_state',
            'relationships'
        ]);
        // A capitalised key is the same category (the server compares the same way), and a duplicate key still
        // counts as the category being present rather than as a second fact to complain about.
        const capitalised = {
            ...curator,
            fields: [
                { key: 'Goal', value: 'One goal.' },
                { key: 'goal', value: 'The same goal, written twice.' },
                { key: 'dialogue_sample_1', value: 'A line.' }
            ]
        };

        expect(missingPresetFields(capitalised).map((preset) => preset.key)).toEqual([
            'description',
            'appearance',
            'temperament',
            'voice',
            'chronology'
        ]);
        expect(missingPresetFields(item)).toEqual([]);
        // The source-hiding rule is per kind: the two prose shelves hide, the two record shelves keep.
        expect(showsInlineSources('characters')).toBe(false);
        expect(showsInlineSources('locations')).toBe(false);
        expect(showsInlineSources('items')).toBe(true);
        expect(showsInlineSources('skills')).toBe(true);
    });
});

// ---------------------------------------------------------------------------
// R1/R2 (2026-12-01) — THE DIRECTIVES ASK FOR THE PRESET CATEGORIES
//
// `start`/`update` are sent verbatim to the Editor (`POST /stories/:id/directives`), so a sentence that still
// asks for `want`/`need`/`arc` (or `what_happens`/`how_it_reads`/`forbids`) makes the Editor build rows the
// missing-preset guidance then reports as incomplete. These tests pin the exact sentences and prove the legacy
// keys and a `references` section are gone from them; Items/Skills copy is not part of this change.
// ---------------------------------------------------------------------------
describe('the Knowledge pane — directives name the preset categories (R1/R2)', () => {
    const empty = { characters: [], locations: [], items: [], skills: [] };
    const CHARACTER_START =
        'Build the workspace Characters: for each major figure, record name, description, appearance, temperament, goal, voice (speech patterns and at least a dozen sample dialogue lines), and chronology — the timeline of how they change (D-9).';
    const CHARACTER_UPDATE =
        'Update the workspace Characters from the current Summary: keep every established description, appearance, temperament, goal and chronology that still holds, and revise their voice and the state they carry now where the story has moved.';
    const LOCATION_START =
        'Build the workspace Locations: for each place the books move through, record description, geography, chronology, and population at the place’s own scale — a house’s residents, a town’s demographics and institutions, a continent’s peoples and nations — plus the related fields it needs: atmosphere, inhabitants, notable sites, access, dangers, rules and economy.';
    const LOCATION_UPDATE =
        'Update the workspace Locations from the current Summary: keep every established description, geography, chronology and population that still holds, and revise the related fields — atmosphere, access, dangers, rules and economy — where the story has moved.';

    it('builds and updates Characters by description, appearance, temperament, goal, voice and chronology', () => {
        const harness = fixtureActions();
        const start = render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame({ entries: empty })}
                actions={harness.actions}
                storyId="s1"
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Start Characters' }));

        expect(harness.calls.sendDirective).toEqual([['s1', CHARACTER_START]]);
        // The old instruction's categories and a `references` section never go to the Editor.
        expect(CHARACTER_START).not.toMatch(/\bwant\b|\bneed\b|\barc\b|references/i);
        expect(CHARACTER_UPDATE).not.toMatch(/\bwant\b|\bneed\b|\barc\b|references/i);
        start.unmount();

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={harness.actions}
                storyId="s1"
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Update Characters' }));

        expect(harness.calls.sendDirective).toEqual([
            ['s1', CHARACTER_START],
            ['s1', CHARACTER_UPDATE]
        ]);
    });

    it('builds and updates Locations by description, geography, chronology and scale-aware population', () => {
        const harness = fixtureActions();
        const start = render(
            <KnowledgePane
                category="locations"
                knowledge={fixtureKnowledgeFrame({ entries: empty })}
                actions={harness.actions}
                storyId="s1"
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Start Locations' }));

        expect(harness.calls.sendDirective).toEqual([['s1', LOCATION_START]]);
        // The old instruction's categories never go to the Editor.
        expect(LOCATION_START).not.toMatch(/\bwhat_happens\b|\bhow_it_reads\b|\bforbids\b|references/i);
        expect(LOCATION_UPDATE).not.toMatch(/\bwhat_happens\b|\bhow_it_reads\b|\bforbids\b|references/i);
        start.unmount();

        render(
            <KnowledgePane
                category="locations"
                knowledge={fixtureKnowledgeFrame()}
                actions={harness.actions}
                storyId="s1"
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Update Locations' }));

        expect(harness.calls.sendDirective).toEqual([
            ['s1', LOCATION_START],
            ['s1', LOCATION_UPDATE]
        ]);
    });
});

describe('the Knowledge pane — downloads are built from records (T11)', () => {
    it('downloads the selected character as JSON through an object URL and revokes it', () => {
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:character');
        const revokeObjectURL = vi.fn();
        const downloads: string[] = [];
        const clickDownload = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(function (this: HTMLAnchorElement) {
                downloads.push(this.download);
            });

        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={{}}
                storyId="s1"
                selectedRef="kn-char-hale"
            />
        );

        fireEvent.click(screen.getByTestId('knowledge-export-kn-char-hale'));

        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:character');
        expect(clickDownload).toHaveBeenCalledTimes(1);
        // The filename names the scope, workspace and entry, so two downloads cannot overwrite silently.
        expect(downloads).toEqual(['knowledge-character-s1-hale.json']);
    });

    it('names a location download as a location, not a character (R8)', () => {
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:location');
        const revokeObjectURL = vi.fn();
        const downloads: string[] = [];
        const clickDownload = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(function (this: HTMLAnchorElement) {
                downloads.push(this.download);
            });

        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

        render(
            <KnowledgePane
                category="locations"
                knowledge={fixtureKnowledgeFrame()}
                actions={{}}
                storyId="s1"
                selectedRef="kn-loc-stack"
            />
        );

        fireEvent.click(screen.getByTestId('knowledge-export-kn-loc-stack'));

        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:location');
        expect(clickDownload).toHaveBeenCalledTimes(1);
        // The filename's second part is the document's scope, so `location` here proves the scope fix.
        expect(downloads).toEqual(['knowledge-location-s1-the-sealed-stack.json']);
    });

    it('downloads the whole workspace from the header even when one shelf is selected', () => {
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:workspace');
        const revokeObjectURL = vi.fn();
        const downloads: string[] = [];
        const clickDownload = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(function (this: HTMLAnchorElement) {
                downloads.push(this.download);
            });

        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

        render(
            <KnowledgePane
                category="skills"
                knowledge={fixtureKnowledgeFrame()}
                actions={{}}
                storyId="s1"
                selectedRef="kn-skill-indexing"
            />
        );

        fireEvent.click(screen.getByTestId('knowledge-export-workspace'));

        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:workspace');
        expect(clickDownload).toHaveBeenCalledTimes(1);
        expect(downloads).toEqual(['knowledge-workspace-s1.json']);
    });
});

describe('the Knowledge pane — typed links and backlinks (T11)', () => {
    it('navigates an outgoing link by the EXACT target pair', () => {
        const onSelect = vi.fn();

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={{}}
                selectedRef="kn-char-hale"
                onSelect={onSelect}
            />
        );

        const link = screen.getByTestId('knowledge-link-kn-char-hale-locations-kn-loc-stack');

        expect(link.getAttribute('data-target-kind')).toBe('locations');
        expect(link.getAttribute('data-target-id')).toBe('kn-loc-stack');
        expect(link.textContent).toBe('The sealed stack · Locations');

        fireEvent.click(link);

        expect(onSelect).toHaveBeenCalledWith({ panel: 'locations', ref: 'kn-loc-stack' });
    });

    it('prints a missing target with its id, non-clickable, and never borrows a same-named row', () => {
        render(
            <KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-curator" />
        );

        const missing = screen.getByTestId('knowledge-link-kn-char-curator-characters-kn-char-missing');

        // The span, not a button: the target is absent and the desk does not invent a row.
        expect(missing.tagName).toBe('SPAN');
        expect(missing.getAttribute('data-state')).toBeNull();
        expect(missing.parentElement?.getAttribute('data-state')).toBe('missing');
        expect(missing.textContent).toBe('Characters · kn-char-missing — unavailable');
    });

    it('derives backlinks by scanning the frame, and each one navigates to its source', () => {
        const onSelect = vi.fn();

        render(
            <KnowledgePane
                category="locations"
                knowledge={fixtureKnowledgeFrame()}
                actions={{}}
                selectedRef="kn-loc-stack"
                onSelect={onSelect}
            />
        );

        const stack = screen.getByTestId('knowledge-entry-kn-loc-stack');

        expect(
            Array.from(stack.querySelectorAll<HTMLElement>('[data-testid^="knowledge-backlink-"]')).map((row) => ({
                id: row.dataset.sourceId,
                kind: row.dataset.sourceKind,
                text: row.textContent
            }))
        ).toEqual([
            { id: 'kn-char-hale', kind: 'characters', text: 'Hale · Characters' },
            { id: 'kn-char-curator', kind: 'characters', text: 'The Curator · Characters' },
            { id: 'kn-skill-indexing', kind: 'skills', text: 'Index reading · Skills' }
        ]);

        const hale = stack.querySelector<HTMLElement>('[data-testid="knowledge-backlink-kn-loc-stack-kn-char-hale"]')!;

        fireEvent.click(hale);

        expect(onSelect).toHaveBeenCalledWith({ panel: 'characters', ref: 'kn-char-hale' });
    });

    it('separates an unread frame from a landed miss, and never crosses shelves for a shared id', () => {
        expect(
            resolveKnowledgeTarget(fixtureKnowledgeFrame({ entries: null }), 'items', 'kn-item-bell')
        ).toEqual({ state: 'unread' });

        // The id EXISTS on another shelf, but the address is the pair: Items does not borrow the skill.
        expect(resolveKnowledgeTarget(fixtureKnowledgeFrame(), 'items', 'kn-skill-surveying')).toEqual({
            state: 'missing'
        });
        expect(resolveKnowledgeTarget(fixtureKnowledgeFrame(), 'items', 'kn-item-bell').state).toBe('resolved');
    });

    it('does not claim a target is missing before the read landed', () => {
        const requests = [
            ...fixtureKnowledgeFrame().requests,
            {
                ...fixtureKnowledgeFrame().requests[0]!,
                id: 'kreq-unread',
                entry_id: 'kn-item-bell',
                target_id: 'kn-item-bell'
            }
        ];

        render(<KnowledgeRequestList requests={requests} knowledge={fixtureKnowledgeFrame({ entries: null })} />);

        const entry = screen.getByTestId('knowledge-request-entry-kreq-unread');

        expect(entry.getAttribute('data-state')).toBe('unread');
        expect(entry.textContent).toBe('→ kn-item-bell — not read yet');
        expect(entry.textContent).not.toContain('unavailable');
    });
});

describe('the Knowledge pane — deletion is two steps and never optimistic (T11)', () => {
    it('does not call the delete verb until Confirm, and Cancel restores the arm', () => {
        const harness = fixtureActions();

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={harness.actions}
                storyId="s1"
                selectedRef="kn-char-hale"
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Delete character' }));

        // Armed: the sentence names what leaves and the row is still on screen.
        expect(screen.getByText('Delete “Hale” from this workspace? The other characters stay.')).toBeTruthy();
        expect(harness.calls.deleteKnowledge).toBeUndefined();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
        expect(harness.calls.deleteKnowledge).toBeUndefined();

        // The second run confirms, and the exact address travels: workspace, shelf, entry id, revision.
        fireEvent.click(screen.getByRole('button', { name: 'Delete character' }));
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        expect(harness.calls.deleteKnowledge).toEqual([['s1', 'characters', 'kn-char-hale', 1]]);
    });

    it('resets the selection to the shelf only after the selected row is deleted', async () => {
        const harness = fixtureActions();
        const onSelect = vi.fn();

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={harness.actions}
                storyId="s1"
                selectedRef="kn-char-hale"
                onSelect={onSelect}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Delete character' }));
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        await Promise.resolve();

        expect(onSelect).toHaveBeenCalledWith({ panel: 'characters' });
    });

    it('preserves the row, the selection and the server sentence when the route refuses', async () => {
        const harness = fixtureActions();
        const onSelect = vi.fn();

        harness.actions.deleteKnowledge = vi.fn(async () => ({
            ok: false as const,
            error: 'the deciding entry cannot be deleted while a request holds it'
        }));

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame()}
                actions={harness.actions}
                storyId="s1"
                selectedRef="kn-char-hale"
                onSelect={onSelect}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Delete character' }));
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        expect(await screen.findByTestId('knowledge-delete-error')).toBeTruthy();
        expect(screen.getByTestId('knowledge-delete-error').textContent).toBe(
            'the deciding entry cannot be deleted while a request holds it'
        );
        // Nothing moved: the selected card is still rendered and the pane did not ask for the shelf.
        expect(screen.getByTestId('knowledge-entry-kn-char-hale')).toBeTruthy();
        expect(onSelect).not.toHaveBeenCalled();
    });
});

describe('the Knowledge pane — requests navigate by exact target (T11)', () => {
    it('opens the fulfilled entry and the typed target when each is in the frame', () => {
        const onSelect = vi.fn();

        render(
            <KnowledgeRequestList
                requests={fixtureKnowledgeFrame().requests}
                knowledge={fixtureKnowledgeFrame()}
                onSelect={onSelect}
            />
        );

        fireEvent.click(screen.getByTestId('knowledge-request-entry-kreq-bell'));
        fireEvent.click(screen.getByTestId('knowledge-request-target-kreq-archive'));

        expect(onSelect.mock.calls).toEqual([
            [{ panel: 'items', ref: 'kn-item-bell' }],
            [{ panel: 'locations', ref: 'kn-loc-stack' }]
        ]);
    });

    it('prints a missing target with its id and does not make it clickable', () => {
        render(
            <KnowledgeRequestList
                requests={fixtureKnowledgeFrame().requests}
                knowledge={fixtureKnowledgeFrame()}
            />
        );

        const missing = screen.getByTestId('knowledge-request-target-kreq-ledger');

        expect(missing.tagName).toBe('SPAN');
        expect(missing.getAttribute('data-state')).toBe('missing');
        expect(missing.textContent).toBe('→ kn-item-ledger — unavailable');
    });
});

// ---------------------------------------------------------------------------
// T6 (2026-12-01) — THE STANDALONE RESEARCH REQUESTS DESTINATION
//
// The queue moved out of the four shelf panes and onto one rail destination. The list itself is pinned above
// (`KnowledgeRequestList`); this block pins the PANE that hosts it: the heading the rail row names, the same rows in
// the same order, and the unread frame that must not be painted as "Nothing requested yet".
// ---------------------------------------------------------------------------
describe('the Research Requests destination (T6)', () => {
    it('renders the cross-kind queue and keeps its exact-address links navigable', () => {
        const onSelect = vi.fn();

        render(<ResearchRequestsPane knowledge={fixtureKnowledgeFrame()} onSelect={onSelect} />);

        expect(screen.getByRole('region', { name: 'Research Requests' })).toBeTruthy();
        expect(screen.getByTestId('knowledge-requests-pane').getAttribute('data-requests-state')).toBe('landed');
        expect(
            Array.from(document.querySelectorAll<HTMLElement>('.kn-request')).map((row) => row.getAttribute('data-testid'))
        ).toEqual(fixtureKnowledgeRequests().map((request) => `knowledge-request-${request.id}`));

        fireEvent.click(screen.getByTestId('knowledge-request-entry-kreq-bell'));

        expect(onSelect).toHaveBeenCalledWith({ panel: 'items', ref: 'kn-item-bell' });
    });

    it('says the requests read is in flight instead of claiming an empty queue', () => {
        // Entries LANDED, requests still unknown: the old inference from `entries` would have printed the empty state
        // here. The request route's own state says pending, and that is the only sentence the pane may print.
        render(
            <ResearchRequestsPane
                knowledge={fixtureKnowledgeFrame({ requests: [], requestsLanded: false, requestsError: null })}
            />
        );

        expect(screen.getByTestId('knowledge-requests-pane').getAttribute('data-requests-state')).toBe('pending');
        expect(screen.getByTestId('knowledge-requests-pending').textContent).toBe(
            'reading the workspace’s research requests…'
        );
        // No list, and therefore no "Nothing requested yet" claim over a read the desk never saw.
        expect(screen.queryByTestId('knowledge-requests')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests-empty')).toBeNull();
    });

    it('prints the request route’s sentence when that read refused, with the entries landed', () => {
        render(
            <ResearchRequestsPane
                knowledge={fixtureKnowledgeFrame({
                    // Entries landed and requests stale/empty: only the REQUEST state may decide what this pane says.
                    requests: [],
                    requestsLanded: false,
                    requestsError: 'the request route refused: 503'
                })}
            />
        );

        expect(screen.getByTestId('knowledge-requests-pane').getAttribute('data-requests-state')).toBe('refused');
        expect(screen.getByTestId('knowledge-requests-error').textContent).toBe(
            'Research requests unread: the request route refused: 503'
        );
        expect(screen.queryByTestId('knowledge-requests-pending')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests-empty')).toBeNull();
    });

    it('shows the request rows when the ENTRIES route refused, because that is a different route', () => {
        // THE CROSS-STATE THE OLD PANE GOT WRONG (`state.knowledge.test.ts` pins it): entries refused, requests
        // answered. The request list is intact and must render; the entries refusal belongs to the shelf panes.
        render(
            <ResearchRequestsPane
                knowledge={fixtureKnowledgeFrame({
                    entries: null,
                    error: 'the knowledge route refused s1',
                    requests: fixtureKnowledgeRequests(),
                    requestsLanded: true,
                    requestsError: null
                })}
            />
        );

        expect(screen.getByTestId('knowledge-requests-pane').getAttribute('data-requests-state')).toBe('landed');
        expect(screen.queryByTestId('knowledge-requests-error')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests-pending')).toBeNull();
        expect(
            Array.from(document.querySelectorAll<HTMLElement>('.kn-request')).map((row) => row.getAttribute('data-testid'))
        ).toEqual(fixtureKnowledgeRequests().map((request) => `knowledge-request-${request.id}`));
    });

    it('shows the request refusal even with rows from an earlier read still on the frame', () => {
        // The failure is about the LATEST read, not about the rows an earlier one delivered. The pane says the queue
        // is unread rather than presenting stale rows as current; the rows stay on the frame for the next good read.
        render(
            <ResearchRequestsPane
                knowledge={fixtureKnowledgeFrame({
                    entries: fixtureKnowledgeEntries(),
                    requests: fixtureKnowledgeRequests(),
                    requestsLanded: false,
                    requestsError: 'the request route refused s1'
                })}
            />
        );

        expect(screen.getByTestId('knowledge-requests-error').textContent).toBe(
            'Research requests unread: the request route refused s1'
        );
        expect(document.querySelectorAll('.kn-request')).toHaveLength(0);
    });

    it('shows the empty queue only after a successful empty requests read', () => {
        render(<ResearchRequestsPane knowledge={fixtureKnowledgeFrame({ requests: [] })} />);

        expect(screen.getByTestId('knowledge-requests-pane').getAttribute('data-requests-state')).toBe('landed');
        expect(screen.getByTestId('knowledge-requests-empty')).toBeTruthy();
        expect(screen.queryByTestId('knowledge-requests-pending')).toBeNull();
        expect(screen.queryByTestId('knowledge-requests-error')).toBeNull();
    });
});

// ---------------------------------------------------------------------------
// T6 (2026-12-01) — THE SAMPLE DIALOGUE BLOCK
//
// `voice` is the style and `dialogue_sample_1..24` are the lines. The block quotes them in numeric order, labels each
// line sourced/derived from its OWN field sources, and the generic field list never prints the samples again. The
// legacy object arm is rendered as a deterministic key/value list rather than `[object Object]`; a character from
// before the samples (the fixture's Hale) is untouched.
// ---------------------------------------------------------------------------
describe('the Knowledge pane — sample dialogue (T6)', () => {
    const base = fixtureKnowledgeEntries();
    const dialogueEntry = {
        ...base.characters[0]!,
        id: 'kn-char-dialogue',
        name: 'Mira',
        fields: [
            // Sampling order is deliberately NOT the display order: `dialogue_sample_1` must sort before this one even
            // though the wire carries it later. The block's order is numeric, never the fields array's order.
            { key: 'dialogue_sample_2', value: 'The bell is not a warning. It is a bill.' },
            { key: 'want', value: 'Wants the crossing closed.' },
            {
                key: 'dialogue_sample_1',
                value: 'You’ll wait for the water, or you’ll wait for me.',
                sources: [
                    {
                        url_or_title: 'Harbour Gauge Table 1911',
                        claim: 'The 1911 gauge table records the flood year at the harbour mouth.',
                        accessed_at: '2026-11-01T00:00:00.000Z'
                    }
                ]
            },
            { key: 'voice', value: 'Short, dry, answers in questions.' },
            // A row written by an older build: an object sample. Printed, labelled, never unpacked as a second schema.
            { key: 'dialogue_sample_3', value: { line: 'Third line', speaker: 'Mira' } }
        ]
    };

    function renderDialogue() {
        const frame = fixtureKnowledgeFrame({ entries: { ...base, characters: [dialogueEntry] } });

        return render(
            <KnowledgePane category="characters" knowledge={frame} actions={{}} selectedRef="kn-char-dialogue" />
        );
    }

    it('quotes the samples in numeric order with sourced/derived evidence and the voice stated once', () => {
        renderDialogue();

        const block = screen.getByTestId('knowledge-dialogue-kn-char-dialogue');

        expect(block.getAttribute('aria-label')).toBe('Sample dialogue');
        expect(screen.getByTestId('knowledge-dialogue-count-kn-char-dialogue').textContent).toBe('3 lines');
        expect(screen.getByTestId('knowledge-dialogue-voice-kn-char-dialogue').textContent).toBe(
            'VoiceShort, dry, answers in questions.'
        );

        const lines = Array.from(block.querySelectorAll<HTMLElement>('.kn-dialogue-line')).map((line) => ({
            id: line.getAttribute('data-testid'),
            sample: line.getAttribute('data-sample'),
            position: line.getAttribute('data-position'),
            order: line.querySelector('.kn-dialogue-order')?.textContent,
            text: line.querySelector('.kn-dialogue-text')?.textContent,
            evidence: line.querySelector('.kn-dialogue-evidence')?.textContent,
            state: line.getAttribute('data-source')
        }));

        // The sample keys sort numerically, while the TEST ID is keyed by the wire position (the duplicate-key guard).
        expect(lines).toEqual([
            {
                id: 'knowledge-dialogue-line-kn-char-dialogue-2',
                sample: '1',
                position: '2',
                order: '1',
                text: '“You’ll wait for the water, or you’ll wait for me.”',
                evidence: 'sourced',
                state: 'sourced'
            },
            {
                id: 'knowledge-dialogue-line-kn-char-dialogue-0',
                sample: '2',
                position: '0',
                order: '2',
                text: '“The bell is not a warning. It is a bill.”',
                evidence: 'derived',
                state: 'derived'
            },
            {
                id: 'knowledge-dialogue-line-kn-char-dialogue-4',
                sample: '3',
                position: '4',
                order: '3',
                text: 'LineThird lineSpeakerMira',
                evidence: 'derived',
                state: 'derived'
            }
        ]);

        // R3 (2026-12-01) — the sourced line keeps its `sourced` evidence word (above) but Characters hide the
        // citation list itself, like every other character field.
        expect(screen.queryByTestId('knowledge-dialogue-sources-kn-char-dialogue-2')).toBeNull();
        expect(screen.queryByTestId('knowledge-dialogue-sources-kn-char-dialogue-0')).toBeNull();
        // No `[object Object]` anywhere, including the legacy object sample.
        expect(block.textContent).not.toContain('[object Object]');
    });

    it('never repeats the samples as generic fields, and keeps an old character card unchanged', () => {
        renderDialogue();

        const card = screen.getByTestId('knowledge-entry-kn-char-dialogue');

        // `voice` and the three samples are the block's; the generic field list keeps only `want`.
        expect(Array.from(card.querySelectorAll<HTMLElement>('.kn-field')).map((field) => field.dataset.fieldKey)).toEqual(
            ['want']
        );
        expect(card.querySelector('[data-field-key="voice"]')).toBeNull();
        expect(card.querySelector('[data-testid="knowledge-fields-empty-kn-char-dialogue"]')).toBeNull();

        // AN OLD ROW IS UNCHANGED: Hale carries `voice` and no samples, so she has no dialogue block and keeps her
        // field list exactly as the first test in this file pins it.
        const { unmount } = render(
            <KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-hale" />
        );

        expect(screen.queryByTestId('knowledge-dialogue-kn-char-hale')).toBeNull();
        expect(screen.getByTestId('knowledge-entry-kn-char-hale').querySelector('[data-field-key="voice"]')).toBeTruthy();
        unmount();
    });

    /**
     * THE SERVER'S SLOT LIST, NOT "ANY NUMBER". `dialogue-fields.ts` recognizes `dialogue_sample_1..24`
     * (case-insensitively) and `voice` (through its lowercased key map). R5 (2026-12-01) raised the maximum from
     * three to twenty-four for the "dozen sample dialogue" brief; a key past the last slot is ordinary data the
     * runtime never reads as dialogue, so the desk may not promote it to a special line either. A capitalised
     * `Voice` must still be the style line, because the server's map would resolve it.
     */
    it('matches the server convention: case-insensitive keys, slots 1..24', () => {
        const entry = {
            ...base.characters[0]!,
            id: 'kn-char-convention',
            name: 'Convention',
            fields: [
                { key: 'Voice', value: 'Dry, clipped.' },
                { key: 'DIALOGUE_SAMPLE_1', value: 'First line.' },
                { key: 'Dialogue_Sample_2', value: 'Second line.' },
                // The LAST agreed slot is still a sample line.
                { key: 'dialogue_sample_24', value: 'Last allowed slot.' },
                // PAST the last slot: it stays an ordinary field (the runtime ignores it as dialogue).
                { key: 'dialogue_sample_25', value: 'Past the maximum.' }
            ]
        };

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame({ entries: { ...base, characters: [entry] } })}
                actions={{}}
                selectedRef="kn-char-convention"
            />
        );

        const card = screen.getByTestId('knowledge-entry-kn-char-convention');
        const block = screen.getByTestId('knowledge-dialogue-kn-char-convention');

        // `Voice` is the style line, not a generic field repeated beside the block.
        expect(screen.getByTestId('knowledge-dialogue-voice-kn-char-convention').textContent).toBe('VoiceDry, clipped.');
        expect(card.querySelector('[data-field-key="Voice"]')).toBeNull();
        // The two capitalised sample keys and the 24th slot are sample lines, in numeric order.
        expect(
            Array.from(block.querySelectorAll<HTMLElement>('.kn-dialogue-line')).map((line) => ({
                sample: line.getAttribute('data-sample'),
                position: line.getAttribute('data-position'),
                text: line.querySelector('.kn-dialogue-text')?.textContent
            }))
        ).toEqual([
            { sample: '1', position: '1', text: '“First line.”' },
            { sample: '2', position: '2', text: '“Second line.”' },
            { sample: '24', position: '3', text: '“Last allowed slot.”' }
        ]);
        // `dialogue_sample_25` was NOT promoted: it is printed by the generic field list, under its wire key.
        expect(card.querySelector('[data-field-key="dialogue_sample_25"]')?.textContent).toContain('Past the maximum.');
        expect(card.querySelectorAll('.kn-dialogue-line')).toHaveLength(3);
    });

    /**
     * DUPLICATE SAMPLE KEYS. Two fields can carry the same key (the wire preserves duplicates, and the desk must not
     * silently merge them). Numbered by key they are two "1"s, so React keys and test ids must use the ORIGINAL wire
     * position; otherwise one line replaces the other in the DOM and the test ids collide.
     */
    it('keeps two fields with the same sample key as two distinct rows', () => {
        const entry = {
            ...base.characters[0]!,
            id: 'kn-char-duplicate',
            name: 'Duplicate',
            fields: [
                { key: 'dialogue_sample_1', value: 'First take.' },
                { key: 'Dialogue_Sample_1', value: 'Second take.' }
            ]
        };

        render(
            <KnowledgePane
                category="characters"
                knowledge={fixtureKnowledgeFrame({ entries: { ...base, characters: [entry] } })}
                actions={{}}
                selectedRef="kn-char-duplicate"
            />
        );

        const lines = Array.from(
            screen
                .getByTestId('knowledge-dialogue-kn-char-duplicate')
                .querySelectorAll<HTMLElement>('.kn-dialogue-line')
        ).map((line) => ({
            id: line.getAttribute('data-testid'),
            sample: line.getAttribute('data-sample'),
            position: line.getAttribute('data-position'),
            text: line.querySelector('.kn-dialogue-text')?.textContent
        }));

        expect(lines).toEqual([
            {
                id: 'knowledge-dialogue-line-kn-char-duplicate-0',
                sample: '1',
                position: '0',
                text: '“First take.”'
            },
            {
                id: 'knowledge-dialogue-line-kn-char-duplicate-1',
                sample: '1',
                position: '1',
                text: '“Second take.”'
            }
        ]);
        // The test ids are unique even though both lines print the number 1.
        expect(new Set(lines.map((line) => line.id)).size).toBe(2);
        expect(screen.getByTestId('knowledge-dialogue-count-kn-char-duplicate').textContent).toBe('2 lines');
    });
});
