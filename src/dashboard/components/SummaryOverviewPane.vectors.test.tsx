// D-76 / S3 — THE CLEAN-COMBINATION PICK-LIST on the Summary Overview.
//
// THE FEATURE, IN THE Author's words: "show all the 'Clean' combination have been done, allowing User/Author to
// choose whichever he liked." Before this the pane offered ONE act — take the newest complete selection — and the
// other certified Overviews the crew had produced existed only as bytes in the vector store. So every pin here is
// about the LIST: that it shows them all, in the server's own order, that the one the Author already took is
// marked as taken, that a row the server refuses is refused in the server's own words, and that pressing a row
// sends THAT combination and the instance it belongs to.
//
// WHY THE ORDER IS ASSERTED RATHER THAN DERIVED. `projections.ts:cleanVectorRows` answers newest-first, capped at
// 50, with at most one row flagged `chosen`. The pane re-sorts nothing and renames nothing, so the assertion below
// is the wire's order and the wire's labels — a pane that sorted by `created_at` itself would be a second
// authority, and the two drift the first time the cap drops a row.
//
// WHY THE LIST RENDERS IN EVERY REVIEWED STATE. `reviewed.state` answers which Overview is CURRENT for review;
// this list answers which Overviews EXIST. After a choose the two separate — the installed rows carry no clean
// stamp, so `reviewed.complete` can read false while the book still holds four certified combinations. A pane that
// gated the pick-list on the reviewed block would hide the feature exactly when the Author has just used it.
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { SummaryOverviewPane } from './SummaryOverviewPane';
import { fixtureView } from '../testing/story-fixtures';
import { reviewedPhraseView, click } from '../testing/shell-fakes';
import type { PhraseReviewedChooseInput, PhraseVectorRow, PhraseView } from '../api';
import type { StoryActions } from './story-contract';

/**
 * Three recorded combinations on Summary 2, newest first, exactly as `projections.ts` answers them:
 * `v-old` is the one the Author is standing on (`chosen: true`), `v-mid` is the one the pane's single-act
 * button used to be unable to reach, and `v-gone` is a combination a discarded group took out of the running.
 */
const VECTORS: PhraseVectorRow[] = [
    {
        vector_hash: 'v-new',
        label: 'Premise v5 · Promise v2 · Theme v1 · Tone v1 · Ending v2',
        created_at: '2026-11-22T09:00:00.000Z',
        scored: true,
        issues_open: false,
        chosen: false,
        selectable: true
    },
    {
        vector_hash: 'v-old',
        label: 'Premise v4 · Promise v2 · Theme v1 · Tone v1 · Ending v1',
        created_at: '2026-11-21T08:00:00.000Z',
        scored: false,
        issues_open: true,
        chosen: true,
        selectable: true
    },
    {
        vector_hash: 'v-gone',
        label: 'Premise v3 · Promise v2 · Theme v1 · Tone v1 · Ending v1',
        created_at: '2026-11-19T18:30:00.000Z',
        scored: true,
        issues_open: false,
        chosen: false,
        selectable: false,
        unselectable_reason: 'Theme was discarded, and a discarded group cannot stand behind a Summary'
    }
];

/** The grouped, reviewed book, on Summary 2 — the row the read is scoped to, and the list it carries. */
function vectorView(state: 'ready' | 'chosen' | 'stale' | 'pending' = 'ready', vectors: PhraseVectorRow[] = VECTORS) {
    const phrase = { ...(reviewedPhraseView('s1', state) as PhraseView), phrase_id: 'phr_summary_2', vectors };

    return fixtureView({ phrase });
}

/** The bound verb, as a spy, so the assertion is the BODY the press sends rather than a render. */
function bound() {
    const chooseReviewedSummary = vi.fn();

    return { actions: { chooseReviewedSummary } as unknown as StoryActions, choose: chooseReviewedSummary };
}

