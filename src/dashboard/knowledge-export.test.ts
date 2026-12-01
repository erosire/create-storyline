// T11 — THE EXPORT IS A PURE PROJECTION OF THE LOADED FRAME.
//
// The assertions are exact documents, not "contains a key": a consumer of this file needs the four
// shelves present, every dangling edge named, every source carried and both scopes parseable JSON.
// The browser helper is pinned separately at its two effect seams (object URL + anchor click) so the
// builders themselves stay runnable under vite-node.
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    KNOWLEDGE_EXPORT_SCHEMA_VERSION,
    buildEntryKnowledgeExport,
    buildWorkspaceKnowledgeExport,
    downloadKnowledgeExport,
    exportDanglingLinks,
    exportKnowledgeRequest,
    knowledgeExportFilename,
    knowledgeExportScopeFor,
    sanitizeKnowledgeFilenamePart
} from './knowledge-export';
import type { WorkspaceKnowledgeCategory, WorkspaceKnowledgeRequest } from '../types';
import { fixtureKnowledgeEntries, fixtureKnowledgeFrame } from './testing/story-fixtures';

const entry = (id: string) => fixtureKnowledgeEntries().characters.find((row) => row.id === id)!;

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('knowledge-export — one character', () => {
    it('builds a schema-versioned character document with fields, links, provenance and request ids', () => {
        const document = buildEntryKnowledgeExport(
            'story_1',
            entry('kn-char-vance'),
            fixtureKnowledgeEntries(),
            fixtureKnowledgeFrame().requests
        );

        expect(document).toEqual({
            schema_version: 1,
            workspace_id: 'story_1',
            scope: 'character',
            entry: {
                id: 'kn-char-vance',
                rev: 1,
                kind: 'characters',
                name: 'Professor Vance',
                summary:
                    'A living surveyor written as fiction; the tide-survey method is theirs, the motives are the book’s.',
                fields: [
                    {
                        key: 'want',
                        value: 'Wants the 1911 gauge table read as evidence, not as folklore.',
                        sources: []
                    },
                    {
                        key: 'method',
                        value: 'Cites the 1911 gauge table; will not discuss the flood year.',
                        sources: [
                            {
                                url_or_title: 'Harbour Gauge Table 1911',
                                claim: 'The 1911 gauge table records the flood year at the harbour mouth.',
                                accessed_at: '2026-11-11T11:10:00.000Z'
                            }
                        ]
                    },
                    {
                        key: 'citations',
                        value: [
                            {
                                url_or_title: 'City Water Bulletin 14',
                                claim: 'The stacks resonate at 40 Hz when the pumps cycle.',
                                accessed_at: '2026-11-11T11:15:00.000Z'
                            }
                        ],
                        sources: []
                    }
                ],
                links: [
                    { relation: 'trained in', target_kind: 'skills', target_id: 'kn-skill-surveying' },
                    { relation: 'surveyed', target_kind: 'locations', target_id: 'kn-loc-road' }
                ],
                sources: [
                    {
                        url_or_title: 'Harbour Gauge Table 1911',
                        claim: 'The 1911 gauge table records the flood year at the harbour mouth.',
                        accessed_at: '2026-11-11T11:10:00.000Z'
                    }
                ],
                importance: 'high',
                origin: 'researcher',
                origin_story_id: 's1',
                request_id: 'kreq-vance',
                author: 'researcher',
                retired: false,
                created_at: '2026-11-11T08:30:00.000Z',
                updated_at: '2026-11-11T10:00:00.000Z'
            },
            entries: [expect.anything()],
            requests: [
                {
                    id: 'kreq-vance',
                    rev: 1,
                    kind: 'characters',
                    subject: 'Professor Vance',
                    // T15/T19 — context, provenance, read flags and lifecycle travel; the optional
                    // story/work-item keys are absent on the source row and stay absent.
                    brief: 'a living surveyor, written as fiction',
                    status: 'fulfilled',
                    origin: 'author',
                    entry_id: 'kn-char-vance',
                    target_id: 'kn-char-vance',
                    entry_missing: false,
                    target_missing: false,
                    outcome: 'the pass reported no outside fact',
                    requested_at: '2026-11-11T08:15:00.000Z',
                    resolved_at: '2026-11-11T08:40:00.000Z',
                    created_at: '2026-11-11T08:20:00.000Z',
                    updated_at: '2026-11-11T08:30:00.000Z'
                }
            ],
            // T15 — Vance owns no dangling outgoing edge; the Curator's broken edge is NOT this document's.
            dangling_links: []
        });
        // `entries` is the same row object, not a second projection that could drift.
        expect(document.entries).toEqual([document.entry]);
        // T19 — even the character-scoped copier preserves the absent optional wire columns as absent
        // (the `toEqual` above is exact for values, but this pins property presence explicitly).
        expect(Object.prototype.hasOwnProperty.call(document.requests[0]!, 'story_id')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(document.requests[0]!, 'work_item_ref')).toBe(false);
        // It is a JSON document before it is a file: a value the browser cannot serialize is a bug.
        expect(JSON.parse(JSON.stringify(document))).toEqual(document);
    });

    it('reports only the exported character’s own dangling edges, never a sibling’s', () => {
        const surface = fixtureKnowledgeEntries();
        const curatorEdge = {
            from_kind: 'characters' as const,
            from_id: 'kn-char-curator',
            relation: 'remembers',
            target_kind: 'characters' as const,
            target_id: 'kn-char-missing'
        };

        // The scoped builder: Vance's document cannot inherit the Curator's broken edge; the Curator's
        // own document still names the one it owns.
        expect(buildEntryKnowledgeExport('story_1', entry('kn-char-vance'), surface).dangling_links).toEqual([]);
        expect(buildEntryKnowledgeExport('story_1', entry('kn-char-curator'), surface).dangling_links).toEqual([
            curatorEdge
        ]);
        // The one implementation makes the scope explicit; no source means the workspace report.
        expect(exportDanglingLinks(surface, { kind: 'characters', id: 'kn-char-vance' })).toEqual([]);
        expect(exportDanglingLinks(surface, { kind: 'characters', id: 'kn-char-curator' })).toEqual([curatorEdge]);
        expect(exportDanglingLinks(surface)).toEqual([curatorEdge]);
    });

    it('does not attach a request from another shelf whose id matches the character', () => {
        // A malformed Item request pointing at a character id: kind is half the address, so it is not
        // this character's answer. A request row that only matches by id must never attach.
        const malformed: WorkspaceKnowledgeRequest = {
            id: 'kreq-mislabelled',
            rev: 1,
            kind: 'items',
            subject: 'a ledger misfiled as a professor',
            status: 'fulfilled',
            origin: 'author',
            entry_id: 'kn-char-vance',
            target_id: 'kn-char-vance',
            entry_missing: false,
            target_missing: false,
            story_id: 's1',
            created_at: '2026-11-11T08:00:00.000Z',
            updated_at: '2026-11-11T08:01:00.000Z'
        };

        const document = buildEntryKnowledgeExport(
            'story_1',
            entry('kn-char-vance'),
            fixtureKnowledgeEntries(),
            [...fixtureKnowledgeFrame().requests, malformed]
        );

        // The genuine character request survives; the item-kind row with the same ids does not.
        expect(document.requests.map((request) => request.id)).toEqual(['kreq-vance']);
    });

    it('omits the timestamp unless the caller supplies one, so the core is deterministic', () => {
        const first = buildEntryKnowledgeExport('story_1', entry('kn-char-hale'), fixtureKnowledgeEntries());
        const second = buildEntryKnowledgeExport('story_1', entry('kn-char-hale'), fixtureKnowledgeEntries());

        expect(first).toEqual(second);
        expect(first.exported_at).toBeUndefined();
        expect(
            buildEntryKnowledgeExport(
                'story_1',
                entry('kn-char-hale'),
                fixtureKnowledgeEntries(),
                [],
                '2026-11-30T18:00:00.000Z'
            ).exported_at
        ).toBe('2026-11-30T18:00:00.000Z');
    });
});

