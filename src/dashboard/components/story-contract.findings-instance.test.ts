// U4 (2026-11-29) — EVERY PER-PHRASE FINDINGS SURFACE ANSWERS FOR ONE PHRASE INSTANCE, not for one kind.
//
// THE QUESTION THIS SUITE ANSWERS, in the words the report used: the Author opened `Summary 2`'s pane and read
// three claims, two of which were raised against `Summary 1`. Nothing in the desk could tell them apart, because
// since U2/S1 a kind is a FAMILY of instances ("Summary 1", "Summary 2") and all of them share one `phrase_key` —
// and the server scopes a phrase read's findings by that KEY (`server/api/projections.ts:2602`), so the row list
// inside `Summary 2`'s own read is still both instances' claims. The desk has to make the second cut, and this
// suite pins the ONE rule it makes it with (`story-contract.findingsForPhraseInstance`) plus every number the
// surfaces print off it.
//
// WHY THE SURFACES ARE TESTED HERE RATHER THAN ONLY IN THEIR OWN FILES: the panel rows, the group badges, the
// chapter rows, the rail's `N findings to approve` mark and the entry panes all call the same helper (that is the
// AC1 requirement — one fallback, one place), so a rule pinned once here is pinned for all of them, and a drift
// between a list and the badge beside it is this package's oldest defect class.
//
// THE FALLBACK IS ASSERTED AS LOUDLY AS THE SCOPE (AC1's second half). A row that names NO instance — raised
// before the instance model (`server/shared/types.ts`'s optional `phrase_id`), or by a crew whose lane resolves
// to no row — is kept under EVERY instance: hiding it would strand it where no Author could ever approve it. The
// unattributed row in `testing/story-fixtures.ts:fixtureInstanceFindings()` (`f-legacy`) is therefore in every
// scoped list below, and the unscoped/blank-focus cases return the WHOLE list, which is byte-for-byte the pre-U4
// answer for a book that has never had a second Summary.
import { describe, expect, it } from 'vitest';

