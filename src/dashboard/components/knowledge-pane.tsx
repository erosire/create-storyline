// T11 — THE KNOWLEDGE SHELF RENDERER, shared by Characters, Locations, Items and Skills.
//
// WHY ONE RENDERER AND FOUR PANES. The product rule for this section is parity: whatever the
// Characters sheet can do, the other shelves do too. Four hand-written panes are how one shelf
// quietly keeps an affordance while another loses it, so the pane body, the structured entry card,
// the links/backlinks blocks and the requests list all live here; `CharactersPane`/`LocationsPane`/
// `ItemsPane`/`SkillsPane` pass a CATEGORY and nothing else. The category's words live in
// `story-nav.ts`'s one copy table, and a kind the server adds joins `WORKSPACE_KNOWLEDGE_CATEGORIES`
// or renders safely without a rewrite (unknown kinds degrade to humanized headings/rows).
//
// WHAT THE PANE RENDERS, IN ORDER. An entry is a structured record, not prose:
//   · its name, summary, importance and attribution;
//   · `fields` in a DETERMINISTIC order (known keys first, then alphabetical; see `orderedKnowledgeFields`),
//     each value rendered safely for every `JsonValue` arm — string, number, boolean, null, array, object;
//   · its citations, one list under the field they back (T-10: a source backs one claim);
//   · its typed `links`, resolved by the EXACT `(target_kind, target_id)` pair, and the derived
//     backlinks scanned from the loaded frame (never a persisted backlink field);
//   · per-entity Export and a two-step Delete.
// The requests list is the record of what the workspace ASKED, across every kind, and its fulfilled
// rows navigate to the entry they produced when that entry is in the loaded frame.
//
// WHAT THE PANE NEVER DOES. It never edits a row, never optimistically deletes one, and never
// resolves a link by name. A missing target is printed WITH its id and is not clickable; a target
// the frame has not read yet says so rather than claiming it is gone.
import { useState } from 'react';

import type {
    JsonValue,
    KnowledgeSource,
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeLink,
    WorkspaceKnowledgeRequest,
    WorkspaceKnowledgeRequestState
} from '../../types';
import type { WorkspaceKnowledgeFrame } from '../api';
import { downloadKnowledgeExport, buildCharacterKnowledgeExport, buildWorkspaceKnowledgeExport } from '../knowledge-export';
import { humanizeKnowledgeKey, knowledgeBacklinks, orderedKnowledgeFields, resolveKnowledgeTarget } from '../knowledge-links';
import type { StoryActions } from './story-contract';
import { ConfirmButton } from './story-phase-controls';
import type { StorySelection } from './story-nav';
import { knowledgeCategoryTitle, knowledgeEntries } from './story-nav';

/**
 * The words each shelf shows, in one table so the four panes cannot drift.
 *
 * `start`/`update` are DIRECTIVE sentences — they go to the Editor through `POST /stories/:id/directives`,
 * which is story-scoped — and they name the WORKSPACE surface. `empty` is the sentence for a LANDED,
 * empty shelf, which is a different claim from "the read has not landed".
 *
 * ITEMS ARE PHYSICAL OBJECTS; SKILLS ARE ABILITIES. The copy says so in both shelves, because the two
 * rows are easy to confuse in a list that does not explain itself: a harbour bell is an item, the
 * bell-ringing technique is a skill, and the workspace keeps them apart.
 */
