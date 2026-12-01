// T11 — THE KNOWLEDGE EXPORT, BUILT FROM THE AUTHORITATIVE FRAME.
//
// WHY THERE IS NO SERVER EXPORT ROUTE. The desk already holds the workspace's loaded Knowledge
// frame — the same rows the shelves render — and an export is a projection of that data, not a
// second store. Building it here keeps the export exactly what the Author can see and review, and
// avoids a route that could drift from the shelves' read. Nothing is scraped from the DOM: every
// field below is a record field, so an export of a row the pane filtered out is still the row the
// server sent.
//
// DETERMINISTIC CORE, EFFECTS AT THE EDGE. `build*Export` never reads a clock, the filesystem or the
// browser. The caller may pass `exported_at`; when it does not, no timestamp is written at all
// (rather than a value that changes between two calls over identical input). The browser download
// helper is the only effectful function, and it is deliberately a small, replaceable seam.
//
// ALL FOUR SHELVES ARE ALWAYS PRESENT in a workspace export — including Locations and an empty
// Skills array — because a consumer must not have to guess whether a missing key means "this build
// shipped another shelf vocabulary" or "the export was truncated". Entries are sorted by id within
// each shelf so two exports of one frame are byte-identical regardless of the server's list order.
import type {
    KnowledgeImportance,
    KnowledgeRequestOrigin,
    KnowledgeSource,
    JsonValue,
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeLink,
    WorkspaceKnowledgeRequest,
    WorkspaceKnowledgeRequestState
} from '../types';
import { WORKSPACE_KNOWLEDGE_CATEGORIES } from '../types';
import type { WorkspaceKnowledgeFrame, WorkspaceKnowledgeSurface } from './api';

/** Either half of the loaded state: the raw shelf surface, or the frame that carries it with requests. */
export type KnowledgeExportSource = WorkspaceKnowledgeSurface | WorkspaceKnowledgeFrame;

/** The shelf surface inside a source; `null` is an unread frame. */
function surfaceOf(source: KnowledgeExportSource | null | undefined): WorkspaceKnowledgeSurface | null {
    if (source === null || source === undefined) return null;

    return 'entries' in source ? source.entries : source;
}

/** The request rows the source carries, unless the caller explicitly supplied its own list. */
function requestsOf(
    source: KnowledgeExportSource | null | undefined,
    supplied: WorkspaceKnowledgeRequest[] | undefined
): WorkspaceKnowledgeRequest[] {
    if (supplied !== undefined) return supplied;

    return source !== null && source !== undefined && 'requests' in source ? source.requests : [];
}

/** The export schema's only version today. Bump ONLY for a breaking shape change. */
export const KNOWLEDGE_EXPORT_SCHEMA_VERSION = 1 as const;

/**
 * The export's scope. `workspace` is the four-shelf document; the singular words name one entry's shelf.
 * `entry` is the forward-compatible fallback for a kind this build does not know (the pane can render a
 * shelf key a newer server sent; its export still names an entry rather than mislabelling a character).
 */
export type KnowledgeExportScope = 'character' | 'location' | 'item' | 'skill' | 'entry' | 'workspace';

/** One shelf's singular scope word, i.e. every scope except the whole workspace. */
export type KnowledgeEntryExportScope = Exclude<KnowledgeExportScope, 'workspace'>;

/** The singular scope word for each shelf; R8 (2026-12-01) — a location export must not say `character`. */
const ENTRY_EXPORT_SCOPES: Record<WorkspaceKnowledgeCategory, KnowledgeEntryExportScope> = {
    characters: 'character',
    locations: 'location',
    items: 'item',
    skills: 'skill'
};

/** The scope word one entry's export carries, derived from the entry's own kind. */
export function knowledgeExportScopeFor(kind: WorkspaceKnowledgeCategory): KnowledgeEntryExportScope {
    return ENTRY_EXPORT_SCOPES[kind] ?? 'entry';
}

/** One field as it is exported: the wire value verbatim, with its citations made explicit. */
export interface ExportedKnowledgeField {
    key: string;
    value: JsonValue;
    /** Always an array: a field without citations exports as `[]`, not as an absent key. */
    sources: KnowledgeSource[];
}

