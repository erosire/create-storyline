// T-W4 (2026-11-30) — THE SUMMARY'S ONE ACTION THAT CREATES A PLOTLINES PHRASE.
//
// THE WHOLE SURFACE IS ONE BUTTON. The Summary hands its compiled result to a new Plotlines phrase as that
// phrase's Seed; there is no custom Seed field, no Editor proofread pass, no picker of other phrases and no
// receipt card. Pressing `Start Plotlines` sends `{ source: 'compiled' }`, and the route creates a new phrase row;
// the workspace continues from that entry.
//
// THE BUTTON IS NOT A ONE-SHOT: `POST /phrases/plotlines/start` creates a NEW instance rather than re-seeding one
// (S2, 2026-11-29), so a book that already has a Plotlines phrase can mint another from the same compiled
// Summary. The refusal is `plotlinesHandoffRefusal`'s own sentence, rendered rather than paraphrased (L-13).
import { PHRASE_PLOTLINES_KEY } from '../api';
import { phraseTitleFor } from './story-nav';
import {
    plotlinesHandoffRefusal,
    type StoryActions,
    type StoryViewData
} from './story-contract';

export interface PlotlinesHandoffProps {
    view: StoryViewData;
    /** The pinned action surface; an absent `startPhrase` says so on the control (U-16). */
    actions?: StoryActions;
}

export function PlotlinesHandoff({ view, actions = {} }: PlotlinesHandoffProps) {
    const kindTitle = phraseTitleFor(PHRASE_PLOTLINES_KEY);
    const refusal = plotlinesHandoffRefusal(view, actions.startPhrase !== undefined);
    const canStart = refusal === '';

    const start = () => {
        if (!canStart || actions.startPhrase === undefined) {
            return;
        }

        void actions.startPhrase(view.story.id, PHRASE_PLOTLINES_KEY, { source: 'compiled' });
    };

    return (
        <div className="sv-summary-actions" data-testid="plotlines-handoff">
            <button
                type="button"
                className="sv-plotlines-handoff-button"
                data-testid="plotlines-handoff-start"
                disabled={!canStart}
                // U-16 — a shut control states the route's own reason; a live one states the one act it performs.
                title={canStart ? `Create a new ${kindTitle} phrase from the compiled Summary as its Seed.` : refusal}
                onClick={start}
            >
                {`Start ${kindTitle}`}
            </button>
            {canStart ? null : (
                <p className="sv-group-notice sv-group-notice--warn" data-testid="plotlines-handoff-refusal">
                    {refusal}
                </p>
            )}
        </div>
    );
}