const KNOWLEDGE_COPY: Record<WorkspaceKnowledgeCategory, { start: string; update: string; empty: string }> = {
    characters: {
        start: 'Build the workspace Characters: for each major figure, record name, want, need, arc, voice, and the state they carry now (D-9).',
        update: 'Update the workspace Characters from the current Summary: keep every established want, need and arc that still holds, and revise the state each figure carries where the story has moved.',
        empty: 'Characters are the people the books are written against — invented, adapted, or a portrait of someone alive written as fiction. Type a name or description into Character Request below, or ask the Editor to build the set.'
    },
    locations: {
        start: 'Build the workspace Locations: for each place the books move through, record what happens there, how it reads and what it forbids.',
        update: 'Update the workspace Locations from the current Summary: keep every established geography and constraint that still holds, and revise what the places do where the story has moved.',
        empty: 'Locations are the places the books move through — real, invented, or a room that exists only as a metaphor. Type a name or description into Location Request below, or ask the Editor to build the set.'
    },
    items: {
        start: 'Build the workspace Items: for each PHYSICAL OBJECT the books turn on, record what it is made of, who holds it, and what it can and cannot do.',
        update: 'Update the workspace Items from the current Summary: keep every established provenance and limit that still holds, and revise who holds what where the story has moved.',
        empty: 'Items are the PHYSICAL OBJECTS the books turn on — a citation, a key, a weapon that fires once. An ability or technique belongs on Skills, not here. Type a name or description into Item Request below, or ask the Editor to build the set.'
    },
    skills: {
        start: 'Build the workspace Skills: for each ABILITY the books turn on, record who trained it, what it can do, what it costs and where it fails.',
        update: 'Update the workspace Skills from the current Summary: keep every established ability, teacher and limit that still holds, and revise what a skill can reach where the story has moved.',
        empty: 'Skills are the ABILITIES the books turn on — reading a sealed index, ringing a tide bell true, surviving a crossing. A physical object belongs on Items, not here. Type a name or description into Skill Request below, or ask the Editor to build the set.'
    }
};

/** The category's singular noun for per-entity controls and confirmations. */
const KNOWLEDGE_SINGULAR: Record<WorkspaceKnowledgeCategory, string> = {
    characters: 'character',
    locations: 'location',
    items: 'item',
    skills: 'skill'
};

/** One human-readable word for the wire's importance ladder. */
function importanceLabel(importance: WorkspaceKnowledgeEntry['importance']): string {
    return importance;
}

/** The state word the list prints — the wire's own (`WorkspaceKnowledgeRequest.status`), never a paraphrase. */
function requestStateLabel(state: WorkspaceKnowledgeRequestState): string {
    return state;
}

/**
 * Any JSON value, safely.
 *
 * The wire's `JsonValue` is exhaustive by type, but a server is a separate program: a missing value,
 * a function-shaped value from a bad mock, or an object with a null prototype must not blank the
 * pane. The final branch prints an em dash for anything outside the contract rather than crashing or
 * printing `[object Object]`.
 */
export function KnowledgeValue({ value }: { value: JsonValue | unknown }) {
    if (value === null) {
        return (
            <span className="kn-value kn-value--null" data-json-type="null">
                —
            </span>
        );
    }

    if (Array.isArray(value)) {
        if (value.length === 0) {
            return (
                <span className="kn-value kn-value--empty" data-json-type="array">
                    []
                </span>
            );
        }

        return (
            <ul className="kn-value-list" data-json-type="array">
                {value.map((item, index) => (
                    <li className="kn-value-list-item" key={index}>
                        <KnowledgeValue value={item} />
                    </li>
                ))}
            </ul>
        );
    }

    if (typeof value === 'string') {
        return <span className="kn-value kn-value--string">{value}</span>;
    }

    if (typeof value === 'number') {
        return <span className="kn-value kn-value--number">{String(value)}</span>;
    }

    if (typeof value === 'boolean') {
        return <span className="kn-value kn-value--boolean">{value ? 'true' : 'false'}</span>;
    }

    if (typeof value === 'object') {
        // Object keys are sorted so two exports/renderings of the same value read the same; the order
        // is the desk's presentation choice, not a rewrite of the wire object.
        const keys = Object.keys(value as Record<string, unknown>).sort();

        if (keys.length === 0) {
            return (
                <span className="kn-value kn-value--empty" data-json-type="object">
                    {'{}'}
                </span>
            );
        }

        return (
            <dl className="kn-value-object" data-json-type="object">
                {keys.map((key) => (
                    <div className="kn-value-object-row" key={key}>
                        <dt className="kn-value-object-key">{humanizeKnowledgeKey(key)}</dt>
                        <dd className="kn-value-object-value">
                            <KnowledgeValue value={(value as Record<string, unknown>)[key]} />
                        </dd>
                    </div>
                ))}
            </dl>
        );
    }

    return (
        <span className="kn-value kn-value--unsupported" data-json-type="unsupported">
            —
        </span>
    );
}

/**
 * One citation, quoted rather than summarized. `url_or_title` is a title or a URL and is shown as
 * text: an export/desk link to an unknown external URL is a navigation the Author did not ask for,
 * so the citation's identity stays readable without becoming a live link.
 */
