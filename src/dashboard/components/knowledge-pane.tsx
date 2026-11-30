// The KNOWLEDGE section's shared pane: the three workspace subdirectories (Characters, Locations,
// Items) in ONE renderer, plus the request form and the requests list every subdirectory carries.
//
// WHY ONE RENDERER AND THREE PANES. The user's rule for this section is consistency — "whatever the
// Characters sheet can do, the others do too" — and three hand-written panes is how one pane quietly
// keeps the request form while another loses it. So the pane body, the entry card, the request form and
// the requests list all live here, and `CharactersPane`/`LocationsPane`/`ItemsPane` pass a CATEGORY plus
// their own words. A new kind the server adds joins the rail through
// `WORKSPACE_KNOWLEDGE_CATEGORIES` (the wire mirror) and gets this same surface for free.
//
// WHY THIS READS A WORKSPACE FRAME AND NOT THE STORY. The rows used to be `view.cast`, a slice of the
// Story payload, and the pane's whole vocabulary followed ("the cast the STORY is written against"). The
// rows are the workspace's own now (W-DESK, 2026-11-29): `GET /knowledge?story_id=` answers THIS workspace's
// Characters/Locations/Items, the store keeps one frame per workspace, and deleting the workspace deletes the
// rows with it. So the pane takes `knowledge` (the frame `StorylineApp.tsx` resolves out of
// `state.ts:workspaceKnowledge` for the workspace on screen) and NEVER filters it by the open Story — and it
// does not take `StoryViewData` at all, because nothing about a knowledge row depends on a book. The one
// story-shaped thing left here is the directive footer, whose route really is story-scoped, and that arrives
// as a bare `storyId`.
//
// WHAT THE PANE NEVER DOES: EDIT A ROW. Its two ways of asking (the Editor directive, and the Researcher
// request) are both writes somebody else performs, which is the rule the cast sheet already lived by and
// the reason the request record — not an entry — is what the form gets back.
import { useState } from 'react';
import type {
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeRequest,
    WorkspaceKnowledgeRequestState
} from '../../types';
import type { KnowledgeRequestPress, WorkspaceKnowledgeFrame } from '../api';
import type { StoryActions } from './story-contract';
import { knowledgeCategoryTitle, knowledgeEntries, STORY_KNOWLEDGE } from './story-nav';

/**
 * The words each subdirectory shows, in one table so the three panes cannot drift.
 *
 * `start`/`update` are DIRECTIVE sentences — they go to the Editor through `POST /stories/:id/directives`,
 * which is story-scoped — and they name the WORKSPACE surface rather than "the story's sheet", because
 * that is what the Editor would be editing. `empty` is the sentence for a landed, empty category, which
 * is a different claim from "the read has not landed" (see `KnowledgePane`'s three states).
 */
const KNOWLEDGE_COPY: Record<WorkspaceKnowledgeCategory, { start: string; update: string; empty: string }> = {
    characters: {
        start: 'Build the workspace Characters: for each major figure, record name, want, need, arc, voice, and the state they carry now (D-9).',
        update: 'Update the workspace Characters from the current Summary: keep every established want, need and arc that still holds, and revise the state each figure carries where the story has moved.',
        empty: 'Characters are the people the books are written against — invented, adapted, or a portrait of someone alive written as fiction. Ask the Researcher for one, or the Editor to build the set.'
    },
    locations: {
        start: 'Build the workspace Locations: for each place the books move through, record what happens there, how it reads and what it forbids.',
        update: 'Update the workspace Locations from the current Summary: keep every established geography and constraint that still holds, and revise what the places do where the story has moved.',
        empty: 'Locations are the places the books move through — real, invented, or a room that exists only as a metaphor. Ask the Researcher for one, or the Editor to build the set.'
    },
    items: {
        start: 'Build the workspace Items: for each object the books turn on, record what it is, who holds it, and what it can and cannot do.',
        update: 'Update the workspace Items from the current Summary: keep every established provenance and limit that still holds, and revise who holds what where the story has moved.',
        empty: 'Items are the objects the books turn on — a citation, a key, a weapon that fires once. Ask the Researcher for one, or the Editor to build the set.'
    }
};

