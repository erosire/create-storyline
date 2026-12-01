// §10.2 U-9 / D-19 — the Author's one input, always at the foot of the content column.
//
// ONE INPUT, NOT A CONVERSATION (U-9): the line becomes a `directives` record addressed to the
// Editor. On a Story the Editor reviews it and sets the tasks the loop runs; on the home desk the
// same line opens a Story and sends it to that Story's Editor.
//
// EXCEPT ON A KNOWLEDGE PANE (WORKSPACE REQUEST, 2026-11-30): there the line is the SUBJECT of a
// knowledge request (`POST /knowledge/requests`) filed with the Researcher, and the label names it
// ("Character Request", "Location Request", "Item Request"). The pane used to carry its own "Ask the
// Researcher" form; this bar is that form now, so the Author types a name or description and the
// Researcher resolves the proper name and the research notes.
//
// R3 (2026-12-01) — AND ON THE CROSS-KIND RESEARCH REQUESTS DESTINATION THE SAME BAR ASKS GENERALLY.
// No shelf is open there, so the focus carries `genericKnowledgeRequest` instead of a wire kind: the
// line is a question, the store infers its shelf from the question, and the small selector above the
// well offers "Auto — infer from the question" or an explicit Characters/Locations/Items/Skills
// override. An ambiguous question posts nothing and asks the Author to choose; the bar restores the
// text exactly as it does for a refused directive.
//
// IT SPEAKS FOR THE PANE (U-4 / U-9): on a Story the label and artifact refs follow the rail's
// selection, so "make it colder" while looking at chapter 4 reaches the Editor as a direction
// about chapter 4. On the home desk the label is the action: `Create New Story` on the create tab.
//
// WHERE IT SITS: the bar is the last child of the content region, so it is the bottom of the
// content rather than a window-wide footer, and it exists on every view (including Requests).
//
// THE SHAPE (the composer shape the chat workstation uses, packages/loadscript/chat): a quiet
// metadata line — the label — above a recessed field well, with the send control docked inside
// the well's right edge. Before that, the label floated INSIDE the field's border and the field
// was an `<input>` painted in the region's own `--surface`: the box read as a caption rather than
// as somewhere to type, a one-line field hid a long direction, and nothing said what to write.
// The field is now a one-row `<textarea>` that grows with the draft (see `resizeDirectiveField`),
// so a paragraph-long Seed is readable while it is being written.

import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
// WORKSPACE (2026-11-29) — the unread frame, so the focus view below names the workspace's frame rather than the
// whole `story_id -> frame` record the store keeps.
import { UNREAD_WORKSPACE_KNOWLEDGE } from '../api';
import { useDashboard, useDashboardStore } from '../state';
// R3 (2026-12-01) — the wire's shelf list and the rail's own labels, so the generic composer's selector cannot
// drift from the four shelves the rest of the desk speaks.
import { WORKSPACE_KNOWLEDGE_CATEGORIES, type WorkspaceKnowledgeCategory } from '../../types';
import { DEFAULT_STORY_SELECTION, directiveFocus, knowledgeCategoryTitle } from './story-nav';
import type { DirectiveFocusView, StorySelection } from './story-nav';
import type { HomeTab } from './HomeDesk';

export interface DirectiveBarProps {
    /** The phrase or folder the Author is reading; omitted means the Summary, a Story's opening pane. */
    selection?: StorySelection;
    /** The home desk's tab; only used while no Story is open. */
    homeTab?: HomeTab;
}

// Vertical thickness of the field's frame (1px top + 1px bottom, matching `app.css`). It is a
// CONSTANT, not a computed read, because `scrollHeight` EXCLUDES the frame: without adding it back
// a one-row box comes out 2px short, the line overflows the content area, and `overflow-y: auto`
// delivers a jittery 2px scrollbar.
const FIELD_VERTICAL_BORDER = 2;

// Growth cap in rows. The bar is the foot of the content column, not a writing surface, so the
// draft gets six rows and then the field scrolls internally.
const MAX_ROWS = 6;

// Fallback line box (px) when the environment reports no usable line-height (jsdom's empty
// computed style): 13.5px text at the skin's 1.5 line-height.
const FALLBACK_LINE_HEIGHT = 20.25;

/**
 * Resize the field from its content height: floor at one row, cap at {@link MAX_ROWS}. Heights are
 * OUTER (border-box), which is why the frame is added back to `scrollHeight`. `rows={1}` in the
 * markup is what makes the `height: 'auto'` measurement a genuine one-row box instead of the
 * browser's two-row textarea default.
 */