function KnowledgeSourceRow({ source }: { source: KnowledgeSource }) {
    return (
        <li className="kn-source" data-testid="knowledge-source">
            <span className="kn-source-title">{source.url_or_title}</span>
            <span className="kn-source-claim">{source.claim}</span>
            <span className="kn-source-accessed">{source.accessed_at}</span>
        </li>
    );
}

/** One entry's fields, their values and their citations, in the desk's deterministic order. */
function KnowledgeFields({ entry }: { entry: WorkspaceKnowledgeEntry }) {
    const fields = orderedKnowledgeFields(entry);

    if (fields.length === 0) {
        return (
            <p className="kn-card-empty-fields" data-testid={`knowledge-fields-empty-${entry.id}`}>
                No fields recorded for this entry yet.
            </p>
        );
    }

    return (
        <dl className="kn-fields">
            {fields.map((field, index) => (
                <div className="kn-field" key={`${field.key}:${index}`} data-field-key={field.key}>
                    <dt className="kn-field-key">{humanizeKnowledgeKey(field.key)}</dt>
                    <dd className="kn-field-value">
                        <KnowledgeValue value={field.value} />
                        {Array.isArray(field.sources) && field.sources.length > 0 ? (
                            <ul className="kn-sources" data-testid={`knowledge-field-sources-${field.key}`}>
                                {field.sources.map((source, sourceIndex) => (
                                    <KnowledgeSourceRow key={`${source.url_or_title}:${sourceIndex}`} source={source} />
                                ))}
                            </ul>
                        ) : null}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** One outgoing link's body: a button when the exact target is in the frame, text otherwise. */
function KnowledgeLinkRow({
    entry,
    link,
    knowledge,
    onSelect
}: {
    entry: WorkspaceKnowledgeEntry;
    link: WorkspaceKnowledgeLink;
    knowledge?: WorkspaceKnowledgeFrame;
    onSelect?: (selection: StorySelection) => void;
}) {
    const target = resolveKnowledgeTarget(knowledge, link.target_kind, link.target_id);
    const relation = humanizeKnowledgeKey(link.relation);
    // The test id names BOTH ends: the same relation to two skills is two rows, and a test must be
    // able to click the one it means without relying on list position.
    const testId = `knowledge-link-${entry.id}-${link.target_kind}-${link.target_id}`;

    if (target.state === 'resolved' && target.entry !== undefined) {
        return (
            <li className="kn-link-row" data-state="resolved">
                <span className="kn-link-relation">{relation}</span>
                <button
                    type="button"
                    className="kn-link"
                    data-testid={testId}
                    data-target-kind={link.target_kind}
                    data-target-id={link.target_id}
                    disabled={onSelect === undefined}
                    onClick={() => onSelect?.({ panel: link.target_kind, ref: link.target_id })}
                >
                    {`${target.entry.name} · ${knowledgeCategoryTitle(link.target_kind)}`}
                </button>
            </li>
        );
    }

    // UNREAD IS NOT MISSING. The frame has not landed, so the target is unknown: the row says that
    // and stays non-clickable, rather than claiming a row is unavailable.
    if (target.state === 'unread') {
        return (
            <li className="kn-link-row" data-state="unread">
                <span className="kn-link-relation">{relation}</span>
                <span className="kn-link kn-link--unread" data-testid={testId} data-target-id={link.target_id}>
                    {`${knowledgeCategoryTitle(link.target_kind)} · ${link.target_id} — not read yet`}
                </span>
            </li>
        );
    }

    return (
        <li className="kn-link-row" data-state="missing">
            <span className="kn-link-relation">{relation}</span>
            <span
                className="kn-link kn-link--missing"
                data-testid={testId}
                data-target-kind={link.target_kind}
                data-target-id={link.target_id}
            >
                {`${knowledgeCategoryTitle(link.target_kind)} · ${link.target_id} — unavailable`}
            </span>
        </li>
    );
}

/** One incoming edge, derived from the frame: a button to the source row when navigation is wired. */
function KnowledgeBacklinkRow({
    source,
    relation,
    target,
    onSelect
}: {
    source: WorkspaceKnowledgeEntry;
    relation: string;
    target: WorkspaceKnowledgeEntry;
    onSelect?: (selection: StorySelection) => void;
}) {
    return (
        <li className="kn-backlink-row">
            <span className="kn-link-relation">{humanizeKnowledgeKey(relation)}</span>
            <button
                type="button"
                className="kn-link"
                data-testid={`knowledge-backlink-${target.id}-${source.id}`}
                data-source-kind={source.kind}
                data-source-id={source.id}
                disabled={onSelect === undefined}
                onClick={() => onSelect?.({ panel: source.kind, ref: source.id })}
            >
                {`${source.name} · ${knowledgeCategoryTitle(source.kind)}`}
            </button>
        </li>
    );
}

/** One outgoing link and the inverse edges the loaded frame implies. */
function KnowledgeLinks({
    entry,
    knowledge,
    onSelect
}: {
    entry: WorkspaceKnowledgeEntry;
    knowledge?: WorkspaceKnowledgeFrame;
    onSelect?: (selection: StorySelection) => void;
}) {
    const backlinks = knowledgeBacklinks(knowledge, entry);
    // A mixed server may omit the array on a row written by an older build; render that as "no links"
    // rather than reading `.length` off `undefined`.
    const links = Array.isArray(entry.links) ? entry.links : [];

    return (
        <div className="kn-links">
            <section className="kn-links-block" data-testid={`knowledge-links-${entry.id}`}>
                <h5 className="kn-links-title">Links</h5>
                {links.length === 0 ? (
                    <p className="kn-links-empty">No links recorded.</p>
                ) : (
                    <ul className="kn-link-list">
                        {links.map((link, index) => (
                            <KnowledgeLinkRow
                                key={`${link.target_kind}:${link.target_id}:${link.relation}:${index}`}
                                entry={entry}
                                link={link}
                                knowledge={knowledge}
                                onSelect={onSelect}
                            />
                        ))}
                    </ul>
                )}
            </section>

            {backlinks.length === 0 ? null : (
                <section className="kn-links-block" data-testid={`knowledge-backlinks-${entry.id}`}>
                    <h5 className="kn-links-title">Backlinks</h5>
                    <ul className="kn-link-list">
                        {backlinks.map((backlink, index) => (
                            <KnowledgeBacklinkRow
                                key={`${backlink.source.id}:${backlink.relation}:${index}`}
                                source={backlink.source}
                                relation={backlink.relation}
                                target={entry}
                                onSelect={onSelect}
                            />
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

/** Export and delete for ONE entry. Delete never fires on the first press (ConfirmButton's arm step). */
function KnowledgeEntryActions({
    entry,
    category,
    knowledge,
    workspaceId,
    actions,
    onDeleted
}: {
    entry: WorkspaceKnowledgeEntry;
    category: WorkspaceKnowledgeCategory;
    knowledge?: WorkspaceKnowledgeFrame;
    workspaceId: string;
    actions: StoryActions;
    onDeleted: (entry: WorkspaceKnowledgeEntry) => void;
}) {
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const singular = KNOWLEDGE_SINGULAR[category] ?? 'entry';

    /** The export is data, not DOM: the loaded surface and the requests list are what the Author sees. */
    const exportEntry = (): void => {
        const surface = knowledge?.entries;

        if (surface === null || surface === undefined) return;

        downloadKnowledgeExport(
            buildCharacterKnowledgeExport(
                workspaceId,
                entry,
                surface,
                knowledge?.requests ?? [],
                new Date().toISOString()
            )
        );
    };

    const remove = async (): Promise<void> => {
        if (actions.deleteKnowledge === undefined || busy) return;

        setBusy(true);
        setDeleteError(null);

        try {
            const outcome = await actions.deleteKnowledge(workspaceId, category, entry.id, entry.rev);

            if (outcome.ok) {
                onDeleted(entry);
                return;
            }

            // A REFUSAL KEEPS THE ROW AND THE SELECTION. The server's sentence is printed here, beside the
            // control that raised it; the shell's error line also carries it (the store commits both).
            setDeleteError(outcome.error);
        } catch (error) {
            // A host that wires a throwing verb instead of the store's result shape still gets the same
            // rule: the row stays, and the sentence is visible rather than an unhandled rejection.
            setDeleteError(error instanceof Error ? error.message : String(error));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="kn-card-actions">
            <button
                type="button"
                className="kn-export"
                data-testid={`knowledge-export-${entry.id}`}
                disabled={knowledge?.entries === null || knowledge?.entries === undefined}
                title={`download this ${singular} as JSON — fields, links, sources and provenance`}
                onClick={exportEntry}
            >
                {`Export ${singular}`}
            </button>

            <ConfirmButton
                className="kn-delete"
                label={`Delete ${singular}`}
                confirmText={`Delete “${entry.name}” from this workspace? The other ${knowledgeCategoryTitle(category).toLowerCase()} stay.`}
                disabled={busy}
                disabledReason={
                    actions.deleteKnowledge === undefined
                        ? 'the delete route has not landed yet'
                        : 'a knowledge delete is already in flight'
                }
                onConfirm={actions.deleteKnowledge === undefined ? undefined : () => void remove()}
            />

            {deleteError === null ? null : (
                <p className="kn-delete-error" data-testid="knowledge-delete-error" title={deleteError}>
                    {deleteError}
                </p>
            )}
        </div>
    );
}

/** One knowledge row as the pane shows it: structured fields, typed edges, and the entry's controls. */
function KnowledgeEntryCard({
    entry,
    category,
    knowledge,
    workspaceId,
    actions,
    onSelect,
    onDeleted
}: {
    entry: WorkspaceKnowledgeEntry;
    category: WorkspaceKnowledgeCategory;
    knowledge?: WorkspaceKnowledgeFrame;
    workspaceId: string;
    actions: StoryActions;
    onSelect?: (selection: StorySelection) => void;
    onDeleted: (entry: WorkspaceKnowledgeEntry) => void;
}) {
    return (
        <article
            className="kn-card"
            // `data-knowledge-*` are the pane's own hooks: the id is the selection ref, and the kind lets a
            // test prove a Locations pane rendered Locations rows rather than "some rows".
            data-knowledge-id={entry.id}
            data-knowledge-kind={entry.kind}
            data-knowledge-name={entry.name}
            data-retired={entry.retired === true ? 'true' : undefined}
            data-testid={`knowledge-entry-${entry.id}`}
        >
            <header className="kn-card-head">
                <h4 className="kn-card-title">{entry.name || 'Untitled entry'}</h4>
                <span className="kn-card-importance" data-importance={entry.importance}>
                    {importanceLabel(entry.importance)}
                </span>
                {/* Attribution is the one fact about the row the Author is owed beside its name (P11):
                    whether the crew, the Researcher or they themselves wrote it. `origin` is a different
                    question — it says which book/tool first wrote the row — and is printed as provenance. */}
                {entry.author ? <span className="kn-card-author">{entry.author}</span> : null}
                {entry.retired === true ? (
                    <span className="kn-card-retired" title="the server kept this row for history rather than deleting it">
                        retired
                    </span>
                ) : null}
            </header>

            {entry.summary ? <p className="kn-card-summary">{entry.summary}</p> : null}

            <KnowledgeFields entry={entry} />
            <KnowledgeLinks entry={entry} knowledge={knowledge} onSelect={onSelect} />

            <footer className="kn-card-footer">
                <span className="kn-card-provenance" data-testid={`knowledge-provenance-${entry.id}`}>
                    {`origin: ${entry.origin}${entry.origin_story_id ? ` · from story ${entry.origin_story_id}` : ''}`}
                </span>
                {entry.migrated_from ? (
                    <span className="kn-card-provenance">{`migrated from ${entry.migrated_from}`}</span>
                ) : null}
                {/* The request that produced the row, when research answered one — the row's own proof
                    that the bar's press went somewhere, read off the entry rather than local form state. */}
                {entry.request_id ? (
                    <span className="kn-card-request" data-testid={`knowledge-entry-request-${entry.id}`}>
                        {`from the request ${entry.request_id}`}
                    </span>
                ) : null}
            </footer>

            <KnowledgeEntryActions
                entry={entry}
                category={category}
                knowledge={knowledge}
                workspaceId={workspaceId}
                actions={actions}
                onDeleted={onDeleted}
            />
        </article>
    );
}

/** A clickable resolution for one request's link, shared by `entry_id` and `target_id`. */
function RequestKnowledgeLink({
    targetId,
    kind,
    knowledge,
    onSelect,
    missingFlag,
    testId
}: {
    targetId: string;
    kind: WorkspaceKnowledgeCategory;
    knowledge?: WorkspaceKnowledgeFrame;
    onSelect?: (selection: StorySelection) => void;
    missingFlag?: boolean;
    testId: string;
}) {
    const target = resolveKnowledgeTarget(knowledge, kind, targetId);

    // The server's read flag is authoritative: it can say a row is missing even when this desk's
    // frame has not been read. It never makes a clickable target out of a row that is absent.
    if (missingFlag === true || target.state === 'missing') {
        return (
            <span className="kn-request-entry kn-request-entry--missing" data-testid={testId} data-state="missing">
                {`→ ${targetId} — unavailable`}
            </span>
        );
    }

    if (target.state === 'unread' || target.entry === undefined) {
        return (
            <span className="kn-request-entry kn-request-entry--unread" data-testid={testId} data-state="unread">
                {`→ ${targetId} — not read yet`}
            </span>
        );
    }

    return (
        <button
            type="button"
            className="kn-request-entry kn-request-entry--link"
            data-testid={testId}
            data-state="resolved"
            data-entry-id={target.entry.id}
            disabled={onSelect === undefined}
            onClick={() => onSelect?.({ panel: target.entry!.kind, ref: target.entry!.id })}
        >
            {`→ ${target.entry.name}`}
        </button>
    );
}

/**
 * Every research request and where it stands.
 *
 * WHY EVERY KIND, NOT JUST THIS PANE'S. The list is the record of what the workspace has ASKED, and
 * the bar can file a request for any kind from any pane; filtering it to the pane's kind would hide
 * a request the Author just pressed the moment they switched shelves. Each row carries its kind chip.
 *
 * LINKS NAVIGATE BY EXACT ADDRESS. A fulfilled `entry_id` and a `target_id` are resolved against the
 * loaded frame; a row the frame cannot name is printed with its id as unavailable, and a frame that
 * has not landed says "not read yet". Neither branch invents a title or falls back to a same-named
 * row.
 */
export function KnowledgeRequestList({
    requests,
    knowledge,
    onSelect
}: {
    requests: WorkspaceKnowledgeRequest[];
    knowledge?: WorkspaceKnowledgeFrame;
    onSelect?: (selection: StorySelection) => void;
}) {
    return (
        <div className="kn-requests" data-testid="knowledge-requests">
            <h4 className="kn-requests-title">Research requests</h4>

            {requests.length === 0 ? (
                <p className="kn-requests-empty" data-testid="knowledge-requests-empty">
                    Nothing requested yet. A request is the only way the Researcher is pointed at something new.
                </p>
            ) : (
                <ul className="kn-request-list">
                    {requests.map((request) => (
                        <li
                            className="kn-request"
                            key={request.id}
                            data-testid={`knowledge-request-${request.id}`}
                            data-kind={request.kind}
                        >
                            <span className="kn-request-kind">{knowledgeCategoryTitle(request.kind)}</span>
                            <span className="kn-request-subject">{request.subject}</span>
                            {/* T4 — the field is the wire's `status` (the frozen contract renamed `state`), and the
                                data attribute keeps its name so the stylesheet's per-state rules are untouched. */}
                            <span className="kn-request-state" data-state={request.status}>
                                {requestStateLabel(request.status)}
                            </span>
                            {/* The server's own sentence for a refusal or an open wait (L-13). It rides the title
                                attribute rather than a second paragraph: the row is one line in a list. */}
                            {request.note ? (
                                <span className="kn-request-note" title={request.note}>
                                    {request.note}
                                </span>
                            ) : null}
                            {/* THE REQUEST'S EXACT TARGET, when it has one. `target_id` is the entity the
                                Author asked about; the kind is the request's shelf. */}
                            {request.target_id ? (
                                <RequestKnowledgeLink
                                    targetId={request.target_id}
                                    kind={request.kind}
                                    knowledge={knowledge}
                                    onSelect={onSelect}
                                    missingFlag={request.target_missing}
                                    testId={`knowledge-request-target-${request.id}`}
                                />
                            ) : null}
                            {/* THE ANSWER research produced. A fulfilled request names the entry; the
                                button opens it when the exact row is in the frame. */}
                            {request.entry_id ? (
                                <RequestKnowledgeLink
                                    targetId={request.entry_id}
                                    kind={request.kind}
                                    knowledge={knowledge}
                                    onSelect={onSelect}
                                    missingFlag={request.entry_missing}
                                    testId={`knowledge-request-entry-${request.id}`}
                                />
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export interface KnowledgePaneProps {
    /** The shelf this pane renders. */
    category: WorkspaceKnowledgeCategory;
    /**
     * The workspace knowledge frame. `undefined` (or `entries: null`) is the read being in flight or
     * refused, which the pane says as itself; a landed surface with no rows is the empty state.
     */
    knowledge?: WorkspaceKnowledgeFrame;
    actions: StoryActions;
    /**
     * The Story the Author is standing in, for the DIRECTIVE footer only. The knowledge rows are not this
     * book's — `POST /stories/:id/directives` is the one route here that is story-scoped, and it needs the id.
     */
    storyId?: string;
    /** The workspace id the export names (the wire's `story_id`). Defaults to {@link storyId}. */
    workspaceId?: string;
    /** The rail's selected entry, when the Author clicked one row. */
    selectedRef?: string;
    /** The rail's navigation verb, so links/backlinks/request rows can move the desk. */
    onSelect?: (selection: StorySelection) => void;
}

/**
 * One knowledge shelf: its structured entries, the Editor directive beside them, and the requests list
 * under both. The Researcher request itself is the shell bar's press (see the file header).
 *
 * THE THREE READ STATES ARE NOT INTERCHANGEABLE, and this is the pane's only subtle rule:
 *   1. `entries: null` (or no frame at all) — the read has not landed or refused. The pane prints a pending
 *      line, and with an error it prints the SERVER's sentence. It must NOT print the empty state: "no
 *      characters yet" is a claim about the workspace, and an unread desk is not entitled to it.
 *   2. a landed surface with no rows of this kind — the empty state, which is a real product state and
 *      points at the two ways to fill it.
 *   3. a landed surface with rows — the cards, filtered by the rail's ref when one is open (a ref that names
 *      no row is already gone: `story-nav.selectionExists` fell the selection back to the overview).
 */
export function KnowledgePane({
    category,
    knowledge,
    actions,
    storyId,
    workspaceId,
    selectedRef,
    onSelect
}: KnowledgePaneProps) {
    const title = knowledgeCategoryTitle(category);
    const copy = KNOWLEDGE_COPY[category] ?? {
        start: `Build the workspace ${title}.`,
        update: `Update the workspace ${title}.`,
        empty: `${title} are what the workspace knows about this shelf. Ask for a row, or ask the Editor to build the set.`
    };
    const landed = knowledge !== undefined && knowledge.entries !== null && knowledge.entries !== undefined;
    const entries = knowledgeEntries(knowledge, category);
    // A ref the frame cannot name is not a filter: the pane shows the whole shelf rather than an
    // empty column, which is the same honest fallback the cast sheet used for a ref it could not resolve.
    const shown = selectedRef ? entries.filter((entry) => entry.id === selectedRef) : entries;
    const canAskEditor = Boolean(actions.sendDirective && storyId);
    // `degraded` is the wire's own word for "the store could not answer part of this read".
    const partial = landed && knowledge?.entries?.degraded === true;
    // The empty heading is the only copy that changes: a kind this read failed to fetch says so instead of
    // claiming the workspace has none, and the two ways to fill the sheet stay offered either way.
    const emptyTitle = selectedRef
        ? 'No entry under this selection'
        : partial
          ? `${title} not read this time`
          : `No ${title.toLowerCase()} yet`;

    // The export names the workspace its frame belongs to; the directive footer names the Story. They are
    // the same id on the wire today, but the pane keeps the two props apart so a host can say so explicitly.
    const exportWorkspaceId = workspaceId ?? storyId ?? '';

    /** One directive, addressed to the Editor — the only route that can ask the crew to work. */
    const askEditor = (text: string): void => {
        if (!storyId) return;
        void actions.sendDirective?.(storyId, text);
    };

    /** The whole workspace's export: all four shelves, every request, and the dangling edges. */
    const exportWorkspace = (): void => {
        const surface = knowledge?.entries;

        if (surface === null || surface === undefined) return;

        downloadKnowledgeExport(
            buildWorkspaceKnowledgeExport(
                exportWorkspaceId,
                surface,
                knowledge?.requests ?? [],
                new Date().toISOString()
            )
        );
    };

    /**
     * A deleted row resets the selection to this shelf. The shell owns the selection, so the pane asks
     * for the move only when the row the Author is looking at is the one that left; the refreshed frame
     * is already on its way from the delete verb, and `selectionExists` would otherwise leave a dead ref
     * in the directive bar.
     */
    const onDeleted = (entry: WorkspaceKnowledgeEntry): void => {
        if (entry.id === selectedRef) onSelect?.({ panel: category });
    };

    return (
        <section className={`sv-pane sv-knowledge sv-knowledge--${category}`} aria-label={title}>
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">{title}</h3>
                {/* WHAT THIS BADGE SAID BEFORE THE WORKSPACE UPGRADE (2026-11-29): "shared by every Story and it
                    outlives them". Both halves became false on the day Knowledge became a workspace's own — the
                    rows belong to THIS workspace, the desk reads them with `?story_id=`, and deleting the
                    workspace deletes them. The clause worth KEEPING is the last one — this is still not a step
                    the Author signs off, and the badge is where the pane says so. */}
                <span className="sv-pane-badge">
                    this workspace&apos;s knowledge · it is read per workspace and goes when the workspace goes ·
                    researched, not a signed phrase
                </span>
                <button
                    type="button"
                    className="kn-export-workspace"
                    data-testid="knowledge-export-workspace"
                    disabled={!landed}
                    title="download every shelf, every request and every dangling link as one JSON document"
                    onClick={exportWorkspace}
                >
                    Export workspace Knowledge
                </button>
            </header>

            {/* THE PARTIAL FLAG, printed over whatever rows did land. A degraded read is not an error and not an
                empty sheet: it is an answer the store knows is incomplete, and the Author has to be able to tell
                it from "the workspace has none of these". */}
            {partial ? (
                <p className="kn-partial" data-testid="knowledge-partial">
                    {`The knowledge store answered only partly: ${title.toLowerCase()} rows may be missing.`}
                </p>
            ) : null}

            {!landed ? (
                knowledge?.error ? (
                    <p
                        className="kn-pending kn-pending--error"
                        data-testid="knowledge-error"
                        title={knowledge.error}
                    >
                        {`${title} unread: ${knowledge.error}`}
                    </p>
                ) : (
                    <p className="kn-pending" data-testid="knowledge-pending">
                        {`reading the workspace ${title.toLowerCase()}…`}
                    </p>
                )
            ) : shown.length === 0 ? (
                <div className="kn-empty" data-testid="knowledge-empty">
                    <h4 className="kn-empty-title">{emptyTitle}</h4>
                    <p className="kn-empty-hint">{copy.empty}</p>

                    <button
                        type="button"
                        className="kn-start"
                        data-testid="knowledge-start"
                        disabled={!canAskEditor}
                        title={
                            canAskEditor
                                ? `Ask the Editor to build the workspace ${title.toLowerCase()}.`
                                : 'The directive route has not landed yet.'
                        }
                        onClick={() => askEditor(copy.start)}
                    >
                        {`Start ${title}`}
                    </button>
                </div>
            ) : (
                <>
                    <div className="kn-list">
                        {shown.map((entry) => (
                            <KnowledgeEntryCard
                                key={entry.id}
                                entry={entry}
                                category={category}
                                knowledge={knowledge}
                                workspaceId={exportWorkspaceId}
                                actions={actions}
                                onSelect={onSelect}
                                onDeleted={onDeleted}
                            />
                        ))}
                    </div>

                    <footer className="kn-actions">
                        <button
                            type="button"
                            className="kn-update"
                            data-testid="knowledge-update"
                            disabled={!canAskEditor}
                            title={
                                canAskEditor
                                    ? `Ask the Editor to refresh the workspace ${title.toLowerCase()}.`
                                    : 'The directive route has not landed yet.'
                            }
                            onClick={() => askEditor(copy.update)}
                        >
                            {`Update ${title}`}
                        </button>
                        <span className="kn-actions-hint">
                            The crew and the Researcher keep this workspace&apos;s rows current — and they go when
                            the workspace goes.
                        </span>
                    </footer>
                </>
            )}

            <KnowledgeRequestList requests={knowledge?.requests ?? []} knowledge={knowledge} onSelect={onSelect} />
        </section>
    );
}

export default KnowledgePane;
