// T2 (2026-11-28) + WORKSPACE (2026-11-29) — THE KNOWLEDGE SECTION AS THE AUTHOR MEETS IT: the real rail, the
// real panes, the real shell bindings, over a fake server.
//
// Why this file exists beside `StoryView.test.tsx` and `state.knowledge.test.ts`: those suites hand the pane a
// frame and the store a route. Neither can answer the three questions the acceptance is actually about.
//
//   1. DOES THE RAIL OPEN THE SUBDIRECTORY? A pane suite selects the panel itself; only the mounted desk proves
//      the rail row → panel wiring, and that the section heading changed from "Supplements" to "Knowledge"
//      everywhere the Author reads.
//   2. ARE THE ROWS THE OPEN WORKSPACE'S? The only honest proof is TWO books answering with DIFFERENT rows and a
//      pane that paints one of them: same-surface fakes hide a shared frame, and a shared frame is the leak the
//      upgrade exists to close. So the fake server below answers `story_1` with the fixture surface and every
//      other workspace with its own single row, and the switch test pins which ids reach the screen.
//   3. DOES THE REQUEST AFFORDANCE WORK END TO END? The bar at the foot of the column calls the store, the store
//      stamps the workspace the rail is standing in (`state.ts:requestKnowledge`, into the BODY's top-level
//      `story_id`), the store POSTs and re-reads THAT workspace, and the row the Author sees afterwards is the
//      REQUEST WITH ITS STATUS — not an entry the desk invented. That chain crosses several files, and every one
//      of them can drop a link silently.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, type RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { click, fakeHarness, renderWithStore, storyRow } from './testing/shell-fakes';
import { fixtureKnowledgeEntries, fixtureKnowledgeRequests } from './testing/story-fixtures';
import { API_ROOT, api, type ApiClient, type KnowledgeRequestInput, type WorkspaceKnowledgeSurface } from './api';
// The request RECORD lives in the wire mirror (`src/types.ts`), not in the api module: the api module owns the
// route surface, and this fake answers it with a row the mirror says the route emits.
import type { WorkspaceKnowledgeCategory, WorkspaceKnowledgeEntry, WorkspaceKnowledgeRequest } from '../types';

/**
 * THE OTHER WORKSPACE'S ANSWER — one row per kind, with ids that exist in no fixture. It is derived from the
 * fixture surface rather than written out so the two answers stay the same SHAPE and differ only in content;
 * that difference is the whole test. A single host-wide frame cannot answer `story_1` with three Characters and
 * `story_2` with one, and a fake that answered the fixture rows for both books would let it pass anyway.
 */
function otherWorkspaceEntries(): WorkspaceKnowledgeSurface {
    const source = fixtureKnowledgeEntries();

    const oneOf = (kind: WorkspaceKnowledgeCategory): WorkspaceKnowledgeEntry[] => {
        const [first] = source[kind];

        return [{ ...first, id: `kn-${kind}-other`, title: `The ${kind} this workspace knows only` }];
    };

    return { characters: oneOf('characters'), locations: oneOf('locations'), items: oneOf('items') };
}

/**
 * The whole desk over two books, with the knowledge routes counted and the POST answering like the route does:
 * a REQUEST row in `pending`, which then appears in the next `GET /knowledge/requests`.
 *
 * THE READS ARE SCOPED (W-DESK). Both knowledge fakes take the workspace id and answer FOR IT — `story_1` the
 * fixture surface, every other workspace `otherWorkspaceEntries()`. A fake that ignored the argument would hide
 * the leak the upgrade removes, which is why the argument is part of this fixture and not just part of the pins.
 *
 * The request fake is STATEFUL on purpose. A fake that always answered the same fixture list would let a pane
 * claim a press had landed while the desk still showed the old rows, which is the one thing the status list is
 * for. The entries route stays stateless: the desk must not gain a row from its own press.
 */