// ---------------------------------------------------------------------------
// R8 (2026-12-01) — PER-ENTRY EXPORT SCOPE
//
// The per-entry builder is shared by all four shelves. Its scope word and filename are derived from the entry's
// own kind, so a Location download says `location` and an Item/Skill says `item`/`skill`; before this fix every
// shelf's document said `character`. The citations remain on the exported fields even where the card hides the
// inline lists (R3), because provenance is never dropped from the artifact.
// ---------------------------------------------------------------------------
describe('knowledge-export — one entry, each shelf (R8)', () => {
    it('derives the scope word and filename from the entry’s own kind', () => {
        const surface = fixtureKnowledgeEntries();
        const byId = (id: string) => Object.values(surface).flat().find((row) => row.id === id)!;

        const location = buildEntryKnowledgeExport('story_1', byId('kn-loc-stack'), surface);

        expect(location.scope).toBe('location');
        expect(location.entry?.kind).toBe('locations');
        expect(location.entries).toEqual([location.entry]);
        expect(knowledgeExportFilename(location)).toBe('knowledge-location-story_1-the-sealed-stack.json');
        // The card hides this list for Locations, but the artifact keeps it.
        expect(location.entry?.fields.find((field) => field.key === 'geography')?.sources).toEqual([
            {
                url_or_title: 'Cathedral Fabric Survey 1888',
                claim: 'The lower cathedral was bricked up above the flood line.',
                accessed_at: '2026-11-11T10:50:00.000Z'
            }
        ]);

        const item = buildEntryKnowledgeExport('story_1', byId('kn-item-bell'), surface);

        expect(item.scope).toBe('item');
        expect(knowledgeExportFilename(item)).toBe('knowledge-item-story_1-the-harbour-tide-bell.json');

        const skill = buildEntryKnowledgeExport('story_1', byId('kn-skill-surveying'), surface);

        expect(skill.scope).toBe('skill');
        expect(knowledgeExportFilename(skill)).toBe('knowledge-skill-story_1-tide-surveying.json');
        // The unknown-kind fallback names an entry, never a character (a forward-compatible shelf key).
        expect(knowledgeExportScopeFor('artifacts' as WorkspaceKnowledgeCategory)).toBe('entry');
    });

    it('attaches only requests on the entry’s own shelf', () => {
        const surface = fixtureKnowledgeEntries();
        const stack = surface.locations.find((row) => row.id === 'kn-loc-stack')!;
        const document = buildEntryKnowledgeExport('story_1', stack, surface, fixtureKnowledgeFrame().requests);

        // `kreq-archive` is a Locations request naming the stack; the character/item requests are other shelves.
        expect(document.requests.map((request) => request.id)).toEqual(['kreq-archive']);
        expect(document.dangling_links).toEqual([]);
        expect(JSON.parse(JSON.stringify(document))).toEqual(document);
    });
});

