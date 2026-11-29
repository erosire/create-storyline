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
// WHY THE START CHOICE IS HERE. For an unstarted Phrase ② there is no copied text yet, and the honest answer is the
// choice itself: the compiled Phrase ① Overview, or the Author's paste. This is the SAME verb the Summary's handoff
// card fires (`api.ts:startPhrase`, `{source:'compiled'}` / `{source:'custom', text}`) and the SAME sentences
// (`story-contract.plotlinesHandoffRefusal`, `story-contract.customSeedRefusal`), restated on the Seed's own pane —
// one rule per rule, no new route and no new control (`PlotlinesHandoff.tsx` stays where it is, on the Summary
// surface, because that is where the text being copied is on screen).
//
// WHY A STARTED PHRASE HAS NO CONTROL. D-72: the copied Seed is what every chapter entry, revision and claim key is
// written against, so a second start is a 409 and re-seeding would rewrite the phrase's history. The pane is
// read-only, and it says so instead of showing a button the Author cannot press (U-16).
//
// WHY AN ABSENT READ IS NOT ALWAYS A WAIT. The store asks for the Phrase ② read only while the Story's dial is on
// `groups` (`state.ts:phraseDetailWanted`, state.ts:358-359), so a started Phrase ② on the classic dial has no read
// in the frame and never will: `seed_head`/`seed_chars` are fields of the chapter-entry read, and that read is not
// requested for the §4.3 pipeline. The pane therefore says which of its three states an absent read is — on its way
// (the grouped dial), refused (the server's sentence in `phraseDetailError`), or never requested (this one) — because
// a waiting wording over the last state is a promise the desk cannot keep.
import { useState } from 'react';
import { PHRASE_NARRATIVE_KEY, PHRASE_PLOTLINES_KEY } from '../api';
import { MarkdownText } from './MarkdownText';
import {
    customSeedRefusal,
    // S2 (2026-11-29) - the seed-SOURCE picker. `phraseSeedCandidates` is the upstream rule (catalog `order`, and only
    // an instance with a compiled result to hand on), `phraseSeedCandidateLabel` is the option text, and
    // `phraseInstancesInOrder` is where this kind's catalog `order` comes from when the book already has a row of it -
    // the wire's number rather than a desk guess. `isPhraseInstanceSeedable` decides whether the STARTED phrase on
    // screen is itself a Seed a downstream phrase may take.
    isPhraseInstanceSeedable,
    phraseInstancesInOrder,
    phraseSeedCandidateLabel,
    phraseSeedCandidates,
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
    summaryIsCompiled,
    type StoryActions,
    type StoryViewData
} from './story-contract';
// The pane's own heading is the SHARED Seed title: `phraseSeedTitle` is the same call `story-nav.selectionTitle`
// makes for this selection, so the rail's row, the pane's heading and the content area's title are one function
// rather than three compositions of one name. The body lines still name the phrase alone (`phraseLabel`), because
// they talk about the phrase, not about the row the Author clicked.
import { phraseLabel, phraseSeedTitle } from './story-nav';
import type { StoryPhraseSpec } from './story-nav';

export interface PhraseSeedPaneProps {
    view: StoryViewData;
    /** The pinned action surface; an absent `startPhrase` says so on the control (U-16). */
    actions?: StoryActions;
    /** The phrase the rail opened, so the heading and the wording name it. */
    phrase: StoryPhraseSpec;
    /**
     * S2 (2026-11-29) - the instance the rail's "+ from this Seed" press picked as this phrase's Seed source
     * (`story-nav.StorySelection.seedFrom`). It is the picker's DEFAULT, nothing more: the Author's own pick in the
     * select wins over it, and an absent value means the compiled arm.
     */
    seedFrom?: string;
}