/** One Knowledge entry as it is exported, with its stable address and provenance. */
export interface ExportedKnowledgeEntry {
    id: string;
    rev: number;
    kind: WorkspaceKnowledgeCategory;
    name: string;
    summary?: string;
    fields: ExportedKnowledgeField[];
    links: WorkspaceKnowledgeLink[];
    /** Every source on every field, in field/key order. The per-field citations stay above too. */
    sources: KnowledgeSource[];
    importance: KnowledgeImportance;
    origin: WorkspaceKnowledgeEntry['origin'];
    origin_story_id: string | null;
    request_id?: string;
    migrated_from?: string;
    author?: string;
    retired: boolean;
    created_at: string;
    updated_at: string;
}

/**
 * One request as it is exported. `entry_id`/`target_id` are kept even when the target is gone.
 *
 * T15 — EVERY DECLARED PROVENANCE/CONTEXT FIELD TRAVELS. The first pass copied only the address
 * and the two bookkeeping stamps, so an exported request lost the Author's `brief` and the
 * `requested_at`/`resolved_at` lifecycle the mirror declares.
 *
 * T19 — THE EXPORT MIRRORS THE ACTUAL WIRE ROW, NOT THE OLD ASSUMED ONE. `origin` is required;
 * `entry_missing`/`target_missing` are required booleans (false is a proved answer and must survive);
 * and `story_id`, `work_item_ref` and `outcome` are optional exactly as on `KnowledgeRequestRow`.
 * In particular an absent `work_item_ref` stays ABSENT — not `undefined` and not a null the desk
 * invented — so the serialized JSON genuinely omits the key. All T15 behaviour (brief/note,
 * lifecycle stamps, exact address fields) remains.
 */
export interface ExportedKnowledgeRequest {
    id: string;
    rev: number;
    kind: WorkspaceKnowledgeCategory;
    subject: string;
    /** The scope the Author gave the ask; absent when the request named none. */
    brief?: string;
    status: WorkspaceKnowledgeRequestState;
    /** T19 — required request provenance (author/editor/crew). */
    origin: KnowledgeRequestOrigin;
    entry_id?: string;
    target_id?: string;
    /** T19 — required wire read flags; `false` is a value and is exported as such. */
    entry_missing: boolean;
    target_missing: boolean;
    /** The server's own sentence for a refusal or an open wait. */
    note?: string;
    /** T19 — optional on the wire; absent when the server omitted it (not normalised to null). */
    story_id?: string | null;
    /** T19 — optional on the wire; absent until the sweep arms it, and preserved as absent. */
    work_item_ref?: string | null;
    /** T19 — the settled pass's own sentence, when the stored row carries one. */
    outcome?: string;
    /** When the request was filed, when the server declared it separately from `created_at`. */
    requested_at?: string;
    /** When it reached `fulfilled`/`refused`; absent while the row is still open. */
    resolved_at?: string;
    created_at: string;
    updated_at: string;
}

/** One link that names no row in the exported frame, with both ends named. */
export interface ExportedDanglingLink {
    from_kind: WorkspaceKnowledgeCategory;
    from_id: string;
    relation: string;
    target_kind: WorkspaceKnowledgeCategory;
    target_id: string;
}

/** The workspace export's four shelves, each sorted by id. */
export type ExportedKnowledgeShelves = Record<WorkspaceKnowledgeCategory, ExportedKnowledgeEntry[]>;

/**
 * The whole export document.
 *
 * `entry` is present on an entry export; `shelves` is present on a workspace export. `entries` is
 * present on both (the entry export's one row, or every row flattened from the shelves), so a
 * consumer has one list to iterate and does not have to branch on scope for the common case.
 */
export interface KnowledgeExportDocument {
    schema_version: typeof KNOWLEDGE_EXPORT_SCHEMA_VERSION;
    workspace_id: string;
    scope: KnowledgeExportScope;
    /** Only when the caller supplied one; the pure builder never reads a clock. */
    exported_at?: string;
    entry?: ExportedKnowledgeEntry;
    entries: ExportedKnowledgeEntry[];
    /** Workspace exports only: ALL FOUR shelves, empty shelves included. */
    shelves?: ExportedKnowledgeShelves;
    /** Requests linked to the exported rows (entry scope) or every workspace request. Sorted by id. */
    requests: ExportedKnowledgeRequest[];
    /**
     * Links in the frame that name no exact `(kind, id)`, sorted deterministically. Workspace scope
     * reports every shelf; entry scope reports ONLY the exported row's outgoing edges.
     */
    dangling_links: ExportedDanglingLink[];
}

/** Stable id ordering: locale-independent and byte-stable across machines. */
function byId(left: { id: string }, right: { id: string }): number {
    if (left.id === right.id) return 0;

    return left.id < right.id ? -1 : 1;
}

