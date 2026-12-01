// U-25 — A PHRASE'S OWN SEED: the text this phrase was started from, shown for THAT phrase.
//
// WHY THIS PANE EXISTS AT ALL. The rail used to offer one `Seed → "The Author's idea"` row above the phrases, and the
// Author's words are the reason it is gone: "The Seed (The Author's Idea) belongs to the Phrase 1 … Phrase 2 have
// different seed (which is really the compiled version of Phrase 1 used as seed, but Author can paste his own seed
// in). Each Phrase are discrete, separate from each other". A phrase's Seed is its own artifact — `phraseSeedOf`
// (`src/server/phrase/catalog.ts:245-251`) hands Phrase ① the Author's `story.idea` and Phrase ② the text its Start
// copied — so opening a phrase's Seed row opens THIS pane, and the one thing it must never do is print `story.idea`
// and let it read as Phrase ②'s Seed. It never reads `story.idea` at all.
//
// WHAT IS ON THE WIRE, AND WHAT IS NOT. `GET /stories/:id/phrases/:key` answers the phrase's copied Seed as
// `seed_head` (a 400-character PREFIX, `projections.ts:SEED_HEAD_CHARS`) plus `seed_chars` (the true length), and
// R3 (W2) added the WHOLE TEXT beside them: `PhraseDetailView.seed`, the bytes `phrase/catalog.ts:phraseSeedOf`
// answers with — the same read the Start verb and the phrase's own gates use, so this is the record rather than a
// rendering of it. The pane renders THAT text, which is what the requirement asked for in the plainest words: the
// Author's complete Premise, Promise, Theme, Tone and Ending on the screen, not the first 400 characters of them.
// Provenance comes from `seed_source` when the row carries one (R12 — `'custom'` is text the Author pressed,
// `'compiled'` is the Overview Phrase ① wrote) and says so when the row predates the field, because an absent
// provenance is UNKNOWN, not `'compiled'` (R6's no-migration rule, the same shape `review.mirror` takes).
//
// R6 (2026-11-27) / R3 (W2) — A PREVIEW HAD TO SAY IT WAS A PREVIEW, AND A WHOLE TEXT DOES NOT HAVE TO. The
// surface used to be a window: `seed_head` with a notice naming the cut, because the full Seed was not on the read
// and the rail only had to show WHICH text got copied. That reading is now the fallback, not the experience — the
// pane prints the preview notice only when the read genuinely carries a prefix and nothing more (an older server),
// and the sentence attributes the cut to the READ (D-76) rather than to the copy (D-72), which is what the Author's
// report needed: "it doesn't copy the complete compile Seed correctly (or maybe it did and the Editor mess it up)".
//
// WHY THE START CHOICE IS HERE. For an unstarted phrase there is no copied text yet, and the honest answer is the
// choice itself — three arms, on every kind: the Seed this Story's own phrase composes, another phrase's text, or the
// Author's paste. This is the SAME verb the Summary's handoff card fires (`api.ts:startPhrase`, `{source:'compiled'}`
// / `{source:'phrase', from_phrase_id}` / `{source:'custom', text}`) and the SAME refusals
// (`story-contract.plotlinesHandoffRefusal`, `story-contract.customSeedRefusal`), restated on the Seed's own pane —
// one rule per rule, no new route and no new control (`PlotlinesHandoff.tsx` stays where it is, on the Summary
// surface, because that is where the text being copied is on screen).
// C5 (2026-11-29) — AND ALL THREE ARMS ARE ON EVERY KIND, WHICH IS WHAT THIS PANE USED TO DENY. Phrase ③ hid the
// picker and the paste arm behind the route's old rule ("the prose phrase composes its Seed and answers
// `source:'custom'` with a 400", T3's pin #5), and the classic lane hid both behind the conclusion that such a book
// has no Narrative start at all. Neither rule stands: `routes.ts` (S3) lets the KIND choose no arms — an explicit
// `custom` text or `phrase` parent is accepted on a `seed_source:'derived'` definition, and only the DEFAULT arm
// consults the definition — so the pane gates the two text arms on the shell's verb and nothing else. What the lane
// and the kind still decide is the FIRST arm: a frame with no composed Seed beneath it (a Summary, or Narrative on
// the classic lane) has no compiled press, and says so instead of offering one.
//
// SEED-ONE-PRESS (2026-11-29 → 2026-11-30) — ONE FIELD, ONE PRESS, ON EVERY KIND. The Author's report named this pane
// as the mess: "The Seed of each section is where I can add what I want and the Editor would start to work. It looks
// like a complicated mess. I should simply able to add in the Seed, and the Editor review it and start processing.
// This is the same for every other phrases, as they follows same logic." What the surface actually did was hide the
// only control that matters behind a preliminary click ("Start from your own brief" → a field → a Start), stack a
// read-only policy card above it, and repeat D-72/P5 prose in five places. R2 (2026-12-02) finished that cleanup: the
// primary path is the pane title, the source select, the textarea and ONE submit — no guide, no chip, no notes, no
// duplicate field label, no origin sheet, and no separate compiled arm. The compiled and picked presses survive only
// on a started receipt, which is not a form (R2.4).
//
// SEED PICKER (2026-12-01) — THE PICKER IS VISIBLE, AND PICKING FILLS THE FIELD. The Author's report: standing on a
// Summary's Seed in the Plotlines rail, the pane offered "Write the Seed for plotlines…" and a hint that read "Other
// ways to seed this Plotlines: copy a Seed that already exists" — with no dropdown anywhere, because the select lived
// inside a `<details>` that opened only after a pick the Author could not make. The requirement that closes it:
// "selecting a phrase should fill the seed field for review (not start immediately)", from a list of ALL started
// phrases in the workspace, status-labelled, a clean/signed-off Summary first.
//
// So the primary path renders `sourceArea` ABOVE the field: an always-visible `<select>` (no disclosure, no visible
// label — its aria-label and placeholder carry the name and state), one option per started phrase in
// `story-contract.allPhraseSeedCandidates` order, printed as `Summary · the salt road — signed off`
// (`phraseSeedCandidateOptionLabel`). Choosing one calls `actions.loadPhraseSeedText` — the server's
// `PhraseDetailView.compiled_text`, which is `compiledPhraseOf`'s answer, the same bytes the start route's
// `source:'phrase'` arm copies — and puts that text in the field. Nothing starts on a pick; the Author reviews the
// text and presses the ONE Start.
//
// PROVENANCE AT THE PRESS: `holdsPickedText` (the field still equals what the read loaded) makes the Start send
// `{source:'phrase', from_phrase_id}` so the server records the lineage; any edit makes the field the Author's own
// text and the Start sends `{source:'custom', text}` — the same one press, two arms, decided by what is IN the field
// rather than by a second button. The old relabelled picked button is gone from this path (it survives only on a
// started Summary's receipt, where there is no field to fill).
//
// THE LIST HAS THREE STATES, AND THE SELECT'S PLACEHOLDER SAYS WHICH (2026-12-01b, R2 2026-12-02).
// `view.phraseInstances` is `null` until the store's instance read lands and `view.phraseInstancesError` carries the
// read's failure sentence, so an empty candidate list is not one fact: "Reading other phrases…" while the read is out,
// the one compact `phrase-seed-source-error` line on a failed read, and "No other started phrases yet" ONLY when the
// read landed with `[]`. Collapsing the first two into the third reproduced the original symptom — the Author told the
// workspace was empty while the list was merely invisible. The select is always on screen when the shell binds the
// read, and disabled when there are no usable candidates; the fill/provenance rule is unchanged.
//
// THE ONE PRESS IS ONE DESK ACTION: `actions.submitPhraseSeed` (`state.ts:submitPhraseSeed`), the same verb on every
// kind. For every case but one it is `startPhrase` and nothing else, so the rail's additional-instance semantics and
// every refusal stay byte-for-byte (R3). The exception is the FIRST Summary Seed of a name-only workspace, where the
// Engine's Summary Phase 1 reads `story.idea` and a Start alone would copy an empty Seed and leave the Editor idle:
// there the desk awaits `PATCH /stories/:id {idea}` and only then the Start. The guard is the contract's
// (`story-contract.isFirstSummarySeedPress`), never a copy here, and the pane just presses.
//
// WHY THE DRAFT SURVIVES A REFUSAL. The old form cleared the text on send, which is right for a press that landed and
// wrong for one that did not — the Author retypes a paragraph the server never read. So the field clears only when
// the verb answers something other than `null` (`state.ts:mutate`'s contract: `null` IS the refusal), and a refusal
// keeps the draft in the box with the shell's own sentence beside it (L-13).
//
// WHY A STARTED PHRASE HAS NO CONTROL. D-72: the copied Seed is what every chapter entry, revision and claim key is
// written against, so this pane is read-only while the Author is standing on the instance that copied it; a new Seed
// means a new instance, which is what the Start arms below make. The pane says so instead of showing a button that
// would re-seed the row under the cursor (U-16).
//
// WHY AN ABSENT READ IS NOT ALWAYS A WAIT. The store asks for the Phrase ② read only while the Story's dial is on
// `groups` (`state.ts:phraseDetailWanted`, state.ts:358-359), so a started Phrase ② on the classic dial has no read
// in the frame and never will: `seed_head`/`seed_chars` are fields of the chapter-entry read, and that read is not
// requested for the §4.3 pipeline. The pane therefore says which of its three states an absent read is — on its way
// (the grouped dial), refused (the server's sentence in `phraseDetailError`), or never requested (this one) — because
// a waiting wording over the last state is a promise the desk cannot keep.
import { useRef, useState, type ChangeEvent } from 'react';
import { PHRASE_NARRATIVE_KEY, PHRASE_PLOTLINES_KEY } from '../api';
import { MarkdownText } from './MarkdownText';
// SEED-ONE-PRESS (2026-11-30) — Phrase ①'s read-only premise pane, mounted by THIS pane now. `StoryView` used to stack
// it above `PhraseSeedPane` whenever the Summary's Seed leaf was open, which is the two-cards-one-Seed mess the report
// named ("It looks like a complicated mess"). It is not deleted: it is the collapsed “the Seed this workspace was
// created from” area under the one live surface, so the premise, the P5 badge, the Editor's accepted brief and the
// chapter-count declaration are all still on the desk and still the same component. The edge is one-way
// (`story-folders` imports the contract and the rail's naming rule, never this pane), so the two cannot cycle.
import { SeedPane } from './story-folders';
import {
    customSeedRefusal,
    // S2 (2026-11-29) - the seed-SOURCE picker.
    //
    // WORKSPACE (2026-11-29) - the picker's rule is "ANY other phrase in this workspace that has text to hand on",
    // with no catalog-order and no compiled-result filter, so the two helpers the lineage rule needed
    // (`phraseInstancesInOrder` for this kind's rung, `isPhraseInstanceSeedable` for the compiled test) are gone from
    // this pane: `allPhraseSeedCandidates` answers both, and a STARTED phrase is a source for every other phrase.
    // `phraseSeedCandidateLabel` is the RECEIPT branch's option text (it still names the copied combination);
    // `phraseSeedCandidateOptionLabel` is the primary picker's (kind · row — state).
    phraseSeedCandidateLabel,
    allPhraseSeedCandidates,
    phraseSeedCandidateOptionLabel,
    phraseSeedCandidateTitle,
    // SEED PICKER (2026-12-01) — IS THE INSTANCE READ IN THE FRAME AT ALL? An absent/`null` row list is "not landed
    // yet" (`state.ts` fills it with the rail's read), and an empty list is a landed answer. Without this distinction
    // the picker cannot tell "reading" from "the book has nothing to copy" and would print the empty sentence over a
    // read still in flight — the same invisible-list symptom the picker exists to retire.
    phraseInstancesRead,
    // SEED-ONE-PRESS (2026-11-30) — the two facts the Summary's own branch reads. `PHRASE_SUMMARY_KEY` is the desk's
    // one spelling of the kind whose Seed is `story.idea`; `summaryStarted` answers, from the projection's flag OR a
    // started rail row, whether this book has a Summary yet — the state that turns the leaf from a form into a
    // receipt. Both are the contract's, so the pane, the store's PATCH guard and the rail cannot disagree about it.
    PHRASE_SUMMARY_KEY,
    summaryStarted,
    // SEED-ONE-PRESS — the row this leaf addresses, for the receipt's provenance clause only. `phraseInstanceStarted`
    // is the same four-proof predicate the rail's state chip and the picker use, so a row cannot read started in one
    // surface and unstarted in another.
    phraseInstanceById,
    phraseInstanceStarted,
    // U6, one phrase down: the three answers about a phrase read are "landed", "on its way", "unread" — and the
    // server's own sentence is the actionable fact in the last case. The rail's lines use the same pair.
    phraseDetailReadError,
    phraseDetailReadLanded,
    // F1 — the dial question the store gates its Phrase ② fetch on (`state.ts:phraseDetailWanted`), read here from
    // the same wire fields so the pane never waits on a read this pipeline does not request.
    isPlotlinesGroups,
    // T6 (2026-11-28) — PHRASE ③'s Seed, read the same way: its Start copies the package its Plotlines sign-off
    // composes (the accepted Summary plus every chapter contract — `server/phrase/narrative.ts:narrativeSeedOf`), the
    // store caches that phrase's read (`state.ts:narrativeDetailWanted`), and the read carries `seed`/`seed_chars`/
    // `seed_source` like Phrase ②'s. Every one of these is the SAME question Phrase ② asks, asked of the other
    // phrase's row, and the pane asks it through the contract module so the rail's ③ mark, the Open card and this
    // pane cannot answer differently.
    narrativeDetailReadError,
    narrativeDetailReadLanded,
    narrativeOpenRefusal,
    narrativeOpenState,
    narrativeOpenStatement,
    narrativeStarted,
    // R6 — "is the Phrase ① read in the frame?" is not the same question as "does this book have a reviewed
    // Summary?", and the pane must not answer the second before the first is settled.
    phraseReadLanded,
    // R7 (AC6) — the two arms' two gates, and the sentence that explains a card whose compiled arm is shut while
    // the arm the Author wants is open. Both are the handoff card's, word for word, so the two surfaces cannot
    // describe one phrase differently.
    plotlinesCustomStartNotice,
    plotlinesCustomStartRefusal,
    plotlinesHandoffRefusal,
    plotlinesStarted,
    // R6 — the two Summary texts: the one the tab prints as this book's Summary, and the live composed
    // Overview the rail prints nothing of (D-67). Both are read here only to say, about a copied Seed,
    // whether it is that text or not.
    phraseOverview,
    reviewedSummaryText,
    // SEED PICKER (2026-12-01) — the pane's action surface is `StoryActions` plus the picker's read verb
    // (`story-contract.StorySeedTextActions`). The intersection lets this pane call `loadPhraseSeedText` while every
    // existing action fixture (typed `Required<StoryActions>`) stays assignable here.
    type StorySeedActions,
    type StoryViewData
} from './story-contract';
// The pane's own heading is the SHARED Seed title: `phraseSeedTitle` is the same call `story-nav.selectionTitle`
// makes for this selection, so the rail's row, the pane's heading and the content area's title are one function
// rather than three compositions of one name. WORKSPACE LABEL (2026-11-30) / T5-C2 — the split authorities are gone:
// `phraseTitle` and `phraseLabel` are ONE rule (the trimmed per-instance label, else the phrase id), so the heading,
// the sentences below, and the rail row the Author clicked cannot say two things about one row. What carries the
// label is the SPEC the pane is handed — `StoryView` resolves it through `story-nav.phraseSurfaceSpec`, so an
// instance the Author named arrives named, and an unnamed row or an unstarted kind arrives as its id.
import { phraseLabel, phraseSeedTitle, phraseTitle } from './story-nav';
import type { StoryPhraseSpec } from './story-nav';