/** One knowledge row as the pane shows it: the subject, what is known about it, and who wrote it. */
function KnowledgeEntryCard({ entry }: { entry: WorkspaceKnowledgeEntry }) {
    return (
        <article
            className="kn-card"
            // `data-knowledge-*` are the pane's own hooks: the id is the selection ref, and the kind lets a
            // test prove a Locations pane rendered Locations rows rather than "some rows".
            data-knowledge-id={entry.id}
            data-knowledge-kind={entry.kind}
            data-testid={`knowledge-entry-${entry.id}`}
        >
            <header className="kn-card-head">
                <h4 className="kn-card-title">{entry.title || 'Untitled entry'}</h4>
                {/* The attribution is the one fact about the row the pane prints beside the title: the Author
                    is owed to know whether the crew, the Researcher or they themselves wrote it (P11). */}
                {entry.author ? <span className="kn-card-author">{entry.author}</span> : null}
            </header>

            <p className="kn-card-detail">{entry.detail || 'Nothing recorded for this entry yet.'}</p>

            {/* The request that produced the row, when research answered one — the row's own proof that the
                form's press went somewhere, read off the entry rather than from local form state. */}
            {entry.request_id ? (
                <p className="kn-card-request" data-testid={`knowledge-entry-request-${entry.id}`}>
                    {`from the request ${entry.request_id}`}
                </p>
            ) : null}
        </article>
    );
}

/**
 * The Author's one write into the surface: a request for knowledge the Researcher has not been asked for.
 *
 * WHY THE FORM IS IN THE PANE AND NOT ON ITS OWN RAIL ROW. The rail's Knowledge section is exactly three
 * subdirectories; the request is not a fourth kind of knowledge, it is a question about one of them, and
 * a form that sat outside the pane the Author is reading would make them choose the category twice. The
 * selector therefore DEFAULTS to the pane's kind and still offers the other two — asking about a location
 * while standing in Characters is one switch, not a trip through the rail.
 *
 * WHY THE ANSWER IS A REQUEST. `POST /knowledge/requests` returns the request row with its status; the
 * entry appears on the next `GET /knowledge` when research lands. The form therefore confirms the
 * REQUEST ("asked, pending") and never pretends an entry exists — the pane's own list of requests is what
 * tracks it from then on.
 */