async function mountDesk(overrides: Partial<ApiClient> = {}) {
    /** The row the POST answered, kept so the re-read can include it the way the server would. */
    let created: WorkspaceKnowledgeRequest | undefined;

    const knowledge: Partial<ApiClient> = {
        getWorkspaceKnowledge: vi.fn(
            async (storyId: string) => (storyId === 'story_2' ? otherWorkspaceEntries() : fixtureKnowledgeEntries())
        ),
        createKnowledgeRequest: vi.fn(async (input: KnowledgeRequestInput): Promise<WorkspaceKnowledgeRequest> => {
            const row: WorkspaceKnowledgeRequest = {
                id: 'kreq_new',
                rev: 1,
                created_at: '2026-11-09T11:00:00.000Z',
                updated_at: '2026-11-09T11:00:00.000Z',
                kind: input.kind,
                subject: input.subject,
                ...(input.brief === undefined ? {} : { brief: input.brief }),
                // T4 (AC0) — the canonical row shape: `status`, and no `requested_by` field at all.
                status: 'pending',
                // D5 (2026-11-29) — the binding pair is on the row because the route puts it there, and W-DESK
                // made the workspace an INPUT the client sends: the fake echoes the scope it was given rather
                // than guessing the server's lowest-open-id binding (`routes.ts:2114`). C7 (2026-11-29) — the
                // scope is REQUIRED on the wire body (S4) and only optional on the press this fake stands in for
                // (`api.ts:KnowledgeRequestPress`), and the store stamps it before the verb is reached
                // (`state.ts:requestKnowledge` files nothing with no workspace). So the `?? null` below is pure
                // defence for a direct call that bypasses the store, and it answers what D5 says a HISTORICAL
                // unbound row carries.
                story_id: input.story_id ?? null,
                work_item_ref: null
            };

            created = row;

            return row;
        }),
        // D1 (2026-11-29) — a fake of the CLIENT method, so it answers ROWS: `api.ts:listKnowledgeRequests`
        // unwraps the route's `{ requests: [...] }` envelope, and every desk fake stands where that method
        // stands. The envelope itself is pinned at the wire (`api.knowledge.test.ts`) and driven through the
        // real client leg by the test below — that pair, not this fake, is what keeps the pane honest.
        listKnowledgeRequests: vi.fn(async (storyId: string) => {
            const landing = created === undefined ? [] : [created];
            const standing = storyId === 'story_2' ? [] : fixtureKnowledgeRequests();

            return [...landing, ...standing];
        }),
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
    // BOTH workspaces read before mounting, so the store holds two LANDED frames — `story_1`'s rows and
    // `story_2`'s one Character — when the desk first paints. A store that kept one shared frame arrives here
    // with one answer and cannot tell the two books apart afterwards.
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

        // The workspace's Locations rows, by id, and ONLY locations. The desk is standing on `story_2`, so the
        // row is that workspace's own single Location — `kn-loc-stack` belongs to `story_1` and must not be here,
        // which is the same leak the entries pin below, seen from the other side. And no Characters row leaking
        // into this pane either: that is the drift the three-kind split exists to prevent.
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-locations-other"]')).toBeTruthy();
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-loc-stack"]')).toBeNull();
        expect(pane.querySelector('[data-testid="knowledge-entry-kn-char-hale"]')).toBeNull();
        // The badge says what the rows are now: THIS workspace's, read per workspace, and gone when the workspace
        // goes. (The old copy promised the opposite — "shared by every Story and it outlives them".)
        expect(pane.querySelector('.sv-pane-badge')?.textContent).toContain("this workspace's knowledge");
    });

    // THE PER-WORKSPACE PROOF (D4). Both workspaces were opened before the desk mounted and each answered with
    // DIFFERENT rows, so the desk is holding two frames. The Author on `story_2` sees `story_2`'s single
    // Character — not the three `story_1` characters the same rail row painted a click ago. A store with one
    // host-wide frame, or a pane that filtered the shared rows by book, fails this test on the first assertion.
    it('paints the open workspace\'s rows, and another workspace gets its own', async () => {
        const { client, container, store } = await mountDesk();

        expect(store.getSnapshot().activeStoryId).toBe('story_2');
        // EVERY flight names the workspace it is about. A scope-less `/knowledge` read is the leak, and the desk
        // never sends one — not at first paint, not on a switch, not on a reload.
        expect(callsOf(client, 'getWorkspaceKnowledge').every((args) => args.length === 1)).toBe(true);
        expect(callsOf(client, 'listKnowledgeRequests').every((args) => args.length === 1)).toBe(true);

        await openSubdirectory(container, 'characters');

        expect(
            Array.from(
                screen.getByRole('region', { name: 'Characters' }).querySelectorAll<HTMLElement>('.kn-card')
            ).map((card) => card.dataset.knowledgeId)
        ).toEqual(['kn-characters-other']);

        // Back to the FIRST book, whose frame is still in the store. The shell resets the selection when the
        // workspace changes (a rail lit on book A's Location cannot follow the Author into book B), so the
        // subdirectory is one click away rather than still open — and the rows are the point: `story_1`'s three
        // characters, in the server's order, none of them borrowed from the workspace the Author left.
        await act(async () => {
            await store.openStory('story_1');
        });

        expect(store.getSnapshot().activeStoryId).toBe('story_1');

        await openSubdirectory(container, 'characters');

        expect(
            Array.from(
                screen.getByRole('region', { name: 'Characters' }).querySelectorAll<HTMLElement>('.kn-card')
            ).map((card) => card.dataset.knowledgeId)
        ).toEqual(['kn-char-hale', 'kn-char-curator', 'kn-char-vance']);
        // And the read that made that possible is the one scoped to the book just opened.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toContainEqual(['story_1']);
        // The Story payloads are per book and were read per book — the two surfaces stay visibly separate.
        expect(Object.keys(store.getSnapshot().storyViews)).toEqual(['story_1', 'story_2']);
    });

    // THE READ IS NOT DEFERRED TO THE PANE. The rail's Knowledge section is on screen beside every workspace, so
    // the workspace's rows arrive when the workspace opens; an Author who never clicks the rail row still gets
    // the badge counts, and a frame that stayed unread would render "no rows" instead.
    it('has the open workspace\'s frame landed before the rail row is ever clicked', async () => {
        const { store } = await mountDesk();

        const frame = store.getSnapshot().workspaceKnowledge.story_2;

        expect(frame.entries).toEqual(otherWorkspaceEntries());
        expect(frame.error).toBeNull();
        // `story_1`'s frame is still there, unchanged by the switch — the cache is per workspace, not last-one-wins.
        expect(store.getSnapshot().workspaceKnowledge.story_1.entries).toEqual(fixtureKnowledgeEntries());
    });

    // R9 — THE CONSISTENCY PROMISE, AT THE RAIL, IN THE DOM AND IN THE BAR. All three rows exist, all three
    // panes carry the same affordances, and the bar at the foot of the column names the request for the
    // subdirectory the Author is standing in.
    it('gives every subdirectory the same affordances and points the bar at its own kind', async () => {
        const { container } = await mountDesk();

        const REQUESTS = {
            characters: { label: 'Character Request', placeholder: 'Name or describe a character…' },
            locations: { label: 'Location Request', placeholder: 'Name or describe a location…' },
            items: { label: 'Item Request', placeholder: 'Name or describe an item…' }
        } as const;

        for (const key of ['characters', 'locations', 'items'] as const) {
            await openSubdirectory(container, key);

            const pane = screen.getByRole('region', {
                name: key === 'characters' ? 'Characters' : key === 'locations' ? 'Locations' : 'Items'
            });

            // The pane keeps the requests list and drops the old in-pane "Ask the Researcher" form.
            expect(pane.querySelector('[data-testid="knowledge-requests"]')).toBeTruthy();
            expect(pane.querySelector('[data-testid="knowledge-request-form"]')).toBeNull();

            // The bar is the request now: its label names the kind, its placeholder says a name or
            // description is enough, and the kind itself comes from the rail rather than a selector.
            expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(
                REQUESTS[key].label
            );
            expect(screen.getByTestId('directive-input').getAttribute('placeholder')).toBe(
                REQUESTS[key].placeholder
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

describe('the desk — a workspace the Author creates arrives with its Knowledge already read (W-DESK C2)', () => {
    /**
     * THE DESK ON THE CREATE SCREEN, not on an open workspace: `mountDesk` opens two books before it renders, so it
     * can never show what a first create does. Here the store starts with no `activeStoryId` and no knowledge
     * frame, which is exactly the state a create has to leave.
     */
    async function mountCreateDesk() {
        const harness = fakeHarness([storyRow('story_1', { title: 'Hollow Sea' })], [], {
            // The fake answers for whatever workspace it is handed, so the create's new id is answered too, and
            // the call list shows whether an unscoped read ever went out.
            getWorkspaceKnowledge: vi.fn(async () => fixtureKnowledgeEntries()),
            listKnowledgeRequests: vi.fn(async () => fixtureKnowledgeRequests()),
            createStory: vi.fn(async () => storyRow('story_new', { title: 'Salt Road' }))
        });

        await harness.store.reload();

        let rendered!: RenderResult;

        await act(async () => {
            rendered = renderWithStore(<StorylineApp store={harness.store} />, harness.store);
        });

        return { ...harness, ...rendered };
    }

    /** The three rail rows, by the panel key the rail emits and the region name the pane prints. */
    const RAIL_ROWS = { characters: 'Characters', locations: 'Locations', items: 'Items' } as const;

    it('loads the Characters, Locations and Items rows of the workspace the create made active', async () => {
        const { client, container, store } = await mountCreateDesk();

        // BEFORE the create: no workspace, and the knowledge routes have been asked nothing at all (C2's other
        // half — a create on the create screen must not fire a scope-less read).
        expect(store.getSnapshot().activeStoryId).toBe(null);
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([]);

        await act(async () => {
            await store.createStory({ title: 'Salt Road', idea: 'A lighthouse keeper trades names with the tide.' });
        });

        expect(store.getSnapshot().activeStoryId).toBe('story_new');
        // EVERY flight names the workspace the create just made active: two scoped reads, never an unscoped one.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['story_new']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['story_new']]);

        // THE THREE SUBDIRECTORIES, opened one by one from the rail. Each prints its rows on the first frame, with
        // no "reading the workspace…" placeholder — the placeholder is what the Author used to be left with,
        // because the create refreshed the Story and the phrases but never the workspace's knowledge.
        for (const key of ['characters', 'locations', 'items'] as const) {
            await openSubdirectory(container, key);

            const pane = screen.getByRole('region', { name: RAIL_ROWS[key] });

            expect(pane.querySelector('[data-testid="knowledge-pending"]')).toBeNull();
            expect(
                Array.from(pane.querySelectorAll<HTMLElement>('.kn-card')).map((card) => card.dataset.knowledgeId)
            ).toEqual(fixtureKnowledgeEntries()[key].map((row) => row.id));
        }
    });
});

describe("the desk — requesting knowledge is the Author's write (T2, R6)", () => {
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

        // The request targets, spelled: the workspace route with the workspace in the QUERY (W-DESK) — never in
        // the path, and no page query when the store asks for the whole list. Both workspaces the desk opened
        // asked for themselves, and neither asked scope-lessly.
        expect(urls).toContain(`${API_ROOT}/knowledge/requests?story_id=story_1`);
        expect(urls).toContain(`${API_ROOT}/knowledge/requests?story_id=story_2`);
        expect(urls).not.toContain(`${API_ROOT}/knowledge/requests`);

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

    /** Types a subject into the bar at the foot of the column and presses send. */
    async function pressRequest(subject: string): Promise<void> {
        fireEvent.change(screen.getByTestId('directive-input'), { target: { value: subject } });
        await click(screen.getByTestId('directive-send'));
    }

    it('posts {story_id, kind, subject} from the bar for the open workspace, and shows the REQUEST with its status', async () => {
        const { client, container } = await mountDesk();

        await openSubdirectory(container, 'items');
        // The bar names the request for the pane the Author is standing in; no form, no kind selector.
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Item Request');
        await pressRequest('the drowned gauge station');

        // THE BODY, EXACTLY. The route is `POST /v1/storyline/knowledge/requests`, whose path carries no book;
        // the kind is the subdirectory the rail is standing in, and the workspace the Author is standing in is
        // the FIRST key of the payload. C7 (2026-11-29) — that field is not a courtesy: the wire REQUIRES it (S4),
        // so a body without it is a 400 that files nothing, and an id other than the rail's would shelve the answer
        // in another workspace's knowledge. The line is the subject alone; there is no brief field any more.
        expect(
            (client.createKnowledgeRequest as unknown as { mock: { calls: KnowledgeRequestInput[][] } }).mock.calls
        ).toEqual([
            [
                {
                    story_id: 'story_2',
                    kind: 'items',
                    subject: 'the drowned gauge station'
                }
            ]
        ]);
        // A request is not a directive: the two ways of asking stay two routes.
        expect(client.sendDirective).not.toHaveBeenCalled();

        // What the Author sees after the press is the REQUEST, in the status the route answered, because
        // research has not landed an entry yet. The row is in the list the store re-read.
        const row = screen.getByTestId('knowledge-request-kreq_new') as HTMLElement;

        expect(row.dataset.kind).toBe('items');
        expect(row.querySelector('.kn-request-state')?.getAttribute('data-state')).toBe('pending');
        expect(row.textContent).toContain('the drowned gauge station');
        // And the entries did NOT change: the desk invented no row to make the press feel finished. These are
        // `story_2`'s rows — one Item, the id no fixture carries — which is the same per-workspace proof again,
        // read off the pane the press happened in.
        expect(
            Array.from(container.querySelectorAll('.kn-card')).map((card) => (card as HTMLElement).dataset.knowledgeId)
        ).toEqual(['kn-items-other']);
    });

    // THE ONE STATUS THE FIXTURES NEVER SHOW. The shared request fixture has a pending, a researching and a
    // refused row, and `fulfilled` is the status whose copy makes a claim about the WORKSPACE ("research landed
    // this row"), so it gets its own answer from the route here. The `entry_id` is deliberately one the entry
    // fixture does not contain: a fulfilled request pointing at a row this desk has not fetched is the normal
    // case (the read happened before research closed), and the pane prints the id rather than inventing a title.
    it("shows a fulfilled request with the server's own note and the entry row it produced", async () => {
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
        expect(row.querySelector('.kn-request-note')?.textContent).toBe(
            'The flood year is on the harbour record, 1888.'
        );
        expect(screen.getByTestId('knowledge-request-entry-kreq_gauge').textContent).toBe('→ kn-item-gauge');
        // And the entries are still the workspace's own: a closed request does not write a row into the desk.
        expect(
            Array.from(container.querySelectorAll('.kn-card')).map((card) => (card as HTMLElement).dataset.knowledgeId)
        ).toEqual(['kn-items-other']);
    });

    it('files each subdirectory’s line under that subdirectory’s kind', async () => {
        const { client, container } = await mountDesk();

        for (const kind of ['characters', 'locations', 'items'] as const) {
            await openSubdirectory(container, kind);
            await pressRequest(`${kind} subject`);
        }

        // The line is the subject on its way out — the bar trims it, and the kind follows the subdirectory
        // the Author is standing in; the selector that used to carry this choice is gone.
        expect(
            (client.createKnowledgeRequest as unknown as { mock: { calls: KnowledgeRequestInput[][] } }).mock.calls
        ).toEqual([
            [{ story_id: 'story_2', kind: 'characters', subject: 'characters subject' }],
            [{ story_id: 'story_2', kind: 'locations', subject: 'locations subject' }],
            [{ story_id: 'story_2', kind: 'items', subject: 'items subject' }]
        ]);
    });

    it('keeps the line in the bar and names the refusal when the route refuses the press', async () => {
        const { client, container } = await mountDesk({
            createKnowledgeRequest: vi.fn(async () => {
                throw new Error('a request for that subject is already open');
            })
        });

        await openSubdirectory(container, 'items');
        await pressRequest('the harbour tide bell');

        // L-13: the refusal is the server's sentence, on the shell's error line — and the subject the Author
        // typed is still in the bar, because a press that failed must not cost them their typing.
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe('the harbour tide bell');
        expect(screen.queryByTestId('knowledge-request-kreq_new')).toBeNull();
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