/** Copy one entry's wire fields, making each field's citations explicit (`[]` when absent). */
function exportFields(entry: WorkspaceKnowledgeEntry): ExportedKnowledgeField[] {
    // Missing arrays are tolerated for the same reason the pane tolerates them: a mixed server must
    // produce a valid document with zero fields, not throw while it is serialising the download.
    return (Array.isArray(entry.fields) ? entry.fields : []).map((field) => ({
        key: field.key,
        value: field.value,
        sources: field.sources === undefined ? [] : field.sources.map((source) => ({ ...source }))
    }));
}

/** Flatten every citation on the entry, in field order, so a consumer can audit sources without walking fields. */
function exportSources(fields: ExportedKnowledgeField[]): KnowledgeSource[] {
    return fields.flatMap((field) => field.sources.map((source) => ({ ...source })));
}

/** One entry, copied field by field rather than spread, so a new wire field is a deliberate export change. */
export function exportKnowledgeEntry(entry: WorkspaceKnowledgeEntry): ExportedKnowledgeEntry {
    const fields = exportFields(entry);

    return {
        id: entry.id,
        rev: entry.rev,
        kind: entry.kind,
        name: entry.name,
        ...(entry.summary === undefined ? {} : { summary: entry.summary }),
        fields,
        links: (Array.isArray(entry.links) ? entry.links : []).map((link) => ({ ...link })),
        sources: exportSources(fields),
        importance: entry.importance,
        origin: entry.origin,
        origin_story_id: entry.origin_story_id ?? null,
        ...(entry.request_id === undefined ? {} : { request_id: entry.request_id }),
        ...(entry.migrated_from === undefined ? {} : { migrated_from: entry.migrated_from }),
        ...(entry.author === undefined ? {} : { author: entry.author }),
        retired: entry.retired === true,
        created_at: entry.created_at,
        updated_at: entry.updated_at
    };
}

/**
 * One request, copied field by field; optional provenance survives only when the server sent it.
 *
 * T15 — THE COPIER IS THE MIRROR'S COMPLETE FIELD LIST. `brief`, `requested_at` and `resolved_at`
 * were the three omissions; keeping the explicit copy (rather than spreading) makes the next wire
 * field a deliberate export decision instead of an accidental leak.
 *
 * T19 — REQUIREDNESS IS COPIED, NOT GUESSED. `origin` and both read flags are unconditional because
 * the wire row always carries them (including `false`); `story_id`, `work_item_ref` and `outcome`
 * are conditional so an omitted canonical key stays omitted. Writing `work_item_ref:
 * request.work_item_ref` unconditionally was the T18 defect: the object key became `undefined` and
 * `JSON.stringify` deleted it, so a field the export schema declared required vanished from the
 * downloaded JSON. Absence is now represented by absence, not by an undefined required property.
 */
export function exportKnowledgeRequest(request: WorkspaceKnowledgeRequest): ExportedKnowledgeRequest {
    return {
        id: request.id,
        rev: request.rev,
        kind: request.kind,
        subject: request.subject,
        ...(request.brief === undefined ? {} : { brief: request.brief }),
        status: request.status,
        origin: request.origin,
        ...(request.entry_id === undefined ? {} : { entry_id: request.entry_id }),
        ...(request.target_id === undefined ? {} : { target_id: request.target_id }),
        // Required wire flags: false is a fact the consumer must receive.
        entry_missing: request.entry_missing,
        target_missing: request.target_missing,
        ...(request.note === undefined ? {} : { note: request.note }),
        ...(request.story_id === undefined ? {} : { story_id: request.story_id }),
        ...(request.work_item_ref === undefined ? {} : { work_item_ref: request.work_item_ref }),
        ...(request.outcome === undefined ? {} : { outcome: request.outcome }),
        ...(request.requested_at === undefined ? {} : { requested_at: request.requested_at }),
        ...(request.resolved_at === undefined ? {} : { resolved_at: request.resolved_at }),
        created_at: request.created_at,
        updated_at: request.updated_at
    };
}

/** The outgoing-edge source an export is scoped to; omitted means "every row in the surface". */
export interface KnowledgeDanglingSource {
    kind: WorkspaceKnowledgeCategory;
    id: string;
}