export function KnowledgeRequestForm({
    actions,
    kind,
    knowledge
}: {
    actions: StoryActions;
    /** The kind the selector opens on — the subdirectory the Author is standing in. */
    kind: WorkspaceKnowledgeCategory;
    /** Read only for the busy line below: a request already researching the same subject is worth naming. */
    knowledge?: WorkspaceKnowledgeFrame;
}) {
    const [subject, setSubject] = useState('');
    const [brief, setBrief] = useState('');
    const [selected, setSelected] = useState<WorkspaceKnowledgeCategory>(kind);
    const [busy, setBusy] = useState(false);
    /** The request this press answered, kept so the confirmation survives the re-render the verb causes. */
    const [sent, setSent] = useState<WorkspaceKnowledgeRequest | null>(null);

    const canAsk = subject.trim().length > 0 && !busy && Boolean(actions.requestKnowledge);

    const ask = async (): Promise<void> => {
        if (!canAsk) return;

        // THE PRESS, NOT THE BODY: the pane names the question and the kind, and the workspace is the shell's scope
        // (`shell-binding.ts:requestKnowledge` puts `story_id` in the body from the workspace its rail is standing
        // in). `api.ts:KnowledgeRequestPress` is that shape; the wire's `KnowledgeRequestInput` needs the id, and
        // this pane has no honest way to name one.
        const input: KnowledgeRequestPress = {
            kind: selected,
            subject: subject.trim(),
            ...(brief.trim().length > 0 ? { brief: brief.trim() } : {})
        };

        setBusy(true);

        // `null` is the store's word for "the route refused" (L-13's sentence is already in the shell's
        // error line), so the confirmation is only kept when a request row actually came back. The body is
        // cleared on a landed press and left intact otherwise, so the Author never retypes into a refusal.
        const created = await Promise.resolve(actions.requestKnowledge?.(input)).catch(() => null);

        if (created) {
            setSubject('');
            setBrief('');
            setSent(created as WorkspaceKnowledgeRequest);
        }

        setBusy(false);
    };

    return (
        <form
            className="kn-request-form"
            data-testid="knowledge-request-form"
            onSubmit={(event) => {
                event.preventDefault();
                void ask();
            }}
        >
            <h4 className="kn-request-form-title">Ask the Researcher</h4>
            <p className="kn-request-form-hint">
                Knowledge belongs to the workspace, not to this Story — the entry lands once, readable from
                every book, and stays when a book is deleted.
            </p>

            <label className="field kn-request-field">
                <span className="field__label">Kind</span>
                <select
                    className="field__input"
                    data-testid="knowledge-request-kind"
                    value={selected}
                    onChange={(event) => setSelected(event.target.value as WorkspaceKnowledgeCategory)}
                >
                    {STORY_KNOWLEDGE.map((entry) => (
                        <option key={entry.key} value={entry.key}>
                            {entry.title}
                        </option>
                    ))}
                </select>
            </label>

            <label className="field kn-request-field">
                <span className="field__label">Subject</span>
                <input
                    className="field__input"
                    data-testid="knowledge-request-subject"
                    value={subject}
                    placeholder="e.g. the tide bell at the harbour mouth"
                    onChange={(event) => setSubject(event.target.value)}
                />
                <span className="field__hint" data-testid="knowledge-request-subject-note">
                    {subject.trim().length === 0
                        ? 'Name the thing to research — a person, a place, or an object.'
                        : `The Researcher will look for "${subject.trim()}".`}
                </span>
            </label>

            <label className="field kn-request-field">
                <span className="field__label">Brief (optional)</span>
                <textarea
                    className="field__input"
                    data-testid="knowledge-request-brief"
                    value={brief}
                    rows={2}
                    placeholder="what the answer has to be good for"
                    onChange={(event) => setBrief(event.target.value)}
                />
            </label>

            <div className="field__row">
                <button
                    type="submit"
                    className="button button--primary"
                    data-testid="knowledge-request-submit"
                    disabled={!canAsk}
                    title={
                        actions.requestKnowledge
                            ? subject.trim().length === 0
                                ? 'Name the subject first.'
                                : 'Send the request to the Researcher.'
                            : 'The knowledge request route has not landed yet.'
                    }
                >
                    Request knowledge
                </button>
            </div>

            {sent ? (
                <p className="kn-request-sent" data-testid="knowledge-request-sent">
                    {`Asked the Researcher about "${sent.subject}" — ${sent.status}. It shows below until research answers.`}
                </p>
            ) : null}

            {/* One honest line about what a duplicate press would cost. The desk cannot dedupe (the server owns
                `fingerprint`, §3.2's pattern), so it says what it sees rather than blocking the press. */}
            {knowledge &&
            knowledge.requests.some(
                (row) => row.kind === selected && row.subject.trim().toLowerCase() === subject.trim().toLowerCase()
            ) ? (
                <p className="kn-request-duplicate" data-testid="knowledge-request-duplicate">
                    a request for that subject is already on the list.
                </p>
            ) : null}
        </form>
    );
}

/** The state word the list prints — the wire's own (`WorkspaceKnowledgeRequest.status`), never a paraphrase. */
function requestStateLabel(state: WorkspaceKnowledgeRequestState): string {
    return state;
}

/**
 * Every research request and where it stands.
 *
 * WHY EVERY KIND, NOT JUST THIS PANE'S. The list is the record of what the workspace has ASKED, and the
 * form above can request any kind from any pane; filtering it to the pane's kind would hide a request the
 * Author just pressed the moment they switched subdirectories. Each row carries its kind chip instead.
 */