describe('knowledge-export — the whole workspace', () => {
    it('carries all four shelves, every request, every source and every dangling edge', () => {
        const frame = fixtureKnowledgeFrame();
        const document = buildWorkspaceKnowledgeExport('story_1', frame.entries!, frame.requests);

        expect(document.schema_version).toBe(KNOWLEDGE_EXPORT_SCHEMA_VERSION);
        expect(document.scope).toBe('workspace');
        expect(document.workspace_id).toBe('story_1');
        expect(document.exported_at).toBeUndefined();

        // ALL FOUR SHELVES, including an empty one and the shelf that is easiest to forget.
        expect(Object.keys(document.shelves!)).toEqual(['characters', 'locations', 'items', 'skills']);
        expect(document.shelves!.characters.map((row) => row.id)).toEqual([
            'kn-char-curator',
            'kn-char-hale',
            'kn-char-vance'
        ]);
        expect(document.shelves!.locations.map((row) => row.id)).toEqual(['kn-loc-road', 'kn-loc-stack']);
        expect(document.shelves!.items.map((row) => row.id)).toEqual(['kn-item-bell', 'kn-item-citation']);
        expect(document.shelves!.skills.map((row) => row.id)).toEqual(['kn-skill-indexing', 'kn-skill-surveying']);

        // `entries` is the flattened shelves in wire order; no row is lost or duplicated.
        expect(document.entries.map((row) => row.id)).toEqual([
            'kn-char-curator',
            'kn-char-hale',
            'kn-char-vance',
            'kn-loc-road',
            'kn-loc-stack',
            'kn-item-bell',
            'kn-item-citation',
            'kn-skill-indexing',
            'kn-skill-surveying'
        ]);

        // Every request, sorted by id; the request ids the acceptance asks for are present.
        expect(document.requests.map((request) => request.id)).toEqual([
            'kreq-archive',
            'kreq-bell',
            'kreq-ledger',
            'kreq-noise',
            'kreq-road',
            'kreq-vance'
        ]);
        // The read flags survive into the export, because a consumer must know the edge was already
        // known to be broken at export time.
        expect(document.requests.find((request) => request.id === 'kreq-ledger')).toMatchObject({
            target_id: 'kn-item-ledger',
            target_missing: true
        });
        // T15/T19 — the whole request provenance travels. These two rows together pin the context fields
        // (`brief`, `note`, `outcome`), the lifecycle stamps, the required origin/flags and the optional
        // scope columns. Vance's absent `story_id`/`work_item_ref` are proved separately below.
        expect(document.requests.find((request) => request.id === 'kreq-vance')).toEqual({
            id: 'kreq-vance',
            rev: 1,
            kind: 'characters',
            subject: 'Professor Vance',
            brief: 'a living surveyor, written as fiction',
            status: 'fulfilled',
            origin: 'author',
            entry_id: 'kn-char-vance',
            target_id: 'kn-char-vance',
            entry_missing: false,
            target_missing: false,
            outcome: 'the pass reported no outside fact',
            requested_at: '2026-11-11T08:15:00.000Z',
            resolved_at: '2026-11-11T08:40:00.000Z',
            created_at: '2026-11-11T08:20:00.000Z',
            updated_at: '2026-11-11T08:30:00.000Z'
        });
        expect(document.requests.find((request) => request.id === 'kreq-archive')).toEqual({
            id: 'kreq-archive',
            rev: 1,
            kind: 'locations',
            subject: 'the drowned gauge station',
            brief: 'whether the flood year is on the record',
            status: 'researching',
            origin: 'editor',
            target_id: 'kn-loc-stack',
            entry_missing: false,
            target_missing: false,
            note: 'a Researcher thread holds it',
            story_id: 's1',
            work_item_ref: 'wi_research_s1_archive',
            requested_at: '2026-11-11T11:15:00.000Z',
            created_at: '2026-11-11T11:20:00.000Z',
            updated_at: '2026-11-11T11:30:00.000Z'
        });

        expect(document.dangling_links).toEqual([
            {
                from_kind: 'characters',
                from_id: 'kn-char-curator',
                relation: 'remembers',
                target_kind: 'characters',
                target_id: 'kn-char-missing'
            }
        ]);
        // Sources are on the field AND aggregated on the entry; the export does not force a reader to
        // walk the first to find the second.
        const vance = document.entries.find((row) => row.id === 'kn-char-vance')!;

        expect(vance.sources).toHaveLength(1);
        expect(vance.sources[0]?.url_or_title).toBe('Harbour Gauge Table 1911');

        expect(JSON.parse(JSON.stringify(document))).toEqual(document);
    });

    it('accepts the loaded frame directly and takes its request list', () => {
        const frame = fixtureKnowledgeFrame();
        const document = buildWorkspaceKnowledgeExport('story_1', frame);

        expect(document.entries).toHaveLength(9);
        expect(document.requests.map((request) => request.id)).toEqual([
            'kreq-archive',
            'kreq-bell',
            'kreq-ledger',
            'kreq-noise',
            'kreq-road',
            'kreq-vance'
        ]);
        expect(document.dangling_links).toEqual([
            {
                from_kind: 'characters',
                from_id: 'kn-char-curator',
                relation: 'remembers',
                target_kind: 'characters',
                target_id: 'kn-char-missing'
            }
        ]);
    });

    it('preserves absent optional request keys as absent through export and JSON, and keeps false flags', () => {
        const frame = fixtureKnowledgeFrame();
        const source = frame.requests.find((request) => request.id === 'kreq-vance')!;

        // T19 — the canonical wire omits `story_id`/`work_item_ref` when the stored columns are unset. The
        // source itself must be valid without them before the export can be asked to preserve absence.
        expect('story_id' in source).toBe(false);
        expect('work_item_ref' in source).toBe(false);

        const document = buildWorkspaceKnowledgeExport('story_1', frame);
        const exported = document.requests.find((request) => request.id === 'kreq-vance')!;

        // Required provenance and the `false` flags survive as VALUES...
        expect(exported.origin).toBe('author');
        expect(exported.outcome).toBe('the pass reported no outside fact');
        expect(exported.entry_missing).toBe(false);
        expect(exported.target_missing).toBe(false);
        expect(exported.brief).toBe('a living surveyor, written as fiction');
        expect(exported.requested_at).toBe('2026-11-11T08:15:00.000Z');
        expect(exported.resolved_at).toBe('2026-11-11T08:40:00.000Z');
        // ...and the optional keys are not properties at all — not `undefined`, not invented null.
        expect('story_id' in exported).toBe(false);
        expect('work_item_ref' in exported).toBe(false);

        // The downloaded JSON is the artifact a consumer reads: absence must survive serialization too.
        const json = JSON.parse(JSON.stringify(document)) as {
            requests: Array<Record<string, unknown>>;
        };
        const jsonRow = json.requests.find((request) => request.id === 'kreq-vance')!;

        expect(Object.prototype.hasOwnProperty.call(jsonRow, 'story_id')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(jsonRow, 'work_item_ref')).toBe(false);
        expect(jsonRow.origin).toBe('author');
        expect(jsonRow.outcome).toBe('the pass reported no outside fact');
        expect(jsonRow.entry_missing).toBe(false);
        expect(jsonRow.target_missing).toBe(false);

        // Present optional values are not collapsed either: the armed row keeps its queue ref and workspace.
        const archive = document.requests.find((request) => request.id === 'kreq-archive')!;
        const jsonArchive = json.requests.find((request) => request.id === 'kreq-archive')!;

        expect(archive.story_id).toBe('s1');
        expect(archive.work_item_ref).toBe('wi_research_s1_archive');
        expect(archive.origin).toBe('editor');
        expect(jsonArchive.story_id).toBe('s1');
        expect(jsonArchive.work_item_ref).toBe('wi_research_s1_archive');
        expect(jsonArchive.origin).toBe('editor');
    });

    it('keeps present null optional scope columns as null in the object and the JSON', () => {
        // Canonical nullable is a PRESENT null, distinct from an omitted key. The copier must not
        // collapse the two while fixing the absent-`work_item_ref` defect.
        const request: WorkspaceKnowledgeRequest = {
            id: 'kreq-null',
            rev: 1,
            created_at: '2026-12-01T00:00:00.000Z',
            updated_at: '2026-12-01T00:01:00.000Z',
            kind: 'items',
            subject: 'an unbound item ask',
            status: 'pending',
            origin: 'crew',
            entry_missing: false,
            target_missing: false,
            story_id: null,
            work_item_ref: null
        };

        const exported = exportKnowledgeRequest(request);

        expect(exported.origin).toBe('crew');
        expect(exported.story_id).toBeNull();
        expect(exported.work_item_ref).toBeNull();
        expect(exported.entry_missing).toBe(false);
        expect(exported.target_missing).toBe(false);

        const json = JSON.parse(JSON.stringify(exported)) as Record<string, unknown>;

        expect(Object.prototype.hasOwnProperty.call(json, 'story_id')).toBe(true);
        expect(Object.prototype.hasOwnProperty.call(json, 'work_item_ref')).toBe(true);
        expect(json.story_id).toBeNull();
        expect(json.work_item_ref).toBeNull();
    });

    it('exports an empty workspace as four empty shelves, not a missing key', () => {
        const document = buildWorkspaceKnowledgeExport('story_empty', {
            characters: [],
            locations: [],
            items: [],
            skills: []
        });

        expect(document.shelves).toEqual({ characters: [], locations: [], items: [], skills: [] });
        expect(document.entries).toEqual([]);
        expect(document.requests).toEqual([]);
        expect(document.dangling_links).toEqual([]);
        expect(JSON.parse(JSON.stringify(document))).toEqual(document);
    });
});