import {
    CREW_ACCEPTED_NOTICE,
    findingsForPhraseInstance,
    focusedPhraseInstanceId,
    groupBlockingFindings,
    groupOpenFindings,
    isCrewAcceptedFinding,
    isOpenFinding,
    isPendingFinding,
    phraseFindingInstanceId,
    phraseFindings,
    type PhraseScopedFindingRow
} from './story-contract';
import { attentionFor } from './story-nav';
import { fixtureInstanceFindings, fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';

/** Ids, in list order: the order is part of the contract, so a scope may not re-sort the Author's queue. */
function ids(rows: Array<{ id: string }>): string[] {
    return rows.map((row) => row.id);
}

const ROWS = fixtureInstanceFindings();
const INSTANCE_ROWS = fixturePhraseInstances();

describe('story-contract — the instance scope one findings list is cut by (U4, D-33/D-6)', () => {
    it('keeps one instance rows and the rows that name no instance, dropping every other instance claim', () => {
        // THE HEADLINE: `Summary 2`'s list is Summary 2's claims plus the unattributed row — and Summary 1's
        // two rows, which today sit inside the same `phrase_key` read, are gone.
        expect(ids(findingsForPhraseInstance(ROWS, 'ph_summary_2'))).toEqual([
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-auto',
            'f-sum2-second',
            'f-legacy'
        ]);
        expect(ids(findingsForPhraseInstance(ROWS, 'ph_summary_1'))).toEqual([
            'f-sum1-confirmed',
            'f-sum1-fixed',
            'f-legacy'
        ]);
    });

    it('returns the whole list when the desk cannot say which instance this is (AC1 fallback)', () => {
        // FOUR WAYS of not knowing — no read, a null focus, an empty string, a whitespace-only one — and all four
        // answer with today's behavior, which is what keeps every legacy book and every pre-U4 fixture rendering
        // exactly what it rendered before.
        for (const focus of [undefined, null, '', '   ']) {
            expect(ids(findingsForPhraseInstance(ROWS, focus))).toEqual([
                'f-sum1-confirmed',
                'f-sum1-fixed',
                'f-sum2-open',
                'f-sum2-confirmed',
                'f-sum2-auto',
                'f-sum2-second',
                'f-legacy'
            ]);
        }
    });

    it('keeps only the unattributed row for an instance nobody has raised a claim against yet', () => {
        // A brand-new `Summary 3` (a live row, zero claims): an empty pane is the truth, and `f-legacy` still
        // rides along because a claim with no owner belongs to every instance's Author.
        expect(ids(findingsForPhraseInstance(ROWS, 'ph_summary_3'))).toEqual(['f-legacy']);
    });

    it('trims the focus and the owner key, so a padded wire value still scopes', () => {
        const padded: PhraseScopedFindingRow[] = [
            { id: 'a', state: 'confirmed', phrase_id: '  ph_summary_2  ' },
            { id: 'b', state: 'confirmed', phrase_id: 'ph_summary_1' }
        ];

        expect(ids(findingsForPhraseInstance(padded, '  ph_summary_2 '))).toEqual(['a']);
        expect(phraseFindingInstanceId(padded[0]!)).toBe('ph_summary_2');
    });

    it('reads a row that names no instance as "every instance", never as "some unnamed one"', () => {
        // THE THREE SPELLINGS OF ABSENCE — the key missing, `null` (the wire's explicit none), and `''` — all mean
        // the same thing, and the fallback depends on it: the story projection copies the stored record whole
        // (`projections.ts:796`), so a legacy row simply has no key.
        const absent: PhraseScopedFindingRow[] = [
            { id: 'missing', state: 'confirmed' },
            { id: 'null', state: 'confirmed', phrase_id: null },
            { id: 'blank', state: 'confirmed', phrase_id: '   ' }
        ];

        for (const row of absent) expect(phraseFindingInstanceId(row)).toBeUndefined();
        expect(ids(findingsForPhraseInstance(absent, 'ph_summary_2'))).toEqual(['missing', 'null', 'blank']);
    });

    it('hands back the caller’s own rows, uncloned, so no surface compares by value', () => {
        const scoped = findingsForPhraseInstance(ROWS, 'ph_summary_2');

        // Identity matters: the panes key React rows by `finding.id` and the verdict handlers close over the row,
        // so a filter that cloned would silently break `row === row` reasoning in a pane.
        expect(scoped[0]).toBe(ROWS[2]);
        expect(scoped.length).toBe(5);
    });
});

describe('story-contract — the phrase read’s own rows are scoped to the instance the read is about (AC2/AC3)', () => {
    /** The grouped book, with the phrase read focused on one row and `f-cross` filed against the OTHER one. */
    function phraseView(focus: string | null) {
        const findings = (fixturePhrase().findings ?? []).map((row) =>
            // `f-cross` is Summary 1's claim; every other row keeps no owner, which is the legacy shape.
            // `PhraseFindingRow.phrase_id` (`api.ts:751`) mirrors the server's field, so this widens with no cast.
            row.id === 'f-cross' ? { ...row, phrase_id: 'ph_summary_1' } : row
        );

        // `fixturePhrase()`'s own `phrase_id` is `'ph-1'`; every case here names the row the read is about,
        // including the `null` the wire sends when the book has no instance row at all (`api.ts:937`).
        return fixtureView({ phrase: fixturePhrase({ phrase_id: focus, findings }) });
    }

    it('scopes the read’s finding rows to `phrase.phrase_id`, which is the row `?phrase=` named', () => {
        // `Summary 2`'s read still contains Summary 1's `f-cross` on the wire (the projection filters by KEY), and
        // the desk's one selector drops it. `f-fixed` stays: this selector is a SCOPE, not a state filter.
        expect(ids(phraseFindings(phraseView('ph_summary_2')))).toEqual(['f-wide', 'f-minor', 'f-fixed']);
        // Standing on `Summary 1` instead, `f-cross` is this instance's claim again — and it comes back first,
        // because the scope may not reorder the rows the server sent.
        expect(ids(phraseFindings(phraseView('ph_summary_1')))).toEqual(['f-cross', 'f-wide', 'f-minor', 'f-fixed']);
        // A read the server answered with NO instance row (`phrase_id: null` — a book that has never branched,
        // or the classic lane): the whole list, exactly what this selector returned before U4.
        expect(ids(phraseFindings(phraseView(null)))).toEqual(['f-cross', 'f-wide', 'f-minor', 'f-fixed']);
    });

    it('scopes the group rows the entry pane lists and the badges count, through the same selector (AC3)', () => {
        const scoped = phraseView('ph_summary_2');

        // The two numbers PhraseEntries prints for `grp-promise`: `f-cross` (Summary 1's, critical) is out of both,
        // and the blocking band loses it too — which is exactly the badge the Author was being lied to about.
        expect(ids(groupOpenFindings(scoped, 'grp-promise'))).toEqual(['f-wide', 'f-minor']);
        expect(ids(groupBlockingFindings(scoped, 'grp-promise'))).toEqual(['f-wide']);
        // The same group under `Summary 1` keeps it: the row is not hidden, it is elsewhere.
        expect(ids(groupOpenFindings(phraseView('ph_summary_1'), 'grp-promise'))).toEqual([
            'f-cross',
            'f-wide',
            'f-minor'
        ]);
        expect(ids(groupBlockingFindings(phraseView('ph_summary_1'), 'grp-promise'))).toEqual(['f-cross', 'f-wide']);
    });
});

describe('story-nav — the rail’s per-phrase mark counts the instance it is drawn on (AC5)', () => {
    const framed = (activePhraseId: string) =>
        fixtureView({
            findings: ROWS,
            phraseInstances: INSTANCE_ROWS,
            activePhraseId
        });

    it('prints the focused instance’s approval count, not the kind’s', () => {
        // `fixtureStory().auto_approve` is `['critical','major']`, so only the `minor` CONFIRMED rows are the
        // Author's approval work: under `Summary 2` that is `f-sum2-confirmed`, `f-sum2-second` and the
        // unattributed `f-legacy` — three, which is the number of rows the pane under this very mark lists.
        expect(attentionFor(framed('ph_summary_2'), 'summary')?.label).toBe('3 findings to approve');
        // Under `Summary 1` the mark says 1: `f-sum1-confirmed` costs `major` (the crew drains it) and only
        // `f-legacy` is left, and the label's singular is the copy, not a rounding.
        expect(attentionFor(framed('ph_summary_1'), 'summary')?.label).toBe('1 finding to approve');
    });

    it('keeps the whole-kind count on a book whose instance read has not landed (no rail rows, no scope)', () => {
        const view = fixtureView({ findings: ROWS });

        // `focusedPhraseInstanceId` has no row to name, so the mark answers the way it did before U2 drew a tree.
        expect(focusedPhraseInstanceId(view, 'summary')).toBeUndefined();
        expect(attentionFor(view, 'summary')?.label).toBe('3 findings to approve');
    });

    it('falls back to the kind’s default row when the rail’s focus belongs to another kind', () => {
        // `activePhraseId` is one row per Story; a focus on `Plotlines 3` says nothing about the Summaries, so the
        // Summary mark counts the default Summary row (`ph_summary_1`) rather than the whole kind.
        const view = fixtureView({ findings: ROWS, phraseInstances: INSTANCE_ROWS, activePhraseId: 'ph_plotlines_3' });

        expect(focusedPhraseInstanceId(view, 'summary')).toBe('ph_summary_1');
        expect(attentionFor(view, 'summary')?.label).toBe('1 finding to approve');
    });
});

describe('the verdict rules still answer inside a scoped list (AC3/AC6)', () => {
    const under = (instanceId: string) => findingsForPhraseInstance(ROWS, instanceId);

    it('keeps the pending rows answerable and the crew-accepted row final, in the same list', () => {
        // AC3: the Approve/Discard pair still rides every PENDING row the scope keeps (`unconfirmed`/`confirmed`,
        // U1), and AC6: the `approved` + `approved_by:'auto'` row is still final in a scoped list.
        expect(ids(under('ph_summary_2').filter(isPendingFinding))).toEqual([
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-second',
            'f-legacy'
        ]);
        expect(ids(under('ph_summary_2').filter(isCrewAcceptedFinding))).toEqual(['f-sum2-auto']);
        expect(CREW_ACCEPTED_NOTICE).toBe('accepted by the crew — this cannot be undone');
        expect(ids(under('ph_summary_1').filter(isCrewAcceptedFinding))).toEqual([]);
    });

    it('splits open and closed inside one instance, so a pane’s list and its closed summary agree', () => {
        // The panel's `N closed findings` line reads the SAME scoped list as its rows; these are the two counts it
        // can print, and no other pair is reachable.
        expect(ids(under('ph_summary_2').filter(isOpenFinding))).toEqual([
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-auto',
            'f-sum2-second',
            'f-legacy'
        ]);
        expect(under('ph_summary_2').filter((row) => !isOpenFinding(row))).toEqual([]);
        expect(ids(under('ph_summary_1').filter(isOpenFinding))).toEqual(['f-sum1-confirmed', 'f-legacy']);
        expect(ids(under('ph_summary_1').filter((row) => !isOpenFinding(row)))).toEqual(['f-sum1-fixed']);
    });
});