export function KnowledgeRequestList({ requests }: { requests: WorkspaceKnowledgeRequest[] }) {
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
                            {request.entry_id ? (
                                <span className="kn-request-entry" data-testid={`knowledge-request-entry-${request.id}`}>
                                    {`→ ${request.entry_id}`}
                                </span>
                            ) : null}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export interface KnowledgePaneProps {
    /** The subdirectory this pane renders — and the kind the request form opens on. */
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
    /** The rail's selected entry, when the Author clicked one row. */
    selectedRef?: string;
}

/**
 * One knowledge subdirectory: its entries, the Editor directive beside them, and the Researcher request
 * form and requests list under both.
 *
 * THE THREE STATES ARE NOT INTERCHANGEABLE, and this is the pane's only subtle rule:
 *   1. `entries: null` (or no frame at all) — the read has not landed or refused. The pane prints a pending
 *      line, and with an error it prints the SERVER's sentence. It must NOT print the empty state: "no
 *      characters yet" is a claim about the workspace, and an unread desk is not entitled to it.
 *   2. a landed surface with no rows of this kind — the empty state, which is a real product state and
 *      points at the two ways to fill it.
 *   3. a landed surface with rows — the cards, filtered by the rail's ref when one is open (a ref that names
 *      no row is already gone: `story-nav.selectionExists` fell the selection back to the overview).
 */
export function KnowledgePane({ category, knowledge, actions, storyId, selectedRef }: KnowledgePaneProps) {
    const title = knowledgeCategoryTitle(category);
    const copy = KNOWLEDGE_COPY[category];
    const landed = knowledge !== undefined && knowledge.entries !== null && knowledge.entries !== undefined;
    const entries = knowledgeEntries(knowledge, category);
    // A ref the frame cannot name is not a filter: the pane shows the whole subdirectory rather than an
    // empty column, which is the same honest fallback the cast sheet used for a ref it could not resolve.
    const shown = selectedRef ? entries.filter((entry) => entry.id === selectedRef) : entries;
    const canAskEditor = Boolean(actions.sendDirective && storyId);
    // `degraded` is the wire's own word for "the store could not answer part of this read"
    // (`api.ts:WorkspaceKnowledgeSurface`, mirroring the story directory's flag at
    // `api.ts:StoryKnowledgeTree.degraded`). It is NOT the same state as `entries: null`: here the read DID
    // answer and the other kinds may have landed, so the pane keeps painting them. What it must not do under a
    // degraded read is call an empty subdirectory "nothing yet" — that is a claim about the workspace the server
    // never made, and it is the same mistake the pending state exists to avoid.
    const partial = landed && knowledge?.entries?.degraded === true;
    // The empty heading is the only copy that changes: a kind this read failed to fetch says so instead of
    // claiming the workspace has none, and the two ways to fill the sheet stay offered either way.
    const emptyTitle = selectedRef
        ? 'No entry under this selection'
        : partial
          ? `${title} not read this time`
          : `No ${title.toLowerCase()} yet`;

    /** One directive, addressed to the Editor — the only route that can ask the crew to work. */
    const askEditor = (text: string): void => {
        if (!storyId) return;
        void actions.sendDirective?.(storyId, text);
    };

    return (
        <section className={`sv-pane sv-knowledge sv-knowledge--${category}`} aria-label={title}>
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">{title}</h3>
                {/* WHAT THIS BADGE SAID BEFORE THE WORKSPACE UPGRADE (2026-11-29): "shared by every Story and it
                    outlives them". Both halves became false on the day Knowledge became a workspace's own — the
                    rows belong to THIS workspace, the desk reads them with `?story_id=`, and deleting the
                    workspace deletes them (D-9's survival clause is the one the upgrade removed). The clause worth
                    KEEPING is the last one — this is still not a step the Author signs off, and the badge is where
                    the pane says so. */}
                <span className="sv-pane-badge">
                    this workspace&apos;s knowledge · it is read per workspace and goes when the workspace goes ·
                    researched, not a signed phrase
                </span>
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
                            <KnowledgeEntryCard key={entry.id} entry={entry} />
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

            {/* The request affordance is OUTSIDE the three states above on purpose: an Author with entries on
                screen is exactly the Author who notices a gap, and a form that only appears when the category
                is empty would hide the one verb that fills it. */}
            <KnowledgeRequestForm actions={actions} kind={category} knowledge={knowledge} />

            <KnowledgeRequestList requests={knowledge?.requests ?? []} />
        </section>
    );
}

export default KnowledgePane;