export interface PhraseSeedPaneProps {
    view: StoryViewData;
    /**
     * The pinned action surface; an absent `startPhrase` says so on the control (U-16), and an absent
     * `loadPhraseSeedText` means this shell binds no picker read — the select is then not rendered, because a
     * select whose answer nobody can fetch is a control that lies.
     */
    actions?: StorySeedActions;
    /** The phrase the rail opened, so the heading and the wording name it. */
    phrase: StoryPhraseSpec;
}

export function PhraseSeedPane({ view, actions = {}, phrase }: PhraseSeedPaneProps) {
    // SEED-ONE-PRESS (2026-11-30) — the three pieces of local state a WRITE IN PROGRESS needs, and nothing else. The
    // `armed` flag this pane used to keep is gone: it existed to hide the Seed field behind a preliminary click, and
    // hiding the one control the Author came here for is the defect the request named.
    //   `seed`    — the Author's draft. It is cleared only when a press LANDED; a refusal leaves it in the box,
    //               because clearing on send made the Author retype a paragraph the server never read (R3).
    //   `pending` — one press in flight. This is the double-press guard: the button is inert until the verb answers,
    //               so a second click cannot fire a second Start (or a second premise PATCH).
    //   `refused` — the last press answered `null`. It is a mark to clear on the next keystroke rather than a stored
    //               error: the sentence itself is the shell's line (L-13) and the pane keeps no copy of it.
    const [seed, setSeed] = useState('');
    const [pending, setPending] = useState(false);
    const [refused, setRefused] = useState(false);
    // SEED PICKER (2026-12-01) — THE AUTHOR'S PICK IS A READ, NOT A PRESS. `sourcePick` names the row whose text the
    // Author chose; choosing it FILLS the field (the requirement: "selecting a phrase should fill the seed field for
    // review") instead of starting anything, so the pane needs three facts about that read:
    //   `loadedText`  — the authoritative text the last successful read put in the field. It is the provenance
    //                   witness: the Start sends `source:'phrase'` only while the field still equals it, and any
    //                   edit turns the press into a `source:'custom'` one (the Author is now the author of the text);
    //   `loadingText` — one read in flight. The Start is shut while it is out, because the field does not yet hold
    //                   what the press would claim;
    //   `loadError`   — the read refused or answered nothing. The field is left exactly as it was: a failed read is
    //                   not permission to clear the Author's draft.
    const [sourcePick, setSourcePick] = useState('');
    const [loadedText, setLoadedText] = useState<string | undefined>(undefined);
    const [loadingText, setLoadingText] = useState(false);
    const [loadError, setLoadError] = useState<string | undefined>(undefined);
    // One token per pick, so a slow answer for an EARLIER row can never land in the field the Author has since
    // pointed at another phrase (a select changed twice is two reads, and only the newest may write).
    const readToken = useRef(0);

    // S2 - THE SEED-SOURCE PICKER'S OPTIONS.
    //
    // WORKSPACE (2026-11-29) - EVERY other phrase instance on this workspace that has usable text, whatever its
    // kind. The rule used to be a lineage rule (rows of a kind BELOW this one in the catalog, and only rows with a
    // compiled result), and the upgrade replaced it with one question: "is there a Seed in there?" — "a Phrase can
    // start only after a Seed is provided: the Author's own text, or any OTHER Phrase's, regardless of the kind".
    // The kind's catalog `order` therefore stops mattering here, and a Summary is no longer the kind with "nothing
    // to pick": it can seed itself from a Plotline that already has text, exactly as a Plotline seeds from it.
    //
    // SEED PICKER (2026-12-01) - `allPhraseSeedCandidates` is the pane's list now: all started presets, the row under
    // the cursor excluded, Summary first and signed-off rows first within a kind. The old `phraseSeedCandidates`
    // kept its rail order for the surfaces that pin it; the picker's job is "what should I take a Seed from", and a
    // clean, signed-off Summary is the answer the Author reaches for first.
    const seedCandidates = allPhraseSeedCandidates(view.phraseInstances, phrase.id);
    const pickedSource = seedCandidates.find((row) => row.id === sourcePick);

    // SEED PICKER (2026-12-01) — THE INSTANCE LIST HAS THREE STATES, AND THE PICKER MUST NOT COLLAPSE THEM.
    //
    // `phraseInstances` is `null`/absent until `state.ts:refreshPhraseInstances` answers, so an empty candidate list
    // is TWO different facts: "this book has no other started phrase" (the read landed, `[]`) and "the desk has not
    // heard yet" (no read in the frame). A third state sits on the wire beside them: `phraseInstancesError`, the
    // store's failure sentence. Printing “No other started phrases yet.” over a pending or failed read is the
    // original defect in a new coat — the Author is told the workspace is empty when the truth is "still loading" or
    // "the read broke", and the list they came for is again invisible. The rail keeps the same distinction
    // (`StoryOutline`'s `instancesFailed` + `story-nav.railPhraseTree`), and `phraseInstancesRead` is the contract's
    // one answer to "did the read land".
    //
    // THE FAILURE IS THE STORE'S OWN SENTENCE, SANITISED. `state.ts:failureText` hands this slot an `ApiError`'s
    // message (never an object, a header bag or a token), and the rail already prints the same string; here it is
    // collapsed to one line so a multi-line transport error cannot become a paragraph of internals on the Seed pane.
    const instancesRead = phraseInstancesRead(view);
    const instancesFailure = (view.phraseInstancesError ?? '')
        .replace(/[\u0000-\u001f\u007f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    // THE SEED-LEAF CLEANUP (2026-12-02 / R2) — THREE LIST STATES, TOLD BY THE PLACEHOLDER OPTION.
    //
    // The unstarted Seed leaf is now four things: this pane's title, the source select, the Seed field, and the one
    // Start. The old pending/empty paragraphs and the explanatory note were static prose the Author asked to have
    // removed, so the select's own placeholder carries the state instead:
    //   - "Reading other phrases…"       — the instance read has not landed; the select is disabled because a pick
    //                                      from a placeholder list reads as an empty workspace;
    //   - "No other started phrases yet" — the read LANDED with no rows; the select stays visible (the picker must
    //                                      never vanish) but is disabled;
    //   - "Take the Seed from another phrase…" — there is at least one candidate (or the list failed with stale rows
    //                                      still usable).
    // `sourceListEmpty` remains the landed-empty fact; a failed read is not empty, and a pending read is not either.
    // A FAILED READ IS NOT "READING": the error line below is the state, so the placeholder stays neutral and the
    // select is disabled only because there are no usable rows.
    const sourcePending = !instancesRead && seedCandidates.length === 0 && instancesFailure === '';
    const sourceListEmpty = instancesRead && instancesFailure === '' && seedCandidates.length === 0;
    const showSourceSelect = actions.loadPhraseSeedText !== undefined;
    const sourceDisabled = sourcePending || sourceListEmpty || seedCandidates.length === 0;
    const sourcePlaceholder = sourcePending
        ? 'Reading other phrases…'
        : sourceListEmpty
          ? 'No other started phrases yet'
          : 'Take the Seed from another phrase…';
    // A REAL READ ERROR, AND AT MOST ONE LINE. The selected-text failure is the newer fact, so it wins over the list
    // failure; either way this is a conditional, compact message and never one of the retired static notes.
    const sourceError =
        loadError ?? (instancesFailure !== '' ? `Could not read other phrases: ${instancesFailure}` : undefined);


    // WHICH PHRASES HAVE A COPIED SEED ON THE WIRE. It used to be Phrase ② alone, and the sentence this guard
    // protects said so; T6 adds PHRASE ③, whose Start copies the Summary-plus-contracts package its Plotlines
    // sign-off composes whole (`story-contract.narrativeOpenStatement`), and whose read the store now fetches behind
    // its own gate. The read,
    // the started mark, the failure slot and the refusal are therefore chosen PER PHRASE, in one place — a pane that
    // read Phrase ②'s contracts under a rail row lit on `Narrative` would be the mis-slot the ref prefixes exist to
    // prevent, arrived in copy form.
    const isNarrative = phrase.key === PHRASE_NARRATIVE_KEY;
    // TWO QUESTIONS THE WORKSPACE UPGRADE PULLED APART, and only one of them is still a gate.
    //
    // `copyable` is the READ question: does this phrase have a copied Seed on its OWN phrase read? Plotlines and
    // Narrative only, and that is a wire fact rather than a policy — `seed`/`seed_chars`/`seed_source` are fields of
    // `PhraseDetailView` and `NarrativeDetailView` (`api.ts`), and the Summary's own surface (`view.phrase`) has
    // none. Reading `view.phraseDetail` under a Summary heading would print Phrase ②'s Seed as Summary ①'s, which is
    // the exact defect this pane was built to retire, so the flag still gates the read, the landed marks and the
    // refusal sentences.
    //
    // THE SECOND question is the policy one: may the Author SUPPLY a Seed here at all? That used to be the same flag,
    // and the upgrade answered it for every phrase: "a Phrase starts only after a Seed is provided — the Author's own
    // text, or any other Phrase's, whatever the kind". The arms block below therefore renders for the Summary too,
    // and the only thing `copyable` still withholds from a Summary is the COMPILED arm, whose Seed is a text the
    // Summary does not have yet (its Seed is the premise the Author writes in the pane above).
    const copyable = phrase.key === PHRASE_PLOTLINES_KEY || isNarrative;
    // The phrase's own open state, for the frames where the PHASE's question and the Seed's question come apart
    // (a classic-lane book has no composed Narrative Seed, and a prose phrase's wait is the Plotlines sign-off,
    // never `summary_compiled`). It feeds the header's state word and the COMPILED arm's refusal, and nothing else.
    // C5 / W-DESK (2026-11-29) — THE CLASSIC LANE IS A LANE, NOT A REFUSAL, and this comment is the rule the pane
    // used to get wrong. The lane answers one question only: which surface phase ③ is — the classic chapters
    // pipeline rather than the prose phrase. The consequence for this pane is exactly one thing: that frame has no
    // COMPOSED Seed, so the compiled arm is shut and says so (`narrativeOpenRefusal`'s `'classic'` case, reached
    // through `refusal` below). It used to decide a second thing — whether the Author may start a phrase here AT
    // ALL — and that is where the desk over-reached: it hid the paste arm and the Seed-source picker on the strength
    // of a route rule ("Narrative composes its own Seed and answers `source:'custom'` with a 400", T3's pin #5) that
    // the server no longer has. `routes.ts` (S3, 2026-11-29) lets the KIND choose no arms: an explicit `custom` text
    // or `phrase` parent is accepted on a `seed_source:'derived'` definition exactly as on a supplied one, and only
    // the DEFAULT arm consults the definition. So the two arms whose Seed is TEXT render on that frame too, gated on
    // the shell's verb alone, and the lane survives only in the state badge and the compiled arm's sentence. A pane
    // that forgot the lane would offer "copy the composed Seed" — the one press that book has no text for — and the
    // badge would promise a prose phrase to a book whose phase ③ is the §4.6 records.
    const narrativeState = isNarrative ? narrativeOpenState(view) : undefined;
    const started = copyable && (isNarrative ? narrativeStarted(view) : plotlinesStarted(view));

    // SEED-ONE-PRESS (2026-11-30) — IS THIS THE SUMMARY, AND HAS IT ALREADY STARTED? The two questions the pane used
    // to collapse into `copyable`, and the reason the Summary needs its own pair. `copyable` is about a phrase READ
    // this kind does not have (a Summary's Seed is not on a phrase read, it is the premise the Author writes), and the
    // old pane concluded from that absence that a Summary had nothing to say — so the leaf above a started book kept
    // printing the same “write a Seed and press Start” control it printed above an empty one, and the Author could not
    // tell the two books apart. This is the flag that separates them: a receipt on one side, the live field on the
    // other, and the same one press between them.
    //
    // WHY THE ROW COMES FIRST when the leaf addresses one. The rail opens the Seed of an INSTANCE (`Summary 2`, or a
    // row the Author named), and an instance's started state belongs to its row — `phraseInstanceStarted` is the same
    // four-proof predicate the rail's chip and the picker read, so one surface cannot call a row started while another
    // calls it unstarted. With the instance read not landed the spec's own `started` mark is the only witness left.
    const isSummary = phrase.key === PHRASE_SUMMARY_KEY;
    const seedRow = phraseInstanceById(view.phraseInstances, phrase.id);
    const summaryDone =
        isSummary &&
        (seedRow !== undefined
            ? phraseInstanceStarted(seedRow)
            : summaryStarted(view) || phrase.started === true);
    // THE VERB THE PANE PRESSES. `submitPhraseSeed` is the desk action (SEED-ONE-PRESS): the one press that may write
    // the workspace's premise before it starts the phrase. `startPhrase` is what every host has always bound, so a
    // shell that wires no composed verb keeps a LIVE submit rather than a button that sends nothing (U-16) — the
    // fallback is the same Start body the old paste arm sent, and it costs a fresh book only the Engine's premise
    // write, which is the state that desk is already in.
    const submitVerb = actions.submitPhraseSeed ?? actions.startPhrase;

    // The phrase's OWN read — `phraseDetail` for Phrase ②, `narrativeDetail` for Phrase ③, never `view.phrase`,
    // which is Phrase ①'s surface.
    const detail = copyable ? ((isNarrative ? view.narrativeDetail : view.phraseDetail) ?? undefined) : undefined;
    const landed = copyable && (isNarrative ? narrativeDetailReadLanded(view) : phraseDetailReadLanded(view));
    const readError = copyable
        ? isNarrative
            ? narrativeDetailReadError(view)
            : phraseDetailReadError(view)
        : undefined;
    // IS A PHRASE READ EVEN COMING FOR THIS BOOK? An absent `phraseDetail` is THREE different states, and only one
    // of them is a wait: the read failed (`readError`, printed below from the server's own sentence), the read is in
    // flight, or the desk will NEVER ask for it. `state.ts:phraseDetailWanted` (state.ts:358-359) requests Phrase ②'s
    // read only while `storyViews[story].plotlines_mode === 'groups'` or the read is already cached, so a started
    // Phrase ② on the classic dial has no read to wait for and must not print a waiting wording. The two wire fields
    // the store's gate is computed from are checked here in the same order the projection sends them — the payload's
    // echoed `plotlines_mode` (the field `state.ts` reads) and `isPlotlinesGroups`, which also answers from the read's
    // own `mode` once it has landed — so the pane and the store cannot disagree about whether text is on its way.
    //
    // T6 — PHRASE ③'s gate is the phrase ROW (`state.ts:narrativeDetailWanted`: the row flag, or an already-cached
    // read), and a book that was never handed over to the phrase has no Seed to wait for either — its Start has not
    // copied anything yet.
    const readWanted = copyable
        ? isNarrative
            ? narrativeStarted(view) || detail !== undefined
            : view.plotlines_mode === 'groups' || isPlotlinesGroups(view)
        : false;

    // THE ONE SEED TITLE (U-25): `story-nav.phraseSeedTitle` is what `selectionTitle` composes for this same
    // selection and what `SeedPane` prints for Phrase ①, so the rail row, this heading and the title bar are one call
    // rather than three hand-built strings that can drift (T5-C2).
    const title = phraseSeedTitle(phrase);
    // THE COMPILED/PICKED PRESS'S OWN VERB. Note which verb these gates read: `actions.startPhrase`, never the composed
    // `submitPhraseSeed`. The press whose Seed is text that already EXISTS mints an instance and writes no premise,
    // and R3's no-implicit-PATCH rule is exactly about that press — the start form's phrase arm and this button are
    // the same act, and neither may acquire a Story write as a side effect.
    const refusal = copyable
        ? isNarrative
            ? narrativeOpenRefusal(view, actions.startPhrase !== undefined)
            : plotlinesHandoffRefusal(view, actions.startPhrase !== undefined)
        : '';
    const canStart = refusal === '';
    // S2 (2026-11-29) - THE PICKED-SEED ARM'S OWN GATE. The compiled refusals ask "does this Story have a compiled
    // Overview to copy?" - the question of the arm whose Seed IS that Overview. A press that names `from_phrase_id`
    // answers a different question, and the candidate list IS its gate — and the list is not an ordering rule:
    // `story-contract.allPhraseSeedCandidates` takes ANY started phrase's row that has TEXT to hand on, whatever its
    // kind and wherever it sits in the family tree (a sibling Plotlines instance and a Summary 2 are both legal
    // sources), which is the workspace requirement that a Phrase may start from ANY other Phrase. What the
    // predicate still requires is `story-contract.phraseInstanceStarted` — a row nobody started has no compiled
    // result to copy. The one condition every arm shares is the verb itself: a host that wires no
    // `startPhrase` renders no live start, whatever the Seed is (U-16).
    const startRefusal =
        pickedSource === undefined
            ? refusal
            : actions.startPhrase === undefined
              ? 'This desk wires no start verb, so no Seed can be copied from here.'
              : '';
    const canStartFromSource = startRefusal === '';
    // WHICH OF THE THREE BRANCHES THIS FRAME IS. The pane's body below has one shape per book state: a STARTED phrase
    // is a read-only receipt of its copied Seed, a started Summary is the receipt with the copy presses under it, and
    // everything else is the PRIMARY path — one field, one Start, and (SEED PICKER) the always-visible source select.
    // The two flags exist so the compiled arm and the picker can be placed per branch instead of being guessed at
    // twice: the picked press belongs to the receipt branch (there is no field to fill there), and the VISIBLE picker
    // belongs to the primary path (the requirement: selecting fills the field for review).
    const readOnly = copyable && started;
    const primaryPath = !readOnly && !summaryDone;
    // THE RECEIPT'S COMPILED ARM VISIBILITY. The press means "copy what this Story's own phrase already compiles",
    // and a Summary has nothing compiled beneath it to copy; the Summary's receipt gets the picked press once the
    // Author names another phrase. The unstarted leaf no longer renders this arm at all (R2.2 — the source select
    // replaced it), so the flag is only consulted by `altArea`.
    const showCompiledArm = copyable || pickedSource !== undefined;
    // THE RECEIPT'S COLLAPSED AREA, unchanged in shape: a started phrase has no field to fill, so the two copy-a-Seed
    // presses stay behind one disclosure there. The PRIMARY path no longer uses this area at all — its picker is the
    // visible section rendered by `sourceArea` above the field (SEED PICKER, 2026-12-01 / R2, 2026-12-02).
    // THE AREA IS NOT GATED ON THE VERB, the picker is: a host that binds no start verb still sees the compiled
    // press, SHUT and saying why (the pin at `PhraseSeedPane.test.tsx:694`), while a select whose press no host can
    // answer is a control that lies (U-16), so the picker keeps its own verb gate.
    const showPicker = actions.startPhrase !== undefined && seedCandidates.length > 0;
    const showAlternatives = !primaryPath && (showCompiledArm || showPicker);
    // It opens on its own once a Seed source is picked (`pickedSource`): hiding the press the Author just chose
    // behind a summary line would be a worse desk than the one that offered it flat.
    const alternativesOpen = pickedSource !== undefined;
    const altLabel = summaryDone
        ? `Start another ${phrase.title} instance from a Seed that already exists`
        : `Other ways to seed this ${phrase.title}: copy a Seed that already exists`;
    // THE PICKER'S FIRST OPTION, named by what that option COPIES. A copyable kind has a composed result to copy
    // ('this Story's own compiled result'); a kind with none — the Summary, whose Seed is the premise the Author
    // writes, or the chapters row — and the classic lane's Narrative, whose composed Seed this book never composes
    // (L-25a), offer the only thing they can: the text in the field above. RECEIPT BRANCH ONLY: the unstarted form's
    // select lists phrases only (its first option is the source placeholder, not this copy-source choice).
    const defaultOptionLabel =
        !copyable || narrativeState === 'classic' ? 'a Seed you write yourself' : "this Story's own compiled result";
    // THE RECEIPT'S COMPILED/PICKED PRESS LABEL AND TITLE — the two strings every receipt pin is written against. The
    // picked wording names the row; with no row picked the compiled arm's own words are used.
    const compiledLabel =
        pickedSource !== undefined
            ? `Start ${phrase.title} from ${phraseSeedCandidateLabel(pickedSource)}`
            : // THE VERB IS THE KIND'S. Phrase ③'s press signs the handoff off and opens the prose phrase — the Open
              // card's own button words (`NarrativePhrasePane.tsx:138`), because two panes printing two verbs for one
              // press is the mis-slot class this desk keeps being told about.
              isNarrative
                ? 'Open Narrative from the Summary and contracts'
                : `Start ${phrase.title} from the compiled Summary`;
    const compiledTitle =
        startRefusal !== ''
            ? startRefusal
            : pickedSource === undefined
              ? `Start this phrase from the compiled Summary — the Overview is copied into the phrase as its Seed (R5).`
              : isNarrative
                ? `Open this phrase on its composed Seed — the accepted Summary and every chapter contract are copied into it as its own Seed (L-25a, D-72).`
                : `Start this phrase on the Seed that instance already carries — copied whole into the new phrase as its own Seed (D-72).`;
    // THE SENTENCE ABOUT COPYING, for the kinds whose Start copies a text that already exists. The unstarted form no
    // longer prints it (R2's cleanup); a started receipt keeps it inside the collapsed alternatives area. R4 fixed
    // the closing clause: "the start is not repeatable" is true of an INSTANCE and false of the kind, and the rail
    // offers the second instance on the very row this pane describes.
    const statementNote = isNarrative
        ? narrativeOpenStatement(view)
        : `${phraseLabel(phrase)} has no Seed yet. Starting it copies a Seed into the phrase as that phrase’s own Seed — by default the compiled Summary Overview, and by your choice the text of ANY other phrase in this workspace, or one you write below. The text the Editor structures into chapters, and the one text every chapter entry, revision and claim key is written against from here on. Each instance starts once (D-72) — the + in the Phrases heading starts another.`;
    // THE RECEIPT'S ONE REFUSAL LINE (U-16): the picked arm's reason when a row is picked, the compiled arm's
    // otherwise. Two elements with this testid would be two answers for one gate, so the pane picks the one that
    // owns the press.
    const altRefusal = pickedSource === undefined ? refusal : startRefusal;
    // THE RECEIPT PICKER'S SENTENCE. The unstarted form's picker no longer prints this note (R2's four-element
    // rule): the select's aria-label and placeholder are the only copy there, and the fill itself is the feedback.
    const pickNote = `Picking one fills this field with that phrase’s compiled text so you can review it. Edit it and the Start is your own Seed; leave it and the Start copies that phrase’s text whole. Nothing is copied until you press Start, and the instance you picked stays exactly where it stands (D-72 — a copied Seed is never re-seeded).`;
    // R7 (AC6) — THE FIELD'S OWN GATE, and not the compiled arm's. `plotlinesHandoffRefusal` answers for the
    // button whose Seed is text this Story does not have yet; the text the Author writes is the paragraph in their
    // hand, and the Start verb says so — it checks a `custom` body with no text (400) BEFORE it asks whether anything
    // is compiled (the 409), so a non-empty Seed starts the phrase on a book whose Summary was never written.
    // Pinning this press to `canStart` was the desk blocking a move the server allows: the Author with a brief ready
    // of their own had to run Phrase ① to write it down.
    // C5 (2026-11-29) — AND THE ARM IS NO LONGER PHRASE ②'S ALONE. It used to be withheld on Narrative because the
    // route "has the compiled arm only" (T3's pin #5); that rule is gone (S3 above), so the only fact left gating
    // this press is the one `plotlinesCustomStartRefusal` still answers — whether this desk wires a start verb at
    // all. No lane, kind or dial is consulted, because none of them changes what the route accepts.
    // SEED-ONE-PRESS (2026-11-30) — and the verb counted here is `submitVerb`, so a host that binds only the composed
    // desk action still gets a live field rather than a disabled one.
    const customArmRefusal = plotlinesCustomStartRefusal(view, submitVerb !== undefined);
    const canWriteSeed = customArmRefusal === '';
    // The other half of a partly-shut card: the compiled arm's refusal above stays true, and this sentence says
    // the pane is NOT blocked — only that one arm is — and where the crew goes after this start (L-33).
    //
    // WORKSPACE (2026-11-29) — the ARM is universal now, this EXPLANATION is not. The sentence is R7/AC6's answer to
    // one specific frame: Plotlines with the compiled arm shut and the text arm open. A Summary has no compiled arm
    // to be shut (nothing is partly-shut to explain), and the Narrative version of that sentence would credit Phrase
    // ②'s crew with the prose's sign-off, so the notice keeps the gate it had while the arm beside it widened.
    const armNotice =
        copyable && !isNarrative ? plotlinesCustomStartNotice(view, actions.startPhrase !== undefined) : '';
    // THE FIELD'S READINESS: the verb, a non-blank Seed (`story-contract.customSeedRefusal` is the route's 400
    // stated before the request, D-61), nothing in flight, and no pick-read on its way. `pending` is the
    // double-press guard the request asked for: one press, awaited, and the button is inert while it is out.
    // SEED PICKER — `loadingText` joins it because the field is about to be REPLACED: a press between the select and
    // the answer would start on a draft the Author did not mean.
    const seedRefusal = customSeedRefusal(seed);
    const canStartCustom = submitVerb !== undefined && seedRefusal === '' && !pending && !loadingText;
    /** Why the submit is shut, in the one sentence that fits the state — the refusal, the read, or the flight. */
    const submitRefusal = canStartCustom
        ? ''
        : loadingText
          ? 'Reading that phrase’s text — the press is shut until the field holds it.'
          : submitVerb === undefined || seedRefusal !== ''
            ? submitVerb === undefined
                ? customArmRefusal
                : seedRefusal
            : 'That press is still in flight — the Editor is being armed.';
    /** The field's own hint: a Summary is seeded with a Story, the two chapter phrases with a chapter plan. */
    const seedPlaceholder = isSummary
        ? 'the Story you want — e.g. a smuggler paid to cross a salt road, and the road collects its own toll'
        : 'the chapter plan you want this phrase built from — e.g. six chapters, alternating timeline, no frame story';
    // SEED PICKER (2026-12-01) — DOES THE FIELD STILL HOLD THE TEXT THE PICK LOADED? This is the whole provenance
    // rule of the requirement: an UNCHANGED field is that phrase's text, so the Start may name `from_phrase_id` and
    // the server records the lineage; a single edit makes the field the Author's own words, and the Start must go
    // out as `source:'custom'` (no lineage, the Author's text copied). The comparison trims both sides because the
    // custom arm trims (`state.ts:submitPhraseSeed` → route), and padding is not an edit. `actions.startPhrase`
    // must exist for the phrase arm: without it the field still starts (as custom) through the composed verb.
    const holdsPickedText =
        pickedSource !== undefined &&
        loadedText !== undefined &&
        actions.startPhrase !== undefined &&
        seed.trim() === loadedText.trim();
    /** The submit's `title` — the press's promise when it is live, and the reason it is not when it is shut. */
    const submitTitle =
        submitRefusal !== ''
            ? submitRefusal
            : holdsPickedText
              ? `Start this phrase on the Seed ${phraseSeedCandidateTitle(pickedSource!)} already carries — copied whole into the new phrase as its own Seed (D-72).`
              : `Start ${phrase.title} on the text in this field. The Editor reviews it and starts working — no second press, and no other pane first.`;
    /** The submit's words: a field that still holds the loaded text NAMES that phrase; an edited one names itself. */
    const submitLabel = holdsPickedText
        ? `Start ${phrase.title} from ${phraseSeedCandidateTitle(pickedSource!)}`
        : `Start ${phrase.title} from this Seed`;

    // THE SUMMARY'S PREMISE, read once from the wire field that decides the press (`story.idea`) and used by the
    // STARTED receipt's provenance clause below. The unstarted form no longer explains the premise (R2 removed that
    // static note); the store still owns the PATCH-then-Start order.
    //
    // WHY THIS PANE READS `story.idea` AT ALL, when its whole reason for existing (U-25) is that it must NOT. The
    // defect that built this file was a Phrase ② Seed row printing the Author's idea as if it were Phrase ②'s own
    // copy. That reading is impossible here: the values below are used ONLY by the receipt arm, and the receipt is
    // printed only for `PHRASE_SUMMARY_KEY` (or a Summary row), the one kind whose Seed genuinely is `story.idea`
    // (`server/phrase/catalog.ts:phraseSeedOf` hands Phrase ① that text). Every other kind keeps its silence about
    // the premise, and its copied Seed still comes from its own phrase read.
    const premise = view.story.idea ?? '';
    const premiseChars = premise.trim().length;

    // THE RECEIPT — what the pane prints once this phrase is standing on a copied Seed, so the Author can tell a
    // started book from an empty one without pressing anything. The provenance clause is the row's own field where
    // the row carries one (R12: a guessed origin is the defect class this desk keeps being asked about), and the two
    // sentences R4 called false are gone: Start mints an INSTANCE, and it is an instance's Seed that is copied once.
    const receiptOrigin =
        seedRow?.seed_source === 'compiled'
            ? 'the Seed the phrase above it handed over at Start'
            : phrase.id === undefined && premiseChars > 0
              ? `the premise you wrote — its ${premiseChars} characters, printed below`
              : 'the Seed you supplied';
    const receipt = `${phraseLabel(phrase)} has started on ${receiptOrigin}, and the Editor works from that text now. A Seed is copied ONCE, and every group, chapter entry, revision and claim key of this instance is written against it (D-72).`;

    // R6 / AC4 + R3 (W2) — HOW MUCH OF THE COPIED SEED THIS READ ACTUALLY CARRIES.
    //
    // R3 put the WHOLE TEXT on the read (`PhraseDetailView.seed`), so the pane's primary experience is the complete
    // Seed — every section the Author's brief or the compiled Overview holds, not a window into it. `seed_head` and
    // `seed_chars` stay on the wire (the rail, the handoff receipt and every existing consumer read them) and the
    // pane falls back to the head ONLY for a build that answers without the new key, in which case the preview
    // notice says which of the two states the Author is looking at, in the read's own terms.
    const seedFull = detail?.seed;
    const seedWhole = seedFull !== undefined;
    const seedText = seedFull ?? detail?.seed_head ?? '';
    const seedShownChars = seedWhole ? seedFull.length : detail === undefined ? 0 : detail.seed_head.length;
    const seedTruncated = !seedWhole && detail !== undefined && seedShownChars < detail.seed_chars;

    // R6 — THE TEXT THE AUTHOR ACCEPTED, read through the ONE function that decides which text the Summary
    // tab prints (`story-contract.ts:reviewedSummaryText`: `chosen.overview` in `chosen`, `reviewed.overview`
    // in `ready`, `''` in `pending`). `projections.ts:compiledSummaryOf` answers the same three arms in the
    // same order server-side, so `summaryText` below is the Author's own Overview and `''` is the one state
    // where the rail shows no Summary at all and the copy takes the composed Overview instead.
    //
    // An absent Phrase ① read is NOT the `pending` state: it is a read that has not landed (`R-T2/F1`'s
    // distinction, the same one the rail's loading line draws), and a "there is no reviewed Summary here"
    // sentence over it would be a claim this frame cannot support. So the comparison prints only once the
    // Summary's own read is in the frame.
    const summaryReadLanded = phraseReadLanded(view);
    const acceptedSummary = reviewedSummaryText(view);
    const pendingNoSummary = acceptedSummary === '';
    const summaryText = pendingNoSummary ? phraseOverview(view) : acceptedSummary;
    // Byte-equality the desk can actually prove from the wire: the copy's length, and the window the read
    // carries matching the accepted Summary character for character.
    const seedMatchesSummary =
        detail !== undefined && detail.seed_chars === summaryText.length && summaryText.startsWith(detail.seed_head);

    /** The compiled arm: the route copies this Story's own compiled Summary (`{source:'compiled'}`). */
    const startCompiled = () => {
        if (!canStart || actions.startPhrase === undefined) return;

        // SEED-ONE-PRESS — no `armed` reset any more (the flag is gone), and the field keeps the Author's draft:
        // this press copies text that already exists, so the words in the box are still the Author's next press.
        void actions.startPhrase(view.story.id, phrase.key, { source: 'compiled' });
    };

    /**
     * THE RECEIPT BRANCH'S PICKED PRESS — the one start a started Summary can offer: copy ANOTHER phrase's text.
     * It exists only there (a receipt has no field to fill), and its gate is the candidate list plus the verb.
     */
    const startPicked = () => {
        if (!canStartFromSource || actions.startPhrase === undefined || pickedSource === undefined) return;

        void actions.startPhrase(view.story.id, phrase.key, { source: 'phrase', from_phrase_id: pickedSource.id });
    };

    /**
     * THE PRIMARY PATH'S PICK — READ, DO NOT START (SEED PICKER, 2026-12-01).
     *
     * The requirement in one sentence: "selecting a phrase should fill the seed field for review (not start
     * immediately)". So this handler only reads: it asks the shell for that row's authoritative text
     * (`actions.loadPhraseSeedText` → `GET …/phrases/:key?phrase=`, field `compiled_text`, the same bytes the
     * start route's `source:'phrase'` arm copies), remembers it as `loadedText` (the provenance witness the
     * submit compares against), and puts it in the field.
     *
     * THE THREE FAILURE ANSWERS EACH LEAVE THE FIELD ALONE: a rejection prints the server's own sentence, an empty
     * answer says the phrase has no text to hand on, and a pick that names no row (the placeholder option) simply
     * clears the pick. A read that failed is never permission to erase the Author's draft.
     *
     * THE TOKEN IS THE STALE-ANSWER GUARD. Two picks back to back are two reads, and the first may answer last;
     * only the newest token may write, so the field can never hold one row's text under another row's selection.
     */
    const readSource = (event: ChangeEvent<HTMLSelectElement>) => {
        const id = event.target.value;

        setSourcePick(id);
        setLoadError(undefined);
        setLoadedText(undefined);
        setRefused(false);
        // A new pick supersedes any read in flight, and the placeholder pick starts none.
        readToken.current += 1;

        const row = seedCandidates.find((candidate) => candidate.id === id);

        if (row === undefined || actions.loadPhraseSeedText === undefined) {
            setLoadingText(false);

            return;
        }

        const token = readToken.current;
        /** Anything a rejected read can be, as the one sentence the quiet line prints. */
        const reasonOf = (error: unknown): string =>
            error instanceof Error && error.message.trim() !== '' ? error.message : 'the desk could not read it.';

        setLoadingText(true);

        void Promise.resolve(actions.loadPhraseSeedText(view.story.id, row.key, row.id)).then(
            (text) => {
                // A later pick owns the field now — this answer is stale and may not write.
                if (readToken.current !== token) return;

                setLoadingText(false);

                const whole = (text ?? '').trim();

                if (whole === '') {
                    setLoadError(
                        `${phraseSeedCandidateTitle(row)} has no text to hand on yet — nothing was loaded, and this field is unchanged.`
                    );

                    return;
                }

                setLoadedText(whole);
                // The read's own bytes go in the field (not the trimmed copy above): the Author reviews what the
                // copy would take, and the submit's trim comparison treats surrounding padding as unchanged.
                setSeed(text ?? '');
            },
            (error: unknown) => {
                if (readToken.current !== token) return;

                setLoadingText(false);
                setLoadError(`Could not read ${phraseSeedCandidateTitle(row)}: ${reasonOf(error)}`);
            }
        );
    };

    /**
     * THE ONE SUBMIT — the press the whole pane is arranged around (SEED-ONE-PRESS, R2), now with the picker's
     * provenance rule on top (SEED PICKER, 2026-12-01).
     *
     * TWO BODIES, ONE PRESS:
     *   - the field still holds the text a pick loaded (`holdsPickedText`) — send `{source:'phrase', from_phrase_id}`,
     *     the route's phrase arm, which copies that instance's compiled result AND records the lineage. This is the
     *     press the old relabelled compiled button sent; it is the same control as "Start" because the Author
     *     already reviewed the text in this very field;
     *   - anything else — an edited field, no pick, or a shell with no `startPhrase` — sends `{source:'custom', text}`
     *     through the kind-generic desk action. Whether the premise has to be written first is the store's decision
     *     (`state.ts:submitPhraseSeed` + `story-contract.isFirstSummarySeedPress`), so the pane cannot form an opinion
     *     about ordering to get wrong.
     *
     * THE DRAFT'S FATE FOLLOWS THE PRESS. `state.ts:mutate` answers `null` for every refusal, so `null` is the one
     * answer that means "leave the text where it is" — the Author retries the paragraph the server never read, and a
     * retry cannot PATCH twice because a landing wrote the premise. Anything else is a write whose rows arrive with
     * the refresh, so the draft (and the pick that filled it) is dropped and the next frame is the server's answer
     * (P1). The verb's contract allows a non-promise (`StoryActions` is host-tolerant), hence `Promise.resolve`.
     */
    const startCustom = () => {
        if (!canStartCustom || submitVerb === undefined) return;

        const phrasePress = actions.startPhrase;
        const press =
            holdsPickedText && pickedSource !== undefined && phrasePress !== undefined
                ? phrasePress(view.story.id, phrase.key, { source: 'phrase', from_phrase_id: pickedSource.id })
                : submitVerb(view.story.id, phrase.key, { source: 'custom', text: seed.trim() });

        setPending(true);
        setRefused(false);

        void Promise.resolve(press).then(
            (result) => {
                if (result === null) {
                    // THE REFUSAL: the sentence is the shell's line (L-13), the draft is the Author's, and the button
                    // is live again. Nothing here invents an outcome the store did not report.
                    setRefused(true);
                    setPending(false);

                    return;
                }

                setSeed('');
                // The pick travelled with the text it loaded: a landed Start means the next frame is a new
                // instance's surface, so neither the loaded witness nor the selection may outlive it.
                setLoadedText(undefined);
                setSourcePick('');
                setLoadError(undefined);
                setPending(false);
            },
            // A verb that REJECTED rather than answering `null` is a host outside this desk's contract, but the
            // Author still has to be able to press again — so the press is released and the draft stays.
            () => {
                setRefused(true);
                setPending(false);
            }
        );
    };

    /** A keystroke ends the refusal mark: the sentence beside the button describes the LAST press, not this draft. */
    const writeSeed = (event: ChangeEvent<HTMLTextAreaElement>) => {
        setSeed(event.target.value);
        setRefused(false);
    };

    /**
     * THE RECEIPT'S PICK — no read, because there is no field to fill there. A started phrase has no Seed to review;
     * the picked press it offers is "start ANOTHER instance from that row", so the selection only chooses which row
     * the button names (`compiledLabel` / `startRefused`). The primary path's `readSource` is the one that reads.
     */
    const pickReceiptSource = (event: ChangeEvent<HTMLSelectElement>) => {
        setSourcePick(event.target.value);
        setLoadError(undefined);
        setLoadedText(undefined);
        setRefused(false);
    };

    // SEED PICKER (2026-12-01) + SEED-LEAF CLEANUP (2026-12-02 / R2) — THE PRIMARY PATH'S ONE SOURCE CONTROL.
    //
    // The unstarted Seed leaf is now only: this pane's title, this select, the textarea below it, and the one Start.
    // The picker is ALWAYS on screen when the shell binds a read (no disclosure click, no visible label, no note);
    // its aria-label names it for assistive tech, and its placeholder option carries the list state. Choosing a
    // phrase still calls `readSource`, which FILLS the field for review and never starts anything.
    //
    // THE THREE LIST STATES ARE THE PLACEHOLDER, NOT PARAGRAPHS (see `sourcePlaceholder` / `sourceDisabled` above).
    // A real read failure is the one conditional line left here, and it is compact: the selected-text failure when
    // there is one, otherwise the instance-list failure. Neither is a static guide.
    const sourceArea = !primaryPath || !showSourceSelect ? null : (
        <div className="sv-field-row" data-testid="phrase-seed-source-row">
            <select
                id={`${phrase.id}-seed-source`}
                className="sv-summary-field"
                data-testid="phrase-seed-source"
                aria-label="Take the Seed from another phrase"
                value={sourcePick}
                onChange={readSource}
                disabled={sourceDisabled}
            >
                <option value="">{sourcePlaceholder}</option>
                {seedCandidates.map((row) => (
                    <option key={row.id} value={row.id}>
                        {phraseSeedCandidateOptionLabel(row)}
                    </option>
                ))}
            </select>
            {sourceError === undefined ? null : (
                <p className="sv-seed-clean-error" data-testid="phrase-seed-source-error" title={sourceError}>
                    {sourceError}
                </p>
            )}
        </div>
    );

    // THE ALTERNATIVES, collapsed (SEED-ONE-PRESS, R1), on a STARTED receipt only. The two copy-a-Seed presses and
    // the Seed-source picker keep their bodies, their refusals and their picker state; only their POSITION changes.
    // The area opens by itself once a Seed source is picked, because that pick is already the Author's choice.
    const altArea = !showAlternatives ? null : (
        <details
            className="sv-phrase-seed-alt"
            data-testid="phrase-seed-alternatives"
            data-open={alternativesOpen ? 'true' : 'false'}
            open={alternativesOpen}
        >
            <summary data-testid="phrase-seed-alternatives-toggle">{altLabel}</summary>
            {/* THE COPY, explained where the copy press lives. */}
            {copyable ? (
                <p className="sv-group-notice" data-testid="phrase-seed-note">
                    {statementNote}
                </p>
            ) : null}
            {/* THE SEED-SOURCE PICKER, moved with the press it feeds. The Author's own pick is the whole state
                (`sourcePick`), including the pick of the first option. */}
            {showPicker ? (
                <div className="sv-field-row" data-testid="phrase-seed-source-row">
                    <label className="sv-field-label" htmlFor={`${phrase.id}-seed-source`}>
                        Seed from
                    </label>
                    <select
                        id={`${phrase.id}-seed-source`}
                        className="sv-summary-field"
                        data-testid="phrase-seed-source"
                        value={sourcePick}
                        onChange={pickReceiptSource}
                    >
                        <option value="">{defaultOptionLabel}</option>
                        {seedCandidates.map((row) => (
                            <option key={row.id} value={row.id}>
                                {phraseSeedCandidateLabel(row)}
                            </option>
                        ))}
                    </select>
                    <p className="sv-group-notice" data-testid="phrase-seed-source-note">
                        {pickNote}
                    </p>
                </div>
            ) : null}
            {/* THE ARM NOTICE belongs to this area now: it explains why ONE alternative (the compiled press) is shut
                while the field above is not, which is a statement about the alternatives, not about the primary path. */}
            {armNotice ? (
                <p
                    className="sv-group-notice"
                    data-testid="phrase-seed-custom-notice"
                    data-tone={canWriteSeed ? 'ready' : 'pending'}
                >
                    {armNotice}
                </p>
            ) : null}
            {showCompiledArm ? (
                <div className="sv-reviewed-actions">
                    {/* THE RECEIPT'S PRESS: the compiled arm when no row is picked, and the PICKED arm when one is
                        (the button is relabelled by `compiledLabel`). Its gate is still `actions.startPhrase` alone
                        (never the composed verb): this press writes no premise, and R3's no-implicit-PATCH rule is
                        about exactly this press, the same act as the start form's phrase arm. */}
                    <button
                        type="button"
                        className={pickedSource !== undefined && canStartFromSource ? 'sv-btn sv-btn--primary' : 'sv-btn'}
                        data-testid="phrase-seed-compiled"
                        disabled={pickedSource === undefined ? !canStart : !canStartFromSource}
                        title={compiledTitle}
                        onClick={pickedSource === undefined ? startCompiled : startPicked}
                    >
                        {compiledLabel}
                    </button>
                </div>
            ) : null}
            {/* THE ALTERNATIVE'S OWN REFUSAL (U-16 / L-13), in text as well as on the button: a shut control alone
                does not say where the gate is. ONE element, because one gate has one answer. */}
            {altRefusal === '' ? null : (
                <p className="sv-group-notice sv-group-notice--warn" data-testid="phrase-seed-refusal">
                    {altRefusal}
                </p>
            )}
        </details>
    );

    // WHERE THIS SEED CAME FROM, one collapsed line (R4: the pane kept saying everything and reading like a
    // specification). The sheet's sentences are unchanged - provenance, truncation, D-67/D-76 - they only stop
    // stacking above the primary control.
    const originArea = !isSummary ? null : (
        <details className="sv-seed-origin" data-testid="phrase-seed-origin">
            <summary>
                {`Where this ${phrase.title} Seed came from`}
            </summary>
            {/* R-T2/T5-C1 (2026-11-29) - THE SHEET, kept on the pane and moved inside this line rather than dropped.
                It reads Phrase ① through the same selectors `StoryView` used while it was stacked above the leaf. */}
            <SeedPane view={view} phrase={phrase} />
        </details>
    );

    return (
        <section className="sv-pane sv-phrase-seed-pane" aria-label={title} data-testid="phrase-seed-pane">
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">{title}</h3>
                {/* R2.2 (2026-12-02) — THE UNSTARTED LEAF HAS NO STATUS CHIP. The four things the Author asked for
                    are the title, the picker, the field and the Start; the state words ("a Seed you supply", "ready
                    to start", …) were the chip they asked to remove. A STARTED phrase keeps its chip: R2.4 keeps the
                    read-only receipts unchanged, and `!primaryPath` is exactly those two started branches. */}
                {primaryPath ? null : (
                    <span className="sv-pane-badge" data-testid="phrase-seed-state" data-tone="ready">
                        started
                    </span>
                )}
            </header>

            {/* WORKSPACE (2026-11-29) — THE BRANCHES ARE "HAS THIS PHRASE ALREADY STARTED ON ITS OWN SEED?" AND
                NOTHING ELSE. It used to be three branches, and the first was `!copyable`: a Summary printed only
                "this phrase has no Seed on the wire" and stopped there, which is the surface the upgrade retires —
                a phrase that cannot start until a Seed is provided has to show the Author WHERE the Seed comes from,
                whatever the kind. So the read-only half now belongs to `copyable && started` (the two phrases whose
                own phrase read carries the copied text), and every other frame — an unstarted Plotlines or Narrative,
                and a Summary of any age — prints its one-line note and then the SAME arms. */}
            {copyable && started ? (
                <>
                    {/* STARTED, READ-ONLY. `seed_chars` and `seed_head` are the projection's own fields, so the
                        sentence and the rail's `started` mark describe one copied text. The provenance is stated as
                        what the wire supports: copied ONCE at Start, from the compiled Overview or from the Author's
                        words — the read carries no source field, so the pane names both arms instead of guessing one
                        (and `PlotlinesHandoff`'s receipt words it the same way from the same fields). */}
                    <p className="sv-pane-subtitle" data-testid="phrase-seed-chars">
                        {detail === undefined
                            ? `${phraseTitle(phrase)} has started on this Story: its Seed is copied, and every chapter entry, revision and claim key is written against it (D-72).`
                            : // T6 — THE SOURCE CLAUSE IS THE PHRASE'S OWN. Phrase ②'s Seed is the compiled Overview or
                              // the Author's typed brief; Phrase ③'s is the package its Plotlines sign-off composes — the
                              // frozen Summary PLUS every chapter contract. T10 (2026-11-28): naming only the contracts
                              // under-stated the Seed, and naming only the Overview would credit Phrase ① ALONE with the
                              // prose's source — the R12 defect class, one phrase over. The composer is the sign-off, and
                              // the sentence says so.
                              isNarrative
                              ? `${phraseTitle(phrase)} started on its own Seed: these ${detail.seed_chars} characters, copied once at Start — the Seed its Plotlines sign-off composed: the accepted Summary, then every chapter’s contract in order, one entry per contract.`
                              : `${phraseTitle(phrase)} started on its own Seed: these ${detail.seed_chars} characters, copied once at Start — the compiled Summary Overview, or the words you typed instead.`}
                    </p>
                    {/* The three answers about the phrase read (U6, one phrase down): the text arrived, it is on its
                        way, or it could not be read — and the server's sentence is the fact in the last case. */}
                    {/* The answers about the phrase read (U6, one phrase down): the text arrived, it is on its way,
                        it could not be read, or — the classic dial's case — no read is coming for this book at all.
                        The last two are DIFFERENT sentences: the store's own gate (`state.ts:phraseDetailWanted`)
                        never requests the rows on that dial, so a waiting wording there is a promise the desk will
                        not keep. */}
                    {!landed || detail === undefined ? (
                        readError === undefined ? (
                            readWanted ? (
                                <p className="sv-group-notice" data-testid="phrase-seed-pending">
                                    reading this phrase’s Seed…
                                </p>
                            ) : (
                                <p className="sv-group-notice" data-testid="phrase-seed-no-read">
                                    {`This phrase started on the classic Plotlines pipeline: the desk reads a phrase’s copied Seed from that phrase’s chapter-entry read (U-20), and this dial never asks for it, so the text the Start copied stays on the server. The started mark above is the Story row’s, not a read’s, and nothing here is waiting.`}
                                </p>
                            )
                        ) : (
                            <p
                                className="sv-group-notice sv-group-notice--warn"
                                data-testid="phrase-seed-error"
                                title={readError}
                            >
                                {`This phrase’s Seed is unread: ${readError}`}
                            </p>
                        )
                    ) : (
                        <>
                            {/* R6 / AC4 — THE PREVIEW LINE, and with R3 it is a FALLBACK rather than the headline:
                                a read that carries `seed` shows the whole text and this says so; only a build that
                                answers without the key still cuts the copy at `SEED_HEAD_CHARS`, and there the line
                                names the window, the residue, and the fact that the cut belongs to the READ (D-76)
                                and never to the copy (D-72). */}
                            <p
                                className="sv-group-notice"
                                data-testid="phrase-seed-preview"
                                data-cut={seedTruncated ? 'true' : 'false'}
                                data-whole={seedWhole ? 'true' : 'false'}
                            >
                                {seedTruncated
                                    ? `A preview, not the whole Seed: this read carries the first ${seedShownChars} of ${detail.seed_chars} characters and stops mid-word (D-76). The other ${detail.seed_chars - seedShownChars} characters are on the phrase’s row and are part of the Seed — the copy is ${detail.seed_chars} characters long, and nothing about the preview shortens it.`
                                    : `The whole Seed is on this read — all ${detail.seed_chars} characters, every section of it, with nothing cut off (D-76) — and it is read-only, exactly as it was copied (D-72).`}
                            </p>
                            {/* U-23 — the copied Seed IS markdown (it is the compiled Overview's bytes, or the
                                Author's own brief), so the reading copy renders through the one markdown renderer
                                rather than printing `## Premise`. R3 feeds it the WHOLE text: the report this pane
                                exists to answer was a long Premise/Promise/Theme/Tone/Ending cut at 400 characters,
                                and a long Seed's last section is now on screen either way. A fallback head can still
                                end mid-token, and the residue stays on screen in that state too. */}
                            <MarkdownText className="sv-summary-text sv-phrase-seed-head" testId="phrase-seed-head">
                                {seedText}
                            </MarkdownText>
                            {/* R12 / R3 — WHERE THIS TEXT CAME FROM, stated from the read's OWN field when the row
                                carries one. `seed_source` is recorded once in the start commit
                                (`routes.ts:recordSeedSource`): `'custom'` is text the Author pressed, `'compiled'`
                                is the Overview Phrase ① wrote. That is the fact the Author is asking about, and it
                                is the row's answer rather than a comparison the desk infers.
 
                                AN ABSENT `seed_source` IS NEITHER ARM. A phrase row written before the field exists
                                says nothing about its origin, and guessing `'compiled'` would tell an Author their
                                own typed brief was the crew's Overview (R6's rule for a row, and for a read). So the
                                desk falls back to the ONE comparison it can prove from the wire — the copy against
                                the Summary this rail prints today — and says what it cannot tell. */}
                            {detail.seed_source === 'custom' || detail.seed_source === 'compiled' ? (
                                <p
                                    className="sv-group-notice"
                                    data-testid="phrase-seed-provenance"
                                    data-match={detail.seed_source}
                                >
                                    {detail.seed_source === 'custom'
                                        ? `This Seed is your own text: you pressed Start on it, the phrase copied it whole, and nothing has rewritten it since (R12, D-72). Its ${detail.seed_chars} characters are the bytes every chapter entry, revision and claim key is written against.`
                                        : // T6 — `'compiled'` means "copied whole at the Start from whatever the
                                          // phrase's Seed is", and WHAT that is belongs to the phrase: Phrase ②'s is the
                                          // Overview Phrase ① wrote, and Phrase ③'s is the PACKAGE its Plotlines sign-off
                                          // composes — that Summary PLUS every chapter contract. T10 (2026-11-28) fixed the
                                          // contracts-only wording, which hid the Overview half; naming the Summary ALONE
                                          // would still credit the wrong phrase with the prose's source (R12), so the
                                          // sentence names the sign-off as the composer of both halves.
                                          isNarrative
                                          ? `This Seed is the package its Plotlines sign-off composed — the accepted Summary it froze, then every chapter’s contract — copied whole at the Start (R12, D-72, L-25a): its ${detail.seed_chars} characters are the Overview AND the beats every chapter of prose is expanded from, not a brief you typed, and nothing has rewritten them since.`
                                          : `This Seed is the compiled Summary Overview, copied whole at the Start (R12, D-72): its ${detail.seed_chars} characters came from the crew's Summary, not from a brief you typed, and nothing has rewritten them since.`}
                                </p>
                            ) : summaryReadLanded ? (
                                <p
                                    className="sv-group-notice"
                                    data-testid="phrase-seed-provenance"
                                    data-match={seedMatchesSummary ? 'match' : pendingNoSummary ? 'pending' : 'differs'}
                                >
                                    {seedMatchesSummary
                                        ? `This Seed is the Summary this rail shows you today: the same ${detail.seed_chars} characters, the reviewed Overview the crew stands behind (D-67, D-78). Accepting the Summary copies THAT text whole.`
                                        : pendingNoSummary
                                          ? `This Seed is ${detail.seed_chars} characters, and this Story has no reviewed Summary to accept: the rail shows no Overview text, so what the Start copied is the Overview the five groups held as they stood (D-78). Its ${summaryText.length} characters are the live composed Overview, which the Summary tab prints nowhere (D-67).`
                                          : `This Seed is ${detail.seed_chars} characters; the Summary this rail shows today is ${summaryText.length}. They are different texts, and that is expected, not a truncated copy: a Seed is copied ONCE and never re-seeded (D-72), so a Summary that moved after the Start leaves this Seed where it was — and this read carries no source field, so it cannot tell that apart from a Seed you typed yourself (D-76).`}
                                </p>
                            ) : null}
                        </>
                    )}
                    {/* S2 (2026-11-29) — THIS SEED IS A SOURCE NOW. The read-only rule used to be the end of the
                        sentence, and on a tree it is only half of it: this phrase cannot be re-seeded, but its text is
                        exactly what another phrase seeds from — "from Summary 1, Summary 2, users can sample out
                        Plotline 1, Plotline 2". Saying so here is what stops a read-only pane from reading as a dead
                        end; it names the picker rather than growing a second start control here (the rail's + owns
                        the start form, and this pane has no kind list to start a phrase from).
                        WORKSPACE (2026-11-29) — the `isPhraseInstanceSeedable` test is gone: a started phrase has text,
                        and text is the whole gate. Naming only "its compiled result" told an Author who typed their own
                        brief that nothing downstream could take it. */}
                    {started ? (
                        <p className="sv-group-notice" data-testid="phrase-seed-downstream">
                            {`Its text is a Seed any other phrase can start from: pick it from a phrase that has not started yet.`}
                        </p>
                    ) : null}
                    {/* D-72 as a sentence, not a dead button: the phrase cannot be re-seeded, so the pane states the
                        rule where the Author would otherwise look for the control (U-16).
                        SEED-ONE-PRESS (2026-11-30) — THE SENTENCE IS NOW TRUE. It used to read "a new Seed means a new
                        Story rather than a new start", which the Author had every right to distrust: S2 made every
                        Start press mint an INSTANCE of the kind, and the + in the Phrases heading is that press. What
                        D-72 actually guards is one instance's copied text — copied once, never rewritten — and saying
                        THAT is both the rule and the way forward (R4). */}
                    <p className="sv-group-notice" data-testid="phrase-seed-oneway">
                        Read-only, and there is nothing here to re-seed it: this instance’s Seed is copied once at
                        Start and never rewritten (D-72). A new Seed is a new INSTANCE — press the + in the Phrases
                        heading — never a rewrite of this row and never a new Story.
                    </p>
                </>
            ) : summaryDone ? (
                // SEED-ONE-PRESS (2026-11-30) — THE RECEIPT, the branch this pane never had. A started Summary has a
                // Seed; it does not have one on a phrase READ (`copyable` is a wire fact about Phrase 2 and Phrase 3),
                // so the pane could only ever print its start control at it — the same "write a Seed, press Start"
                // surface on a finished book and on a name-only one, which is the ambiguity R4 names. The answer is a
                // receipt: the state word in the header, one sentence about what was copied and why it is frozen, the
                // premise sheet under a collapsed line, and the two copy-a-Seed presses under another. No control was
                // lost; the START control moved, because this book does not need it.
                <>
                    <p className="sv-pane-subtitle" data-testid="phrase-seed-receipt">
                        {receipt}
                    </p>
                    {/* S2 — THIS SEED IS A SOURCE NOW, in the started branch's own words (the read-only branch above
                        prints the same sentence from the phrase read). A started Summary is the most-seeded row in a
                        workspace, and a pane that says "read-only" without saying where the text goes next is the dead
                        end U-25's reviewers kept hitting. */}
                    <p className="sv-group-notice" data-testid="phrase-seed-downstream">
                        {`Its text is a Seed any other phrase can start from: pick it from a phrase that has not started yet.`}
                    </p>
                    {originArea}
                    {altArea}
                </>
            ) : (
                // THE PRIMARY PATH — THE CLEANED SEED LEAF (R2, 2026-12-02). Four visible things only: the pane title
                // above, the source select, the Seed field, and one Start. The select sits ABOVE the field so the
                // Author chooses a source before reviewing the text; picking still only fills the field and never
                // starts anything. All the static prose, the status chip, the duplicate `${title} — Seed` label, the
                // origin details and the separate compiled-Summary arm are gone from this branch. They remain on the
                // started receipts, which R2.4 keeps unchanged.
                <div className="sv-seed-clean">
                    {sourceArea}
                    {/* THE FIELD, already open. It used to sit behind a preliminary click ("Start from your own
                        brief" -> a form -> a Start); the visible label is gone with the duplicate title, so the
                        heading above is the field's name and this aria-label keeps it for assistive tech. */}
                    <div className="sv-reviewed-confirm" data-testid="phrase-seed-custom">
                        <textarea
                            id={`${phrase.id}-seed-text`}
                            className="sv-summary-field"
                            data-testid="phrase-seed-custom-text"
                            aria-label={title}
                            rows={6}
                            value={seed}
                            placeholder={seedPlaceholder}
                            // Editable while the press is in flight: the guard the request asked for is on the button,
                            // not on the Author's hands.
                            onChange={writeSeed}
                        />
                        <div className="sv-summary-actions">
                            <button
                                type="button"
                                className="sv-plotlines-handoff-button"
                                data-testid="phrase-seed-custom-submit"
                                // `canStartCustom` is the verb, a non-blank Seed, nothing in flight (the double-press
                                // guard, R3) and no pick-read still filling the field (SEED PICKER).
                                disabled={!canStartCustom}
                                title={submitTitle}
                                onClick={startCustom}
                            >
                                {submitLabel}
                            </button>
                        </div>
                        {/* CONCISE STATUS, and only about the press itself: while the write is out the pane says what
                            is happening; after a refusal it says what did NOT happen and where the server's sentence
                            is. It is not a "working" state invented client-side (R2) — the line is gone the moment the
                            verb answers, and what replaces it is the server's own frame. */}
                        {pending ? (
                            <p className="sv-group-notice" data-testid="phrase-seed-status" data-tone="pending">
                                {`Sending your Seed — the Editor starts on it as soon as the write lands.`}
                            </p>
                        ) : refused ? (
                            <p
                                className="sv-group-notice sv-group-notice--warn"
                                data-testid="phrase-seed-status"
                                data-tone="warn"
                            >
                                {`That press did not land; the server’s own reason is in the desk’s error line. Your Seed is still in this field — press Start to try again.`}
                            </p>
                        ) : null}
                        {/* THE FIELD'S OWN REFUSAL (U-16): today it can only be "this shell binds no start verb", and
                            the reason rides beside the button as well as on it. */}
                        {customArmRefusal === '' || pending ? null : (
                            <p className="sv-group-notice sv-group-notice--warn" data-testid="phrase-seed-custom-refusal">
                                {customArmRefusal}
                            </p>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

export default PhraseSeedPane;