export const resizeDirectiveField = (element: HTMLTextAreaElement): void => {
    element.style.height = 'auto';
    const computed = window.getComputedStyle(element);
    const lineHeight = Number.parseFloat(computed.lineHeight) || FALLBACK_LINE_HEIGHT;
    const verticalPadding =
        (Number.parseFloat(computed.paddingTop) || 0) + (Number.parseFloat(computed.paddingBottom) || 0);
    const oneRowHeight = lineHeight + verticalPadding + FIELD_VERTICAL_BORDER;
    const maxHeight = lineHeight * MAX_ROWS + verticalPadding + FIELD_VERTICAL_BORDER;
    const contentHeight = Math.max(element.scrollHeight + FIELD_VERTICAL_BORDER, oneRowHeight);
    element.style.height = `${Math.min(contentHeight, maxHeight)}px`;
};

export function DirectiveBar({ selection = DEFAULT_STORY_SELECTION, homeTab = 'requests' }: DirectiveBarProps) {
    const store = useDashboardStore();
    // T4 — `phraseCatalog` rides the focus view so `directiveFocus` can title a CUSTOM phrase's sentence;
    // with the catalog unread the bar prints the key, which is the word the routes address anyway.
    const { activeStoryId, storyViews, phrases, phraseDetails, workspaceKnowledge, phraseCatalog } = useDashboard();
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    // R3 (2026-12-01) — the generic Research Requests composer's explicit shelf. The empty string is the default
    // and means "Auto — infer from the question"; any category is sent verbatim as the wire `kind`, so an Author
    // who picks a shelf is never overruled by the cue table. The control is mounted only on the generic view
    // (below), and a shelf pane keeps routing by selection alone.
    const [requestKind, setRequestKind] = useState<'' | WorkspaceKnowledgeCategory>('');
    const view = activeStoryId ? storyViews[activeStoryId] : undefined;
    // R6: the directive's artifact refs come from the phrase read, because a Summary GROUP is addressed by its
    // uuid — the Story payload alone cannot name one. So the bar reads the phrase the store cached beside the
    // Story, and `directiveFocus` resolves the rail's `summary-group:<uuid>` ref into the group's title, sentence
    // and id. Without the phrase the label still describes the pane; only the group ref is missing.
    const phrase = activeStoryId ? phrases[activeStoryId] : undefined;
    // T-W4 — the same argument, one phrase over: a Phrase ② selection carries a CHAPTER ENTRY uuid, and only the
    // `GET /stories/:id/phrases/plotlines` rows name it. Without this slice a directive written with an entry open
    // addresses "the plotline set" (the classic fallback) and sends refs the plotpoints route cannot follow.
    const phraseDetail = activeStoryId ? phraseDetails[activeStoryId] : undefined;
    // Built field by field (not spread) so the bar depends on the five slices the focus actually reads, and a
    // payload change in any other slice cannot silently change what a directive is addressed to.
    // T2 (2026-11-28) — `cast` is gone from the Story payload with the collection it came from, and the bar takes the
    // WORKSPACE knowledge frame in its place: a directive written with a Characters/Locations/Items entry open names
    // that row, and the row lives in the workspace slot rather than in any one Story's payload.
    const focusView: DirectiveFocusView | undefined = view
        ? {
              story: view.story,
              summary: view.summary,
              plotlines: view.plotlines,
              chapters: view.chapters,
              // T2 (2026-11-28) / WORKSPACE (2026-11-29) — the frame of the workspace this directive is written IN.
              // The slot is a record now, so the bar resolves the one key the region is standing on; an absent key
              // (a read still in flight, or a workspace the store has just dropped) is the unread frame, which the
              // focus rule renders as "no entry named" rather than as an empty surface.
              knowledge: workspaceKnowledge[activeStoryId ?? ''] ?? UNREAD_WORKSPACE_KNOWLEDGE,
              // T4 (AC2b) — the workspace catalog: the only source for a custom phrase's title in the bar's
              // sentence. Built field by field like every other slice here, so the bar depends on exactly the
              // rows the focus rule reads.
              phrases: phraseCatalog,
              ...(phrase === undefined ? {} : { phrase }),
              ...(phraseDetail === undefined ? {} : { phraseDetail }),
              // SEED-ONE-PRESS (2026-11-30 / R4) — the started flags, so the bar can tell an unwritten Seed from a
              // read one. Built field by field like every other slice: the bar depends on this one key only.
              ...(view.phrase_started === undefined ? {} : { phrase_started: view.phrase_started })
          }
        : undefined;
    const focus = focusView ? directiveFocus(focusView, selection) : undefined;
    // SEED-ONE-PRESS (2026-11-30) — R4's composer rule. With a phrase's Seed leaf open and that phrase NOT started,
    // the sentence the Author is here to write is a SEED, and the press that carries it is the Start above. The bar
    // keeps its shape and its label (it is still the same surface) and steps aside: the field is inert, the send is
    // inert, and the line under the field says where the Seed goes. It does NOT pretend to send (R2's no fake state):
    // `send()` refuses on this flag too, so a keyboard Enter cannot reach the loop.
    const seedPending = focus?.seedPending === true;
    /** What the inert field says instead of a prompt — it names the control that IS the Seed input. */
    const seedPlaceholder = 'Write the Seed above and press Start — the Editor starts on it there.';
    // C4 / W-DESK (2026-11-29) — WITH NO WORKSPACE OPEN THE BAR'S VERB IS ALWAYS "CREATE NEW WORKSPACE", whichever
    // home tab the Author is looking at. The label used to follow `homeTab`, so the Requests tab printed
    // "Directive" over a field whose send opens a workspace (`store.createStory`) — a control labelled as a command
    // to the Editor on a screen that has no Editor addressable yet. The tab still decides which PANE sits under the
    // bar; the label states what the SEND does, which is the only action this frame has.
    const label = activeStoryId ? (focus?.label ?? 'Directive') : 'Create New Workspace';
    // What the empty well says. The label above already names what the line is ADDRESSED to; the
    // placeholder says what to put in it, and with no Story open the line opens one (U-12), so the
    // home copy names that verb rather than the Editor.
    const placeholder = activeStoryId
        ? seedPending
            ? seedPlaceholder
            : focus?.knowledge !== undefined || focus?.genericKnowledgeRequest === true
              ? focus.placeholder
              : 'Tell the Editor what to change…'
        : 'Describe the Story you want…';

    const fieldRef = useRef<HTMLTextAreaElement | null>(null);

    // Keeps the box in sync with every write to the draft — a typed line, the optimistic clear on
    // send, and the text restored when a refused directive comes back.
    useEffect(() => {
        const field = fieldRef.current;
        if (field !== null) {
            resizeDirectiveField(field);
        }
    }, [text]);

    const send = async () => {
        const line = text.trim();
        // `seedPending` is checked here as well as on the controls: a form submit and Enter both arrive without a
        // click, and a directive aimed at a phrase that has no Seed yet is a sentence about a row the loop has not
        // created (R4).
        if (!line || busy || seedPending) {
            return;
        }
        // Optimistic clear, but only kept when the write lands: a refused directive keeps its
        // text so the Author does not retype it.
        setBusy(true);
        setText('');

        let landed: boolean;
        if (focus?.knowledge !== undefined || focus?.genericKnowledgeRequest === true) {
            // WORKSPACE REQUEST (2026-11-30) / R3 (2026-12-01) — ON A KNOWLEDGE SURFACE THE LINE IS A SUBJECT,
            // NOT A DIRECTIVE. A shelf focus names its kind ("Character Request"); the cross-kind focus names
            // none and lets the store infer one from the question, unless the Author picked a shelf in the
            // selector above. The store stamps the workspace on screen (`state.ts:requestKnowledge`), and both
            // shapes go through that one verb, so explicit-wins and the ambiguity refusal cannot diverge.
            const kind = focus.knowledge ?? (requestKind === '' ? undefined : requestKind);

            const created = await store
                .requestKnowledge({
                    ...(kind === undefined ? {} : { kind }),
                    subject: line,
                    ...(focus.target_id === undefined ? {} : { target_id: focus.target_id })
                })
                .catch(() => null);

            landed = created !== null;

            // T9 (2026-12-01) — THE MANUAL SHELF IS A DECISION FOR THIS REQUEST, NOT A STICKY MODE. After a
            // successful generic ask the selector returns to Auto, so the NEXT question is classified on its own
            // words instead of silently reusing the previous question's shelf. Only this branch (generic request,
            // not a shelf pane) and only success resets it; a `null`/refused press keeps the chosen shelf beside
            // the restored text for an immediate retry.
            if (landed && focus.genericKnowledgeRequest === true) {
                setRequestKind('');
            }
        } else if (activeStoryId) {
            landed = (await store.sendDirective(activeStoryId, line, focus?.refs ?? [])) !== null;
        } else {
            // The prompt path is the same API the form uses: the Story is opened from the line,
            // then the line goes to its Editor as the first direction.
            const row = await store.createStory({ idea: line });
            landed = row !== null && (await store.sendDirective(row.id, line)) !== null;
        }

        if (!landed) {
            setText(line);
        }
        setBusy(false);
    };

    const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
        setText(event.target.value);
        // Grow on the same keystroke, without waiting for the state round-trip.
        resizeDirectiveField(event.currentTarget);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        // A textarea keeps the newline the old `<input>` could not, so the two verbs split:
        // Enter sends, Shift+Enter writes one. Confirming an IME candidate also fires Enter, so
        // `isComposing` is checked FIRST and half-composed text is never sent.
        if (event.nativeEvent.isComposing || event.key !== 'Enter' || event.shiftKey) {
            return;
        }
        event.preventDefault();
        void send();
    };

    return (
        <form
            className="directive-bar"
            data-testid="directive-bar"
            data-story={activeStoryId ?? ''}
            data-focus={focus?.label ?? ''}
            // C4 — the home tab is carried on the element rather than read by the label: the bar's home ACTION no
            // longer depends on it (both tabs create a workspace), and the attribute is what lets a test pin that.
            data-home-tab={activeStoryId ? '' : homeTab}
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
        >
            <label className="directive-bar__label" htmlFor="directive-input">
                {label}
            </label>
            {/* R3 (2026-12-01) — THE GENERIC COMPOSER'S ONLY EXTRA CONTROL. On the cross-kind Research Requests
                view the question has no shelf, so the store infers one; this selector is the immediate remedy when
                the Author wants a specific shelf (or when inference refuses a genuinely ambiguous question). It is
                mounted ONLY here: a shelf pane already knows its kind, and a second selector there would invite a
                mismatch between the pane and the press. */}
            {focus?.genericKnowledgeRequest === true ? (
                <div className="directive-bar__kind">
                    <label className="directive-bar__kind-label" htmlFor="knowledge-request-kind">
                        Shelf
                    </label>
                    <select
                        id="knowledge-request-kind"
                        className="directive-bar__kind-select"
                        data-testid="directive-knowledge-kind"
                        aria-label="Knowledge shelf"
                        value={requestKind}
                        onChange={(event) =>
                            setRequestKind(event.target.value as '' | WorkspaceKnowledgeCategory)
                        }
                    >
                        <option value="">Auto — infer from the question</option>
                        {WORKSPACE_KNOWLEDGE_CATEGORIES.map((kind) => (
                            <option key={kind} value={kind}>
                                {knowledgeCategoryTitle(kind)}
                            </option>
                        ))}
                    </select>
                </div>
            ) : null}
            <div className="directive-bar__field">
                <textarea
                    ref={fieldRef}
                    id="directive-input"
                    className="directive-bar__input"
                    data-testid="directive-input"
                    name="directive"
                    // one row by default: the browser's two-row default would survive the 'auto'
                    // measurement and lock an empty bar at two rows.
                    rows={1}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={placeholder}
                    value={text}
                    // SEED-ONE-PRESS (R4) — the field is inert while the Seed above is still unwritten, and the
                    // `title` says why in the same words the line below the field uses.
                    disabled={seedPending}
                    title={seedPending ? seedPlaceholder : undefined}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                />
                {/* Docked inside the well's right edge, so the one verb travels with the field
                    instead of standing off to the side of it. It stays put through the whole
                    growth cap (`app.css` centres it in the box, not on the first line), and it is
                    visible but inert while the draft is empty. */}
                <button
                    type="submit"
                    className="directive-bar__send"
                    data-testid="directive-send"
                    aria-label={
                        focus?.knowledge !== undefined || focus?.genericKnowledgeRequest === true
                            ? `Send the ${label} to the Researcher`
                            : 'Send the directive to the Editor'
                    }
                    disabled={busy || seedPending || text.trim().length === 0}
                >
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                        <path
                            d="M6 3.5 10.5 8 6 12.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </button>
            </div>
            {/* R4 — WHERE THE SEED ACTUALLY GOES. The bar's label already reads "<phrase> → Seed → Editor", which is
                exactly why an Author standing on an unstarted Seed row typed their premise down HERE: the field and
                the Start that carries it are above, and this line says so rather than leaving the sentence in the
                wrong box. */}
            {seedPending ? (
                <p className="directive-bar__hint" data-testid="directive-seed-hint">
                    {`This phrase has no Seed yet: the field above its Start is where you write one, and the Editor begins from that press. This line directs a phrase that already exists.`}
                </p>
            ) : null}
        </form>
    );
}

export default DirectiveBar;