/**
 * Every dangling edge in a loaded surface, sorted by shelf/id then wire order.
 *
 * `null`/absent returns `[]`: an unread frame has not proved any edge missing. The target index is
 * ALWAYS built from the whole surface, so an entry export still does not call a sibling dangling
 * merely because only one row is being exported — the frame proved that target exists.
 *
 * T15 — `source` SCOPES THE REPORT TO THAT ROW'S OWN OUTGOING EDGES. An entry export previously
 * walked every shelf, so Vance's document could name a Curator-only edge. With `source` supplied only
 * that exact `(kind, id)` row is scanned; an absent or unrelated source therefore contributes
 * nothing, rather than inheriting another row's broken edge. Workspace exports omit the
 * argument and keep the all-shelf report. This is the ONE dangling implementation — the dead
 * `knowledge-links.ts` copy and its false parity comment were removed with this correction.
 */
export function exportDanglingLinks(
    surface: WorkspaceKnowledgeSurface,
    source?: KnowledgeDanglingSource
): ExportedDanglingLink[] {
    const idsByKind = new Map<WorkspaceKnowledgeCategory, Set<string>>();

    for (const kind of WORKSPACE_KNOWLEDGE_CATEGORIES) {
        const bucket = surface[kind];

        idsByKind.set(kind, new Set(Array.isArray(bucket) ? bucket.map((entry) => entry.id) : []));
    }

    const dangling: ExportedDanglingLink[] = [];
    // A scoped export reads one shelf; a workspace export reads all four in wire order.
    const shelves = source === undefined ? WORKSPACE_KNOWLEDGE_CATEGORIES : [source.kind];

    for (const kind of shelves) {
        const bucket = surface[kind];

        if (!Array.isArray(bucket)) continue;

        // Scoped to ONE row by exact id. Filtering (rather than looking up a single entry) preserves
        // duplicate-id rows the server should not send but the desk must still not hide.
        const entries = (source === undefined ? [...bucket] : bucket.filter((entry) => entry.id === source.id)).sort(byId);

        for (const entry of entries) {
            for (const link of Array.isArray(entry.links) ? entry.links : []) {
                if (idsByKind.get(link.target_kind)?.has(link.target_id) === true) continue;

                dangling.push({
                    from_kind: kind,
                    from_id: entry.id,
                    relation: link.relation,
                    target_kind: link.target_kind,
                    target_id: link.target_id
                });
            }
        }
    }

    return dangling;
}

/** The four shelves with every entry exported, each list sorted by id. Empty shelves stay present. */
export function exportKnowledgeShelves(surface: WorkspaceKnowledgeSurface): ExportedKnowledgeShelves {
    const shelves = {} as ExportedKnowledgeShelves;

    for (const kind of WORKSPACE_KNOWLEDGE_CATEGORIES) {
        const bucket = surface[kind];

        shelves[kind] = (Array.isArray(bucket) ? [...bucket] : []).sort(byId).map(exportKnowledgeEntry);
    }

    return shelves;
}

/**
 * Requests that name the exported entry, either as the request's answer (`entry_id`), as the entity
 * asked about (`target_id`), or through the entry's back-reference (`entry.request_id`).
 *
 * T15 — THE KIND IS HALF THE ADDRESS. The id checks alone attached a malformed request from another
 * shelf whenever its id happened to equal the entry's (an Item request targeting a character id). A
 * request's `kind` is the shelf the ask and its answer belong to, so the exact `(kind, id)` pair is
 * required for `entry_id`/`target_id`, and the same gate guards the `request_id` back-reference (the
 * producing request cannot belong to another shelf). Sorted by id so an export of one frame is stable.
 */
function requestsForEntry(
    entry: WorkspaceKnowledgeEntry,
    requests: WorkspaceKnowledgeRequest[]
): ExportedKnowledgeRequest[] {
    return requests
        .filter(
            (request) =>
                request.kind === entry.kind &&
                (request.entry_id === entry.id ||
                    request.target_id === entry.id ||
                    (entry.request_id !== undefined && request.id === entry.request_id))
        )
        .sort(byId)
        .map(exportKnowledgeRequest);
}

/**
 * ONE ENTRY'S export — any shelf, not just Characters (R8, 2026-12-01). The document's `scope` is derived
 * from `entry.kind` (`knowledgeExportScopeFor`), so a Location download says `location`, an Item says
 * `item`, and a Skill says `skill`; the filename follows the same word. Before this correction every
 * per-entry export said `character`, which mislabelled three shelves.
 *
 * The frame is still the authority for dangling links: a link to a sibling that the workspace knows is NOT
 * reported as dangling just because the entry export contains only this one row — the frame proved the
 * target exists.
 *
 * T15 — BUT ONLY THIS ENTRY'S OWN OUTGOING EDGES ARE REPORTED. The frame-wide target index is still the
 * resolver; the `source` scope narrows the scan, so a Curator-only broken edge cannot appear in Vance's
 * document, and a Location's document cannot inherit a dangling edge from a Character. An unread frame
 * (`entries:null`) has proved nothing and reports none.
 */
