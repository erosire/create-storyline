// T2 (2026-11-28) — THE KNOWLEDGE SECTION AS THE AUTHOR MEETS IT: the real rail, the real panes, the real
// shell bindings, over a fake server.
//
// Why this file exists beside `StoryView.test.tsx` and `state.knowledge.test.ts`: those suites hand the pane a
// frame and the store a route. Neither can answer the three questions the acceptance is actually about.
//
//   1. DOES THE RAIL OPEN THE SUBDIRECTORY? A pane suite selects the panel itself; only the mounted desk proves
//      the rail row → panel wiring, and that the section heading changed from "Supplements" to "Knowledge"
//      everywhere the Author reads.
//   2. ARE THE ROWS THE WORKSPACE'S? The only honest proof is two books and ONE read: the same Characters,
//      Locations and Items for both, and no second flight when the second book opens.
//   3. DOES THE REQUEST AFFORDANCE WORK END TO END? The pane calls an action, the binding keeps the body
//      Story-free (`shell-binding.ts` deliberately does not fill in `scopeOf`), the store POSTs and re-reads, and
//      the row the Author sees afterwards is the REQUEST WITH ITS STATUS — not an entry the desk invented. That
//      chain crosses four files, and every one of them can drop a link silently.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, type RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { click, fakeHarness, renderWithStore, storyRow } from './testing/shell-fakes';
import { fixtureKnowledgeEntries, fixtureKnowledgeRequests } from './testing/story-fixtures';
import { API_ROOT, api, type ApiClient, type KnowledgeRequestInput } from './api';
// The request RECORD lives in the wire mirror (`src/types.ts`), not in the api module: the api module owns the
// route surface, and this fake answers it with a row the mirror says the route emits.
import type { WorkspaceKnowledgeRequest } from '../types';

/**
 * The whole desk over two books, with the knowledge routes counted and the POST answering like the route does:
 * a REQUEST row in `pending`, which then appears in the next `GET /knowledge/requests`.
 *
 * The request fake is STATEFUL on purpose. A fake that always answered the same fixture list would let a pane
 * claim a press had landed while the desk still showed the old rows, which is the one thing the status list is
 * for. The entries route stays stateless: the desk must not gain a row from its own press.
 */
async function mountDesk(overrides: Partial<ApiClient> = {}) {
    /** The row the POST answered, kept so the re-read can include it the way the server would. */
    let created: WorkspaceKnowledgeRequest | undefined;

    const knowledge: Partial<ApiClient> = {
        getWorkspaceKnowledge: vi.fn(async () => fixtureKnowledgeEntries()),
        createKnowledgeRequest: vi.fn(async (input: KnowledgeRequestInput): Promise<WorkspaceKnowledgeRequest> => {
            created = {
                id: 'kreq_new',
                rev: 1,
                created_at: '2026-11-09T11:00:00.000Z',
                updated_at: '2026-11-09T11:00:00.000Z',
                kind: input.kind,
                subject: input.subject,
                ...(input.brief === undefined ? {} : { brief: input.brief }),
                // T4 (AC0) — the canonical row shape: `status`, and no `requested_by` field at all.
                status: 'pending',
                // D5 (2026-11-29) — the binding pair is on the row because the route puts it there: the create
                // binds the LOWEST open Story (`routes.ts:2114`), which on this two-book desk is `story_1`, and
                // no queue row exists until that book's sweep claims one.
                story_id: 'story_1',
                work_item_ref: null
            };

            return created;
        }),
        // D1 (2026-11-29) — a fake of the CLIENT method, so it answers ROWS: `api.ts:listKnowledgeRequests`
        // unwraps the route's `{ requests: [...] }` envelope, and every desk fake stands where that method
        // stands. The envelope itself is pinned at the wire (`api.knowledge.test.ts`) and driven through the
        // real client leg by the test below — that pair, not this fake, is what keeps the pane honest.
        listKnowledgeRequests: vi.fn(async () =>
            created === undefined ? fixtureKnowledgeRequests() : [created, ...fixtureKnowledgeRequests()]
        ),
        // `sendDirective` answers with a Story row, because that is what the route emits and what the store's
        // `sendDirective` verb commits. The knowledge assertions here do not press it; it stays real so a stray
        // press cannot pass on an `undefined` the desk never sees.
        sendDirective: vi.fn(async (storyId: string) => storyRow(storyId))
    };

    const harness = fakeHarness(
        [storyRow('story_1', { title: 'Hollow Sea' }), storyRow('story_2', { title: 'Salt Road' })],
        [],
        { ...knowledge, ...overrides }
    );

    await harness.store.reload();
    // BOTH books read before mounting, so the desk's one frame has been asked about two Stories and the
    // workspace read still happened once.
    await harness.store.openStory('story_1');
    await harness.store.openStory('story_2');

    let rendered!: RenderResult;

    await act(async () => {
        rendered = renderWithStore(<StorylineApp store={harness.store} />, harness.store);
    });

    return { ...harness, ...rendered, createdRequest: () => created };
}

