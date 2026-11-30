// T11 — THE STRUCTURED KNOWLEDGE PANE, pinned where the Author reads it.
//
// This suite is deliberately about the RECORD, not the rail: field order, every JSON arm, citations,
// typed links and their derived inverse, the two-step delete, and the requests list's exact-target
// navigation. The rail's entity children are pinned in `StoryOutline.test.tsx` and the whole desk's
// wiring in `StorylineApp.knowledge.test.tsx`; this file is the renderer's own contract.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorkspaceKnowledgeCategory } from '../../types';
import { fixtureActions, fixtureKnowledgeEntries, fixtureKnowledgeFrame } from '../testing/story-fixtures';
import { resolveKnowledgeTarget } from '../knowledge-links';
import { KnowledgePane, KnowledgeRequestList } from './knowledge-pane';

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the Knowledge pane — structured fields (T11)', () => {
    it('renders fields in deterministic order and every JsonValue arm without crashing', () => {
        render(<KnowledgePane category="characters" knowledge={fixtureKnowledgeFrame()} actions={{}} selectedRef="kn-char-hale" />);

        const card = screen.getByTestId('knowledge-entry-kn-char-hale');

        // Canonical keys first in the product's reading order; unknown keys after them alphabetically.
        expect(Array.from(card.querySelectorAll<HTMLElement>('.kn-field')).map((field) => field.dataset.fieldKey)).toEqual([
            'want',
            'need',
            'arc',
            'voice',
            'state_now',
            'aliases',
            'case_open',
            'marks',
            'secret'
        ]);
        // The key is humanized for display but never rewritten in the DOM hook above.
        expect(card.querySelector('[data-field-key="state_now"] .kn-field-key')?.textContent).toBe('State now');

        // string, array, boolean and null in one card.
        expect(card.querySelector('[data-field-key="want"] .kn-value')?.textContent).toBe(
            'Wants the sealed stack opened.'
        );
        expect(
            Array.from(card.querySelectorAll('[data-field-key="aliases"] .kn-value-list-item')).map(
                (item) => item.textContent
            )
        ).toEqual(['H. Vale', 'the reader', 'the second archivist']);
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

    it('shows the summary, importance, attribution, provenance, request and field sources', () => {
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
        // The citation is printed under the field it backs, with the claim quoted and the access time.
        expect(card.querySelector('[data-testid="knowledge-field-sources-method"]')?.textContent).toContain(
            'Harbour Gauge Table 1911'
        );
        expect(card.querySelector('[data-testid="knowledge-field-sources-method"]')?.textContent).toContain(
            'The 1911 gauge table records the flood year at the harbour mouth.'
        );
        // Both export affordances are on the surface: one row, and the whole workspace from the header.
        expect(screen.getByTestId('knowledge-export-kn-char-vance').textContent).toBe('Export character');
        expect(screen.getByTestId('knowledge-export-workspace').textContent).toBe('Export workspace Knowledge');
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