export function buildEntryKnowledgeExport(
    workspaceId: string,
    entry: WorkspaceKnowledgeEntry,
    knowledge: KnowledgeExportSource | null | undefined,
    requests?: WorkspaceKnowledgeRequest[],
    exportedAt?: string
): KnowledgeExportDocument {
    const exported = exportKnowledgeEntry(entry);
    const surface = surfaceOf(knowledge);

    return {
        schema_version: KNOWLEDGE_EXPORT_SCHEMA_VERSION,
        workspace_id: workspaceId,
        scope: knowledgeExportScopeFor(entry.kind),
        ...(exportedAt === undefined ? {} : { exported_at: exportedAt }),
        entry: exported,
        entries: [exported],
        requests: requestsForEntry(entry, requestsOf(knowledge, requests)),
        dangling_links:
            surface === null ? [] : exportDanglingLinks(surface, { kind: entry.kind, id: entry.id })
    };
}

/**
 * THE WHOLE WORKSPACE'S export. Every row of all four shelves, every request the workspace filed,
 * and every edge that names no row in the frame. A frame supplies its own request rows; a caller
 * holding only the shelf read may pass `[]` (or omit the argument and get `[]`), and the document
 * still carries the `requests` key rather than dropping it.
 */
export function buildWorkspaceKnowledgeExport(
    workspaceId: string,
    source: KnowledgeExportSource,
    requests?: WorkspaceKnowledgeRequest[],
    exportedAt?: string
): KnowledgeExportDocument {
    const surface = surfaceOf(source);

    // A workspace export needs a loaded surface: with `entries:null` there are no shelves to write, and
    // inventing four empty ones would be the desk claiming a read it never received.
    if (surface === null) {
        throw new Error('a workspace knowledge export needs a loaded workspace frame');
    }

    const shelves = exportKnowledgeShelves(surface);
    const entries = WORKSPACE_KNOWLEDGE_CATEGORIES.flatMap((kind) => shelves[kind]);

    return {
        schema_version: KNOWLEDGE_EXPORT_SCHEMA_VERSION,
        workspace_id: workspaceId,
        scope: 'workspace',
        ...(exportedAt === undefined ? {} : { exported_at: exportedAt }),
        entries,
        shelves,
        requests: [...requestsOf(source, requests)].sort(byId).map(exportKnowledgeRequest),
        dangling_links: exportDanglingLinks(surface)
    };
}

/**
 * A filename safe on every desktop: lowercase, ASCII-ish, no path separators or shell metacharacters,
 * bounded length. The parts are joined with `-`; an empty part is dropped rather than producing `--`.
 */
export function sanitizeKnowledgeFilenamePart(value: string): string {
    const cleaned = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        // A run of dots is never meaningful in a filename part and `..` is the one sequence a download
        // consumer could read as a path step; collapse it before trimming the ends.
        .replace(/\.{2,}/g, '.')
        .replace(/^[-.]+|[-.]+$/g, '')
        .slice(0, 64)
        .replace(/[-.]+$/g, '');

    return cleaned.length === 0 ? 'knowledge' : cleaned;
}

/** The deterministic download name for a document; the caller may override it at the effect seam. */
export function knowledgeExportFilename(document: KnowledgeExportDocument): string {
    const parts = [
        'knowledge',
        document.scope,
        sanitizeKnowledgeFilenamePart(document.workspace_id),
        document.entry === undefined ? undefined : sanitizeKnowledgeFilenamePart(document.entry.name)
    ].filter((part): part is string => part !== undefined);

    return `${parts.join('-')}.json`;
}

/**
 * THE BROWSER EFFECT. Serializes the document, hands it to an object URL, clicks an anchor and
 * revokes the URL immediately. The URL is revoked even if the click throws, so a blocked download
 * cannot leak a blob for the life of the tab. This is the only function in the module that touches
 * `document`/`URL`, which is why the builders above can run under vite-node without a DOM.
 */
export function downloadKnowledgeExport(
    payload: KnowledgeExportDocument,
    filename: string = knowledgeExportFilename(payload)
): void {
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = globalThis.document.createElement('a');

    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';

    try {
        globalThis.document.body.append(anchor);
        anchor.click();
    } finally {
        anchor.remove();
        URL.revokeObjectURL(url);
    }
}