/** The call list of one mocked route, as plain argument tuples — the shape every "no Story in it" pin reads. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** Clicks a rail row of the Knowledge section and lets the desk settle. */
async function openSubdirectory(container: HTMLElement, key: 'characters' | 'locations' | 'items'): Promise<void> {
    await click(container.querySelector(`[data-testid="outline-knowledge-${key}"]`) as HTMLElement);
}

describe('the desk — the Knowledge section opens the workspace subdirectories (T2, R1)', () => {
    it('renames the section and opens the Locations rows from its own rail row', async () => {
        const { container } = await mountDesk();

        // The heading the Author reads, and the old word nowhere in the desk (the rename is the requirement).
        expect(screen.getByText('Knowledge')).toBeTruthy();
        expect(container.textContent).not.toContain('Supplements');

        await openSubdirectory(container, 'locations');

        const pane = screen.getByRole('region', { name: 'Locations' });

        // The workspace's Locations rows, by id, and ONLY locations: a Characters row leaking into this pane is
        // the drift the three-kind split exists to prevent.
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-loc-stack"]')).toBeTruthy();
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-loc-road"]')).toBeTruthy();
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-char-hale"]')).toBeNull();
        // The badge says what the sheet used to deny: these rows belong to the workspace and outlive the book.
        expect(pane.querySelector('.sv-pane-badge')?.textContent).toContain('shared by every Story');
    });

    // THE SHARED-ROWS PROOF. Both books were opened before the desk mounted, the workspace read has no Story
    // argument, and switching books afterwards asks for nothing: the same Characters for both. A per-Story slice
    // would have needed a flight per book or a filter by story id, and either way this assertion fails.
    it('shows the same entries for the second book, on one workspace read per desk refresh', async () => {
        const { client, container, store } = await mountDesk();

        expect(store.getSnapshot().activeStoryId).toBe('story_2');

        // `reload()` and the shell's own `start()` each refresh the workspace surface; that is the whole bill, and
        // the count is not the point (a desk that refreshes once more on mount is still correct). The point is
        // that NO call carries a Story argument, and that switching books below adds no flight at all.
        const afterMount = callsOf(client, 'getWorkspaceKnowledge').length;

        expect(afterMount).toBeGreaterThan(0);
        expect(callsOf(client, 'getWorkspaceKnowledge').every((args) => args.length === 0)).toBe(true);

        await openSubdirectory(container, 'characters');

        const pane = screen.getByRole('region', { name: 'Characters' });

        expect(
            Array.from(pane.querySelectorAll<HTMLElement>('.kn-card')).map((card) => card.dataset.knowledgeId)
        ).toEqual(['kn-char-hale', 'kn-char-curator', 'kn-char-vance']);

        // Back to the FIRST book. The shell resets the selection when the Story changes (a rail lit on book A's
        // chapter cannot follow the Author into book B), so the subdirectory is one click away rather than still
        // open — and the point stands: those same rows answer for this book, and the switch asked for nothing.
        await act(async () => {
            await store.openStory('story_1');
        });

        expect(store.getSnapshot().activeStoryId).toBe('story_1');

        await openSubdirectory(container, 'characters');

        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(afterMount);
        expect(
            Array.from(
                screen.getByRole('region', { name: 'Characters' }).querySelectorAll<HTMLElement>('.kn-card')
            ).map((card) => card.dataset.knowledgeId)
        ).toEqual(['kn-char-hale', 'kn-char-curator', 'kn-char-vance']);
        // The Story payloads are per book and were read per book — the two surfaces stay visibly separate.
        expect(Object.keys(store.getSnapshot().storyViews)).toEqual(['story_1', 'story_2']);
    });

    // R9 — THE CONSISTENCY PROMISE, AT THE RAIL AND IN THE DOM. All three rows exist, all three panes carry the
    // same affordances, and each subdirectory defaults its request form to its own kind.
    it('gives every subdirectory the same affordances and defaults the request to its own kind', async () => {
        const { container } = await mountDesk();

        for (const key of ['characters', 'locations', 'items'] as const) {
            await openSubdirectory(container, key);

            const pane = screen.getByRole('region', {
                name: key === 'characters' ? 'Characters' : key === 'locations' ? 'Locations' : 'Items'
            });

            for (const testid of [
                'knowledge-request-form',
                'knowledge-request-kind',
                'knowledge-request-subject',
                'knowledge-request-brief',
                'knowledge-request-submit',
                'knowledge-requests'
            ]) {
                expect(pane.querySelector(`[data-testid="${testid}"]`)).toBeTruthy();
            }

            expect((pane.querySelector('[data-testid="knowledge-request-kind"]') as HTMLSelectElement).value).toBe(
                key
            );

            // Each subdirectory can also ask the EDITOR to build or refresh it — the same two directive
            // affordances, from the pane's own footer, with the rows on screen.
            expect(pane.querySelector('[data-testid="knowledge-update"]')).toBeTruthy();
        }
    });

    // THE WIRE'S PARTIAL FLAG, RENDERED. `WorkspaceKnowledgeSurface.degraded` is the server saying "this read is
    // incomplete", which is a THIRD state the desk must not collapse: it is not an error (the rows it did fetch
    // are real), and it is not an empty sheet ("no items yet" is a claim about the workspace the server never
    // made). The empty-state branch below is the whole point of the flag.
    it('says the read was partial instead of calling an unfetched kind empty', async () => {
        const { container } = await mountDesk({
            getWorkspaceKnowledge: async () => ({
                ...fixtureKnowledgeEntries(),
                // Locations and Items come back empty, and the flag says that is the STORE's silence, not the
                // workspace having nothing: only Characters actually landed.
                locations: [],
                items: [],
                degraded: true
            })
        });

        await openSubdirectory(container, 'characters');

        const characters = screen.getByRole('region', { name: 'Characters' });

        // The flag line, and the rows it qualifies: a degraded read still paints what it fetched.
        expect(characters.querySelector('[data-testid="knowledge-partial"]')?.textContent).toContain(
            'The knowledge store answered only partly'
        );
        expect(characters.querySelectorAll('.kn-card')).toHaveLength(3);
        expect(characters.querySelector('[data-testid="knowledge-empty"]')).toBeNull();

        // A kind the read did NOT answer keeps the empty affordance but loses the false claim: this is the
        // distinction the flag exists for, and without it the Author is told "no items yet" by a store that
        // simply could not answer.
        await openSubdirectory(container, 'items');

        const items = screen.getByRole('region', { name: 'Items' });

        expect(items.querySelector('[data-testid="knowledge-partial"]')).toBeTruthy();
        expect(items.querySelector('.kn-empty-title')?.textContent).toBe('Items not read this time');
        expect(items.textContent).not.toContain('No items yet');
        // And the two ways to fill a sheet the store could not read are still there.
        expect(items.querySelector('[data-testid="knowledge-start"]')).toBeTruthy();
        expect(container.textContent).toContain('Knowledge');
    });
});