export function PhraseSeedPane({ view, actions = {}, phrase, seedFrom }: PhraseSeedPaneProps) {
    // Local state about a WRITE IN PROGRESS only, exactly as `PlotlinesHandoff` keeps it (P1): the paste arm, and the
    // Author's pending text, which is dropped on send so what appears next is the server's answer.
    const [armed, setArmed] = useState(false);
    const [seed, setSeed] = useState('');
    // S2 - the Author's OWN pick of a Seed source, kept apart from the rail's preselection on purpose. The preselection
    // arrives as a prop and changes when a different rail row is pressed; the pick is local and only ever wins. Keeping
    // them in one value would mean a re-render from the rail overwrote a choice the Author just made in this select.
    // `null` means "the Author has not touched this control", which is the ONLY state in which the rail's preselection
    // applies. An empty string is a PICK — the picker's first option, "this Story's own compiled result" — and folding
    // the two into `''` would make that option unreachable whenever the rail preselected a row: the Author's explicit
    // choice would silently keep the preselected Seed.
    const [sourcePick, setSourcePick] = useState<string | null>(null);

    // S2 - THE SEED-SOURCE PICKER'S OPTIONS: the instances UPSTREAM of this phrase's kind (catalog `order`) that have a
    // compiled result to hand on (signed off, or themselves seeded from a compiled result). The kind's order comes from
    // its own rows when the book has any - the wire's number - and falls back to the preset's rung, which IS the
    // catalog order for the three preset kinds. A Summary offers nothing here, and that is correct rather than an empty
    // select: it is the tree's root, so its Seed comes from outside the tree (the Author's paste).
    const kindOrder =
        phraseInstancesInOrder(view.phraseInstances).find((row) => row.key === phrase.key)?.order ?? phrase.number;
    const seedCandidates = phraseSeedCandidates(
        view.phraseInstances,
        { key: phrase.key, order: kindOrder },
        // An instance seeds children, never itself: without this, a re-start of the row under the cursor could pick
        // itself as its own parent.
        phrase.id
    );
    const pickedSource = seedCandidates.find((row) => row.id === (sourcePick ?? seedFrom ?? ''));

    // WHICH PHRASES HAVE A COPIED SEED ON THE WIRE. It used to be Phrase ② alone, and the sentence this guard
    // protects said so; T6 adds PHRASE ③, whose Start copies the Summary-plus-contracts package its Plotlines
    // sign-off composes whole (`story-contract.narrativeOpenStatement`), and whose read the store now fetches behind
    // its own gate. The read,
    // the started mark, the failure slot and the refusal are therefore chosen PER PHRASE, in one place — a pane that
    // read Phrase ②'s contracts under a rail row lit on `Narrative` would be the mis-slot the ref prefixes exist to
    // prevent, arrived in copy form.
    const isNarrative = phrase.key === PHRASE_NARRATIVE_KEY;
    const copyable = phrase.key === PHRASE_PLOTLINES_KEY || isNarrative;
    // THE PASTE ARM BELONGS TO PHRASE ② ALONE. The Narrative route has the compiled arm only (T3's pin #5), so a
    // form here that posted `{ source: 'custom', text }` at it would be a control the server answers 400 — the
    // U-16 defect in its clearest form: an enabled verb whose body the route refuses.
    const hasCustomArm = copyable && !isNarrative;
    // The phrase's own open state, for the frames where the PHASE's question and the Seed's question come apart
    // (a classic-lane book has no Narrative phrase at all, and a prose phrase's wait is the Plotlines sign-off,
    // never `summary_compiled`).
    const narrativeState = isNarrative ? narrativeOpenState(view) : undefined;
    const started = copyable && (isNarrative ? narrativeStarted(view) : plotlinesStarted(view));
    // This phrase's own compiled result, for the sentence below about who may seed FROM it.
    const selfSeedable = isPhraseInstanceSeedable({
        id: phrase.id ?? '',
        key: phrase.key,
        title: phrase.title,
        order: kindOrder,
        instance: phrase.instance ?? 0,
        label: phrase.label ?? phrase.title,
        started: started,
        signed_off: phrase.signedOff === true,
        seed_source: phrase.seedSource ?? null
    });

    // The phrase's OWN read — `phraseDetail` for Phrase ②, `narrativeDetail` for Phrase ③, never `view.phrase`,
    // which is Phrase ①'s surface.
    const detail = copyable ? ((isNarrative ? view.narrativeDetail : view.phraseDetail) ?? undefined) : undefined;
    const landed = copyable && (isNarrative ? narrativeDetailReadLanded(view) : phraseDetailReadLanded(view));
    const readError = copyable
        ? isNarrative
            ? narrativeDetailReadError(view)
            : phraseDetailReadError(view)
        : undefined;
    const compiled = summaryIsCompiled(view);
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

    const title = `${phraseLabel(phrase)} · Seed`;
    const refusal = copyable
        ? isNarrative
            ? narrativeOpenRefusal(view, actions.startPhrase !== undefined)
            : plotlinesHandoffRefusal(view, actions.startPhrase !== undefined)
        : '';
    const canStart = refusal === '';
    // S2 (2026-11-29) - THE PICKED-SEED ARM'S OWN GATE. The compiled refusals ask "does this Story have a compiled
    // Overview to copy?" - the question of the arm whose Seed IS that Overview. A press that names `from_phrase_id`
    // answers a different question, and the candidate list IS its gate (upstream by catalog order, and a compiled
    // result exists to hand on). The one condition every arm shares is the verb itself: a host that wires no
    // `startPhrase` renders no live start, whatever the Seed is (U-16).
    const startRefusal =
        pickedSource === undefined
            ? refusal
            : actions.startPhrase === undefined
              ? 'This desk wires no start verb, so no Seed can be copied from here.'
              : '';
    const canStartFromSource = startRefusal === '';
    // R7 (AC6) — THE PASTE ARM'S OWN GATE, and not the compiled arm's. `plotlinesHandoffRefusal` answers for the
    // button whose Seed is text this Story does not have yet; the paste arm's Seed is the paragraph in the
    // Author's hand, and the Start verb says so — it checks a `custom` body with no text (400) BEFORE it asks
    // whether anything is compiled (the 409), so a non-empty paste starts the phrase on a book whose Summary was
    // never written. Pinning this button to `canStart` was the desk blocking a move the server allows: the Author
    // with a brief ready of their own had to run Phrase ① to write it down.
    // T6 — THE PASTE ARM IS PHRASE ②'S ALONE (`hasCustomArm`): the Narrative route has the compiled arm only
    // (T3's pin #5), so a second arm here would be a control whose body the server refuses (U-16), and a phrase with
    // one arm has no partly-shut state to explain.
    const customArmRefusal = hasCustomArm ? plotlinesCustomStartRefusal(view, actions.startPhrase !== undefined) : '';
    const canOpenCustom = customArmRefusal === '';
    // The other half of a partly-shut card: the compiled arm's refusal above stays true, and this sentence says
    // the pane is NOT blocked — only that one arm is — and where the crew goes after this start (L-33).
    const armNotice = hasCustomArm ? plotlinesCustomStartNotice(view, actions.startPhrase !== undefined) : '';
    const seedRefusal = customSeedRefusal(seed);
    const canStartCustom = hasCustomArm && actions.startPhrase !== undefined && seedRefusal === '';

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

    /** The default arm: the route copies the compiled Summary (`{source:'compiled'}`). */
    const startCompiled = () => {
        // S2 - a picked upstream instance IS a Seed. `plotlinesHandoffRefusal`/`narrativeOpenRefusal` answer for the
        // COMPILED arm (they ask whether this Story's own Overview is compiled); a body naming `from_phrase_id` is
        // answered by the route's phrase arm instead, whose only precondition is the one the candidate list already
        // applied - the instance has a compiled result. So the compiled gate does not shut this press.
        if (pickedSource === undefined && !canStart) return;
        if (actions.startPhrase === undefined) return;

        setArmed(false);
        setSeed('');
        void actions.startPhrase?.(
            view.story.id,
            phrase.key,
            pickedSource === undefined ? { source: 'compiled' } : { source: 'phrase', from_phrase_id: pickedSource.id }
        );
    };

    /** The paste arm: the route copies what the Author typed (`{source:'custom', text}`). */
    const startCustom = () => {
        if (!canStartCustom) return;

        setArmed(false);
        setSeed('');
        void actions.startPhrase?.(view.story.id, phrase.key, { source: 'custom', text: seed.trim() });
    };

    return (
        <section className="sv-pane sv-phrase-seed-pane" aria-label={title} data-testid="phrase-seed-pane">
            <header className="sv-pane-head">
                <h3 className="sv-pane-title">{title}</h3>
                {/* The same three states the handoff card prints, in the same words, so the two surfaces cannot
                    describe one phrase differently: `started`, `ready to start`, `waiting on the Summary`. */}
                {!copyable ? (
                    // The same state slot as the two states below, so a test and the stylesheet both address the
                    // header's one line rather than a badge that only exists for this branch.
                    <span className="sv-pane-badge" data-tone="pending" data-testid="phrase-seed-state">
                        no Seed copied yet
                    </span>
                ) : started ? (
                    <span className="sv-pane-badge" data-testid="phrase-seed-state" data-tone="ready">
                        started
                    </span>
                ) : (
                    <span
                        className="sv-pane-badge"
                        // T6 — PHRASE ③'s gate is the PLOTLINES sign-off, not `summary_compiled`, even though the frozen
                        // Summary rides inside the Seed that sign-off composes (the Summary plus every chapter contract):
                        // a compiled Summary on its own says nothing about whether the press is live. `canStart` is the refusal's own answer, which is the same predicate the Open card's
                        // badge uses (`NarrativePhrasePane`), so the two surfaces cannot print different state words
                        // for one phrase.
                        data-tone={isNarrative ? (canStart ? 'ready' : 'pending') : compiled ? 'ready' : 'pending'}
                        data-testid="phrase-seed-state"
                    >
                        {isNarrative
                            ? // THE THREE FRAMES THIS PHRASE HAS, in words the Open card and the rail already use:
                              // the verb is live, the verb is waiting on the Plotlines sign-off, or the book has no
                              // Narrative phrase at all (the classic lane, T3's pin #4) — a "waiting" word there
                              // would promise a state the desk never reaches.
                              narrativeState === 'classic'
                                ? 'no Narrative phrase'
                                : canStart
                                  ? 'ready to open'
                                  : 'waiting on the Plotlines'
                            : compiled
                              ? 'ready to start'
                              : 'waiting on the Summary'}
                    </span>
                )}
            </header>

            {!copyable ? (
                // A phrase the desk has no read for prints its absence rather than a borrowed text. Phrase ①'s idea
                // is NOT this phrase's Seed, and printing it here is the exact defect this requirement retires.
                // T6 (2026-11-28) — the SET grew: Phrase ③'s Start copies the composed package in the same one-way act,
                // so this line now names both phrases the platform copies a Seed into, and still says why a third
                // phrase's row prints nothing (its read is not fetched, because its Start has not happened).
                <p className="sv-pane-subtitle" data-testid="phrase-seed-unavailable">
                    {`This phrase has no Seed on the wire: the desk reads a phrase’s Seed from its own phrase read, and the only phrases the platform starts with a copied Seed are Plotlines and Narrative (U-20, L-25a).`}
                </p>
            ) : started ? (
                <>
                    {/* STARTED, READ-ONLY. `seed_chars` and `seed_head` are the projection's own fields, so the
                        sentence and the rail's `started` mark describe one copied text. The provenance is stated as
                        what the wire supports: copied ONCE at Start, from the compiled Overview or from the Author's
                        words — the read carries no source field, so the pane names both arms instead of guessing one
                        (and `PlotlinesHandoff`'s receipt words it the same way from the same fields). */}
                    <p className="sv-pane-subtitle" data-testid="phrase-seed-chars">
                        {detail === undefined
                            ? `${phraseLabel(phrase)} has started on this Story: its Seed is copied, and every chapter entry, revision and claim key is written against it (D-72).`
                            : // T6 — THE SOURCE CLAUSE IS THE PHRASE'S OWN. Phrase ②'s Seed is the compiled Overview or
                              // the Author's typed brief; Phrase ③'s is the package its Plotlines sign-off composes — the
                              // frozen Summary PLUS every chapter contract. T10 (2026-11-28): naming only the contracts
                              // under-stated the Seed, and naming only the Overview would credit Phrase ① ALONE with the
                              // prose's source — the R12 defect class, one phrase over. The composer is the sign-off, and
                              // the sentence says so.
                              isNarrative
                              ? `${phraseLabel(phrase)} started on its own Seed: these ${detail.seed_chars} characters, copied once at Start — the Seed its Plotlines sign-off composed: the accepted Summary, then every chapter’s contract in order, one entry per contract.`
                              : `${phraseLabel(phrase)} started on its own Seed: these ${detail.seed_chars} characters, copied once at Start — the compiled Summary Overview, or the words you typed instead.`}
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
                        sentence, and on a tree it is only half of it: this phrase cannot be re-seeded, but its compiled
                        result is exactly what a DOWNSTREAM phrase seeds from — "from Summary 1, Summary 2, users can
                        sample out Plotline 1, Plotline 2". Saying so here is what stops a read-only pane from reading
                        as a dead end; it names the press rather than growing a second start control here (the rail row
                        owns it, and this pane has no kind list to start a phrase from). */}
                    {started && selfSeedable ? (
                        <p className="sv-group-notice" data-testid="phrase-seed-downstream">
                            {`Its compiled result is a Seed another phrase can start from: press "+ from this Seed" on the ${phraseLabel(phrase)} row, or pick it from a phrase that has not started yet.`}
                        </p>
                    ) : null}
                    {/* D-72 as a sentence, not a dead button: the phrase cannot be re-seeded, so the pane states the
                        rule where the Author would otherwise look for the control (U-16). */}
                    <p className="sv-group-notice" data-testid="phrase-seed-oneway">
                        Read-only, and there is nothing here to re-seed it: a new Seed means a new Story rather than a
                        new start (D-72).
                    </p>
                </>
            ) : (
                <>
                    {/* NOT YET STARTED. The Seed does not exist until the Author starts the phrase, and what it WILL
                        be is the one fact worth saying: the compiled Phrase ① Overview, unless the Author writes
                        their own. Same sentence the handoff card carries, phrased for a pane that is not standing on
                        the Summary. */}
                    <p className="sv-pane-subtitle" data-testid="phrase-seed-note">
                        {isNarrative
                            ? // T6 — THE SENTENCE IS THE CONTRACT'S, and it is the Open card's own: what the press
                              // copies (the sign-off's Summary-plus-contracts package), what it signs off when the plotlines
                              // are still unsigned, and the fact that there is no brief to type. Two panes, one set of
                              // words, so the Seed row and the phrase's overview cannot describe one press differently.
                              narrativeOpenStatement(view)
                            : `${phraseLabel(phrase)} has no Seed yet. Starting it copies the compiled Summary Overview into the phrase as that phrase’s own Seed — the text the Editor structures into chapters, and the one text every chapter entry, revision and claim key is written against from here on. You can write the Seed yourself instead. The start is not repeatable (D-72).`}
                    </p>
                    {/* S2 (2026-11-29) — THE SEED-SOURCE PICKER, with the sentence that says what picking one does.
                        It sits ABOVE the buttons because it decides what they copy: the default option is this Story's
                        own compiled result (the arm the desk has always had), and every other option is another
                        instance's — "Summary 1", "Summary 2" — named by the projection, with the seed identity that
                        tells two compiled results of ONE instance apart.
                        WHY A SELECT AND NOT A ROW OF BUTTONS: the choice is between a list that grows with the book,
                        and a button rail that re-lays itself every time an instance appears.
                        WHY IT IS ABSENT FOR A ROOT KIND: a Summary has nothing upstream, so its paste arm is its only
                        arm, and a one-option select would be a control that says nothing. */}
                    {seedCandidates.length === 0 || actions.startPhrase === undefined ? null : (
                        <div className="sv-field-row" data-testid="phrase-seed-source-row">
                            <label className="sv-field-label" htmlFor="phrase-seed-source">
                                Seed from
                            </label>
                            <select
                                id="phrase-seed-source"
                                className="sv-summary-field"
                                data-testid="phrase-seed-source"
                                value={pickedSource?.id ?? ''}
                                onChange={(event) => setSourcePick(event.target.value)}
                            >
                                <option value="">this Story's own compiled result</option>
                                {seedCandidates.map((row) => (
                                    <option key={row.id} value={row.id}>
                                        {phraseSeedCandidateLabel(row)}
                                    </option>
                                ))}
                            </select>
                            <p className="sv-group-notice" data-testid="phrase-seed-source-note">
                                Picking one starts a NEW phrase beside the ones you already have: that instance's
                                compiled result is copied into the new phrase as its own Seed, and the instance you
                                picked stays exactly where it stands (D-72 — a copied Seed is never re-seeded).
                            </p>
                        </div>
                    )}
                    {/* U-16: the reason a shut control is shut rides the `title`, and the contract module's own
                        sentence sits under the buttons when the gate is above them (L-13 — the refusal is the
                        server's reason, not one invented here). */}
                    <div className="sv-reviewed-actions">
                        <button
                            type="button"
                            className="sv-plotlines-handoff-button"
                            data-testid="phrase-seed-compiled"
                            disabled={!canStartFromSource || armed}
                            title={
                                canStartFromSource
                                    ? armed
                                        ? 'The custom Seed form is open — “Keep the compiled Summary” closes it.'
                                        : isNarrative
                                          ? // The Open card's own promise, in the Open card's own words: this press copies
                                            // the sign-off's Summary-plus-contracts Seed and moves the pointer, and there is
                                            // nothing to type.
                                            'Open Narrative from the Seed its Plotlines sign-off composes — the accepted Summary plus every chapter contract (L-25a / D-72).'
                                          : 'Start this phrase from the compiled Summary — the Overview is copied into the phrase as its Seed (R5).'
                                    : startRefusal
                            }
                            onClick={startCompiled}
                        >
                            {pickedSource !== undefined
                                ? // S2 - the label names the Seed being copied, because on a branched book "the
                                  // compiled Summary" is no longer one thing: it is Summary 1's or Summary 2's, and the
                                  // Author has to be able to see which one the press is about to copy.
                                  `Start ${phrase.title} from ${phraseSeedCandidateLabel(pickedSource)}`
                                : isNarrative
                                  ? 'Open Narrative from the Summary and contracts'
                                  : `Start ${phrase.title} from the compiled Summary`}
                        </button>
                        {actions.startPhrase === undefined || armed || !hasCustomArm ? null : (
                            <button
                                type="button"
                                className="button button--ghost"
                                data-testid="phrase-seed-custom-open"
                                // R7 (AC6) — the arm answers to ITS gate: the missing verb, and a phrase that already
                                // started. Never to `summary_compiled`, which is the other arm's Seed problem.
                                disabled={!canOpenCustom}
                                title={
                                    canOpenCustom
                                        ? 'Start this phrase on a Seed you write here, instead of the compiled Summary — no compiled Summary is needed for this arm.'
                                        : customArmRefusal
                                }
                                onClick={() => setArmed(true)}
                            >
                                Start from your own brief
                            </button>
                        )}
                    </div>
                    {canStartFromSource || armed ? null : (
                        <p className="sv-group-notice sv-group-notice--warn" data-testid="phrase-seed-refusal">
                            {startRefusal}
                        </p>
                    )}
                    {/* THE OTHER HALF OF A PARTLY-SHUT PANE (R7 / AC6), in the handoff card's own words: the
                        compiled arm is genuinely shut and still says why, and this says the arm the Author wants is
                        open, plus where the crew goes once the start lands (nowhere new until phase ① is signed
                        off, L-33). */}
                    {armNotice === '' ? null : (
                        <p className="sv-group-notice" data-testid="phrase-seed-custom-notice">
                            {armNotice}
                        </p>
                    )}

                    {armed ? (
                        // THE PASTE ARM. One field, one verb, the handoff's own note and refusal: the phrase's brief
                        // is where the structure gets argued, and this form only names the text to copy.
                        <div className="sv-reviewed-confirm" data-testid="phrase-seed-custom">
                            <p className="sv-group-notice" data-testid="phrase-seed-custom-note">
                                What you write here becomes the Seed instead of the compiled Summary. The Editor
                                structures it into chapters exactly as it does the Overview, and the start is still
                                one-way (D-72).
                            </p>
                            <textarea
                                className="sv-summary-field"
                                data-testid="phrase-seed-custom-text"
                                rows={5}
                                value={seed}
                                placeholder="the chapter plan you want this phrase built from — e.g. six chapters, alternating timeline, no frame story"
                                onChange={(event) => setSeed(event.target.value)}
                            />
                            <div className="sv-summary-actions">
                                <button
                                    type="button"
                                    data-testid="phrase-seed-custom-submit"
                                    disabled={!canStartCustom}
                                    title={canStartCustom ? 'Start this phrase on this text.' : seedRefusal}
                                    onClick={startCustom}
                                >
                                    {`Start ${phrase.title} from this Seed`}
                                </button>
                                <button
                                    type="button"
                                    data-testid="phrase-seed-custom-cancel"
                                    onClick={() => {
                                        setArmed(false);
                                        setSeed('');
                                    }}
                                >
                                    Keep the compiled Summary
                                </button>
                            </div>
                        </div>
                    ) : null}
                </>
            )}
        </section>
    );
}

export default PhraseSeedPane;