describe('knowledge-export — filenames and the browser seam', () => {
    it('sanitizes every filename part and names scope, workspace and entry', () => {
        expect(sanitizeKnowledgeFilenamePart('  Salt / Road: Part 2  ')).toBe('salt-road-part-2');
        expect(sanitizeKnowledgeFilenamePart('...')).toBe('knowledge');
        expect(sanitizeKnowledgeFilenamePart('a'.repeat(100))).toHaveLength(64);

        const character = buildEntryKnowledgeExport(
            'story/1',
            entry('kn-char-hale'),
            fixtureKnowledgeEntries()
        );

        expect(knowledgeExportFilename(character)).toBe('knowledge-character-story-1-hale.json');

        const workspace = buildWorkspaceKnowledgeExport('Story 1', {
            characters: [],
            locations: [],
            items: [],
            skills: []
        });

        expect(knowledgeExportFilename(workspace)).toBe('knowledge-workspace-story-1.json');
    });

    it('downloads the serialized JSON through an object URL and revokes it', () => {
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:knowledge-export');
        const revokeObjectURL = vi.fn();
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        const document = buildWorkspaceKnowledgeExport('story_1', {
            characters: [],
            locations: [],
            items: [],
            skills: []
        });

        vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

        downloadKnowledgeExport(document, 'story-1.json');

        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:knowledge-export');
        expect(click).toHaveBeenCalledTimes(1);
        // The anchor is removed from the document after the click; no hidden downloader is left behind.
        expect(globalThis.document.body.querySelector('a[download="story-1.json"]')).toBeNull();
        // The blob was built from the DOCUMENT's JSON, not from rendered DOM text.
        const blob = createObjectURL.mock.calls[0]?.[0];

        expect(blob!.type).toBe('application/json');
    });
});