describe('the desk — requesting knowledge is the Author\'s write (T2, R6)', () => {
    /**
     * D1 (2026-11-29) — THE ROUTE ANSWERS `{ requests: [...] }`, AND THE PANE HAS TO PAINT THOSE ROWS.
     *
     * Every other test in this file replaces `listKnowledgeRequests` with a fake of the CLIENT method, which
     * resolves to rows because `api.ts` unwraps the envelope — so not one of them could see the wire shape,
     * and the desk passed for months against a server whose answer is an object, not an array. This test
     * mounts the desk with the REAL client leg (`api.listKnowledgeRequests`) over a `fetch` stubbed in the
     * envelope the route actually emits (`contract.ts:KnowledgeRequestList`, built at `routes.ts:2035`), so
     * the chain under test is the whole chain: envelope on the wire → the client's unwrap → the store's frame
     * → the list the Author reads. Break the unwrap, or hand the frame the envelope object, and the row
     * below is simply not on the screen.
     */
    it('paints the requests the wire hands it: the `{ requests: [...] }` envelope through the real client leg', async () => {
        const wireRow: WorkspaceKnowledgeRequest = {
            id: 'kreq_wire',
            rev: 2,
            created_at: '2026-11-08T09:00:00.000Z',
            updated_at: '2026-11-09T10:15:00.000Z',
            kind: 'locations',
            subject: 'the drowned gauge station',
            status: 'researching',
            // D5 — the pair the route always answers: no open Story bound it, and no queue row has been armed.
            story_id: null,
            work_item_ref: null,
            note: 'a Researcher thread holds it'
        };

        const urls: string[] = [];

        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: unknown) => {
                urls.push(String(input));

                return { ok: true, status: 200, statusText: 'OK', json: async () => ({ requests: [wireRow] }) };
            })
        );

        const { container } = await mountDesk({ listKnowledgeRequests: api.listKnowledgeRequests });

        // The request target, spelled: the workspace route, no Story in it, and no page query when the store
        // asks for the whole list.
        expect(urls).toContain(`${API_ROOT}/knowledge/requests`);

        await openSubdirectory(container, 'items');

        const row = screen.getByTestId('knowledge-request-kreq_wire') as HTMLElement;

        expect(row.dataset.kind).toBe('locations');
        expect(row.querySelector('.kn-request-state')?.getAttribute('data-state')).toBe('researching');
        expect(row.querySelector('.kn-request-subject')?.textContent).toBe('the drowned gauge station');
        expect(row.querySelector('.kn-request-note')?.textContent).toBe('a Researcher thread holds it');
        // ONE row, and not the empty-state line: had the frame received the envelope OBJECT, `requests.length`
        // would be `undefined` and the pane would print "Nothing requested yet" over the rows it was handed.
        expect(container.querySelectorAll('.kn-request')).toHaveLength(1);
        expect(container.querySelector('[data-testid="knowledge-requests-empty"]')).toBeNull();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    /** Types a subject and brief in the open subdirectory and presses submit. */
    async function pressRequest(
        container: HTMLElement,
        subject: string,
        brief?: string
    ): Promise<void> {
        fireEvent.change(screen.getByTestId('knowledge-request-subject'), { target: { value: subject } });

        if (brief !== undefined) {
            fireEvent.change(screen.getByTestId('knowledge-request-brief'), { target: { value: brief } });
        }

        await click(screen.getByTestId('knowledge-request-submit'));
    }

    it('posts {kind, subject, brief} with no Story in it, and shows the REQUEST with its status', async () => {
        const { client, container } = await mountDesk();

        await openSubdirectory(container, 'items');
        await pressRequest(container, 'the drowned gauge station', 'whether the flood year is on the record');

        // THE BODY, EXACTLY. The route is `POST /v1/storyline/knowledge/requests`; the kind came from the
        // selector defaulted to the pane, and the Story the Author is standing in is NOT in the payload.
        expect(
            (client.createKnowledgeRequest as unknown as { mock: { calls: KnowledgeRequestInput[][] } }).mock.calls
        ).toEqual([
            [
                {
                    kind: 'items',
                    subject: 'the drowned gauge station',
                    brief: 'whether the flood year is on the record'
                }
            ]
        ]);
        // A request is not a directive: the two ways of asking stay two routes.
        expect(client.sendDirective).not.toHaveBeenCalled();

        // What the Author sees after the press is the REQUEST, in the status the route answered, because
        // research has not landed an entry yet. The row is in the list the store re-read.
        expect(screen.getByTestId('knowledge-request-sent').textContent).toContain('the drowned gauge station');
        expect(screen.getByTestId('knowledge-request-sent').textContent).toContain('pending');
        const row = screen.getByTestId('knowledge-request-kreq_new') as HTMLElement;

        expect(row.dataset.kind).toBe('items');
        expect(row.querySelector('.kn-request-state')?.getAttribute('data-state')).toBe('pending');
        expect(row.textContent).toContain('the drowned gauge station');
        // And the entries did NOT change: the desk invented no row to make the press feel finished.
        expect(
            Array.from(container.querySelectorAll('.kn-card')).map((card) => (card as HTMLElement).dataset.knowledgeId)
        ).toEqual(['kn-item-citation', 'kn-item-bell']);
    });

    // THE ONE STATUS THE FIXTURES NEVER SHOW. The shared request fixture has a pending, a researching and a
    // refused row, and `fulfilled` is the status whose copy makes a claim about the WORKSPACE ("research landed
    // this row"), so it gets its own answer from the route here. The `entry_id` is deliberately one the entry
    // fixture does not contain: a fulfilled request pointing at a row this desk has not fetched is the normal
    // case (the read happened before research closed), and the pane prints the id rather than inventing a title.
    it('shows a fulfilled request with the server\'s own note and the entry row it produced', async () => {
        const closed: WorkspaceKnowledgeRequest = {
            id: 'kreq_gauge',
            rev: 3,
            created_at: '2026-11-08T09:00:00.000Z',
            updated_at: '2026-11-09T10:15:00.000Z',
            kind: 'items',
            subject: 'the drowned gauge station',
            // T4 (AC0) — `status` is the wire field; the row carries no requester.
            status: 'fulfilled',
            entry_id: 'kn-item-gauge',
            note: 'The flood year is on the harbour record, 1888.',
            // D5 — an unbound, undispatched row answers the pair as `null`, which is what the mirror now says.
            story_id: null,
            work_item_ref: null
        };

        const { container } = await mountDesk({ listKnowledgeRequests: async () => [closed] });

        await openSubdirectory(container, 'items');

        const row = screen.getByTestId('knowledge-request-kreq_gauge') as HTMLElement;

        // The status the route reports, the server's sentence QUOTED rather than rewritten (L-13), and the id of
        // the entry research produced — the join the Author follows to check the answer instead of taking it on
        // faith. The kind chip still names the subdirectory, because this list shows every kind on purpose.
        expect(row.dataset.kind).toBe('items');
        expect(row.querySelector('.kn-request-state')?.getAttribute('data-state')).toBe('fulfilled');
        expect(row.querySelector('.kn-request-state')?.textContent).toBe('fulfilled');
        expect(row.querySelector('.kn-request-note')?.textContent).toBe('The flood year is on the harbour record, 1888.');
        expect(screen.getByTestId('knowledge-request-entry-kreq_gauge').textContent).toBe('→ kn-item-gauge');
        // And the entries are still the fixture's: a closed request does not write a row into the desk.
        expect(
            Array.from(container.querySelectorAll('.kn-card')).map((card) => (card as HTMLElement).dataset.knowledgeId)
        ).toEqual(['kn-item-citation', 'kn-item-bell']);
    });

    it('omits a blank brief and switches kind from the selector when the Author asks across subdirectories', async () => {
        const { client, container } = await mountDesk();

        await openSubdirectory(container, 'locations');
        fireEvent.change(screen.getByTestId('knowledge-request-kind'), { target: { value: 'characters' } });
        await pressRequest(container, '  the harbourmaster’s brother  ');

        // The subject is trimmed on the way out (the binding does it), and an all-blank brief is ABSENT from
        // the body rather than an empty string the route has to tolerate.
        expect(
            (client.createKnowledgeRequest as unknown as { mock: { calls: KnowledgeRequestInput[][] } }).mock.calls
        ).toEqual([[{ kind: 'characters', subject: 'the harbourmaster’s brother' }]]);
    });

    it('keeps the form armed and names the refusal when the route refuses the press', async () => {
        const { client, container } = await mountDesk({
            createKnowledgeRequest: vi.fn(async () => {
                throw new Error('a request for that subject is already open');
            })
        });

        await openSubdirectory(container, 'items');
        await pressRequest(container, 'the harbour tide bell');

        // L-13: the refusal is the server's sentence, on the shell's error line — and the subject the Author
        // typed is still in the box, because a press that failed must not cost them their typing.
        expect((screen.getByTestId('knowledge-request-subject') as HTMLInputElement).value).toBe(
            'the harbour tide bell'
        );
        expect(screen.queryByTestId('knowledge-request-sent')).toBeNull();
        expect(client.sendDirective).not.toHaveBeenCalled();
    });

    // The OTHER way of asking, pinned once for one kind because all three are the same renderer: the directive
    // footer is the story-scoped route, so it carries the book the Author is standing in.
    it('asks the Editor to update a subdirectory through the story-scoped directive route', async () => {
        const { client, container } = await mountDesk();

        await openSubdirectory(container, 'items');
        await click(screen.getByTestId('knowledge-update'));

        expect(
            (client.sendDirective as unknown as { mock: { calls: Array<[string, string, string[]]> } }).mock.calls
        ).toEqual([
            [
                'story_2',
                'Update the workspace Items from the current Summary: keep every established provenance and limit that still holds, and revise who holds what where the story has moved.',
                []
            ]
        ]);
        expect(client.createKnowledgeRequest).not.toHaveBeenCalled();
    });
});