describe('SummaryOverviewPane — every clean combination, and the Author takes any one of them (D-76)', () => {
    it('lists every recorded combination, newest first, under the caption that says what the list is', () => {
        render(<SummaryOverviewPane view={vectorView()} actions={bound().actions} />);

        // DOM order IS the wire order: the pane sorts nothing.
        expect(
            Array.from(document.querySelectorAll('[data-testid^="vector-label-"]')).map((row) =>
                row.getAttribute('data-testid')
            )
        ).toEqual(['vector-label-v-new', 'vector-label-v-old', 'vector-label-v-gone']);
        // The labels are the server's composition (`Premise v5 · Promise v2 · …`), verbatim.
        expect(screen.getByTestId('vector-label-v-new').textContent).toBe(
            'Premise v5 · Promise v2 · Theme v1 · Tone v1 · Ending v2'
        );
        expect(screen.getByTestId('reviewed-vectors-caption').textContent).toBe(
            'Every Summary the crew has certified — 3 recorded, newest first. Any one of them can be the book.'
        );
    });

    it('marks the combination the Author is standing on, and offers no verb on it', () => {
        render(<SummaryOverviewPane view={vectorView()} actions={bound().actions} />);

        expect(screen.getByTestId('vector-chosen-v-old').textContent).toBe('the Summary the Author chose');
        expect(screen.queryByTestId('vector-chosen-v-new')).toBeNull();
        // The Author already holds this one: asking them to choose it again is a dead button.
        expect(screen.queryByTestId('vector-choose-v-old')).toBeNull();
        // Every row carries the facts the Author compares across rows — scored or not, an open issue or not, and
        // the day it was certified — and none of them disables anything.
        expect(screen.getByTestId('vector-marks-v-old').textContent).toBe(
            'not scored · an open issue names one of these groups · 2026-11-21'
        );
        expect(screen.getByTestId('vector-marks-v-new').textContent).toBe('Reader-scored · no open issue · 2026-11-22');
    });

    it("refuses a combination the server says is gone, in the server's own words", () => {
        render(<SummaryOverviewPane view={vectorView()} actions={bound().actions} />);

        const button = screen.getByTestId('vector-choose-v-gone') as HTMLButtonElement;

        // THE ONLY DISABLE ON THIS LIST IS THE WIRE'S. U-16's doctrine: an Author verb is never greyed out for a
        // crew requirement — not an unscored pass, not an open issue, not `reviewed.state` — and a discarded group
        // is data the book genuinely no longer holds.
        expect(button.disabled).toBe(true);
        expect(button.title).toBe('Theme was discarded, and a discarded group cannot stand behind a Summary');
        expect(screen.getByTestId('vector-reason-v-gone').textContent).toBe(
            'Theme was discarded, and a discarded group cannot stand behind a Summary'
        );
        // The two rows the wire calls selectable are live even though one is unscored and names an open issue.
        expect((screen.getByTestId('vector-choose-v-new') as HTMLButtonElement).disabled).toBe(false);
    });

    it('sends the combination the Author pressed, on the instance the read is scoped to — after one confirm', async () => {
        const { actions, choose } = bound();

        render(<SummaryOverviewPane view={vectorView()} actions={actions} />);

        // A choose installs five texts and drops the newer revisions it passes over, so the press asks once
        // (L-32's rule, and the same two-step the pane already runs for the current selection).
        await click(screen.getByTestId('vector-choose-v-new'));
        expect(choose).not.toHaveBeenCalled();
        expect(screen.getByTestId('vector-confirm-v-new').textContent).toBe('ConfirmKeep the current Summary');

        await click(screen.getByTestId('vector-confirm-submit-v-new'));

        expect(choose).toHaveBeenCalledTimes(1);
        // THE BODY THE FEATURE EXISTS FOR: `vector_hash` names WHICH combination (`routes.ts:3669` reads it, and
        // an absent one is the route's "the current complete selection"), and `phrase_id` names the INSTANCE it
        // installs onto — absent, the route takes the kind's default row, which on a branched book is a
        // different Summary than the one under the Author's cursor.
        expect(choose.mock.calls[0]).toEqual(['s1', { vector_hash: 'v-new', phrase_id: 'phr_summary_2' }]);
        // The arm is dropped with the press, so what appears next is the server's answer rather than a stale step.
        expect(screen.queryByTestId('vector-confirm-v-new')).toBeNull();
    });

    it('offers "instead" once the book already has a chosen Summary, and keeps the current one on cancel', async () => {
        const { actions, choose } = bound();

        render(<SummaryOverviewPane view={vectorView()} actions={actions} />);

        // The Author IS standing on a combination, so taking another one replaces it — and the button says so
        // before the press rather than after.
        expect((screen.getByTestId('vector-choose-v-new') as HTMLButtonElement).textContent).toBe(
            'Choose this Summary instead'
        );

        await click(screen.getByTestId('vector-choose-v-new'));
        expect((screen.getByTestId('vector-choose-v-new') as HTMLButtonElement).textContent).toBe('Take this Summary');

        await click(screen.getByTestId('vector-confirm-cancel-v-new'));

        expect(choose).not.toHaveBeenCalled();
        expect(screen.queryByTestId('vector-confirm-v-new')).toBeNull();
    });

    it('keeps the list on screen in every reviewed state, including the one a choose just produced', () => {
        // THE RAIL MUST NOT CLAIM THERE IS NOTHING TO CHOOSE. After a choose the installed rows carry no clean
        // stamp, so `reviewed.complete` can read false — and the rows inside a recorded combination are spared the
        // discard sweep, which is the other half of why the book still holds every one of them.
        for (const state of ['ready', 'chosen', 'stale', 'pending'] as const) {
            const { container } = render(<SummaryOverviewPane view={vectorView(state)} actions={bound().actions} />);

            expect(
                Array.from(container.querySelectorAll('[data-testid^="vector-row-"]')).map((row) =>
                    row.getAttribute('data-testid')
                )
            ).toEqual(['vector-row-v-new', 'vector-row-v-old', 'vector-row-v-gone']);
        }
    });

    it('lists nothing when the read carries no combinations, and invents no empty claim', () => {
        render(<SummaryOverviewPane view={vectorView('ready', [])} actions={bound().actions} />);

        // The list is the read's answer, so an absent or empty `vectors` is "this instance has produced no clean
        // combination yet" — a claim the pane makes by showing nothing, not by showing a heading.
        expect(screen.queryByTestId('reviewed-vectors')).toBeNull();
    });

    it('refuses every row when the shell binds no choose verb, and says why in the title', () => {
        render(<SummaryOverviewPane view={vectorView()} actions={{} as StoryActions} />);

        const buttons = Array.from(document.querySelectorAll('[data-testid^="vector-choose-"]')) as HTMLButtonElement[];

        // The chosen row still has no button at all, so three rows carry the press.
        expect(buttons.map((button) => button.getAttribute('data-testid'))).toEqual([
            'vector-choose-v-new',
            'vector-choose-v-gone'
        ]);
        // A click into an unbound verb is a dead button, and U-16's rule is that the control says so out loud.
        expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
        // The SHELL's refusal is the one every row states, gone row included: `vectorChooseRefusal` answers the
        // missing verb first because it is the reason nothing on this list can be pressed, while the wire's own
        // reason for the gone row is still printed as the row's text below.
        expect(buttons.map((button) => button.title)).toEqual([
            'The reviewed-Summary choose route is not available in this shell.',
            'The reviewed-Summary choose route is not available in this shell.'
        ]);
        expect(screen.getByTestId('vector-reason-v-gone').textContent).toBe(
            'Theme was discarded, and a discarded group cannot stand behind a Summary'
        );
    });

    it('addresses no instance when the read names none, so the route keeps its own default', async () => {
        const { actions, choose } = bound();
        const phrase = { ...(reviewedPhraseView('s1', 'ready') as PhraseView), phrase_id: null, vectors: VECTORS };

        render(<SummaryOverviewPane view={fixtureView({ phrase })} actions={actions} />);

        await click(screen.getByTestId('vector-choose-v-new'));
        await click(screen.getByTestId('vector-confirm-submit-v-new'));

        const body = choose.mock.calls[0]?.[1] as PhraseReviewedChooseInput | undefined;

        // `phrase_id: null` is the pre-instance frame. Sending `phrase_id: null` would be a body key the route
        // reads as a row id, so the contract drops it and the route resolves its own default.
        expect(body).toEqual({ vector_hash: 'v-new' });
    });
});
