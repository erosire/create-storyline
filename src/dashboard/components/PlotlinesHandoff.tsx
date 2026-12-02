// B4 (2026-12-02) — THE SUMMARY'S DOOR TO A NEW PLOTLINES INSTANCE, and it is a DOOR, not a start.
//
// WHAT THIS USED TO BE. Through T-W4 the card was one button that fired `{source:'compiled'}` — a second start
// surface with no source and no clean-version choice. B4 requires every start to offer the Author a specific clean
// compiled version of a chosen source, so the hardcoded press is gone.
//
// WHAT IT IS NOW. The card navigates to the Plotlines Seed pane (`{panel:'plotlines', ref: phraseSeedRef()}`). On a
// book with no Plotlines instance that pane is the PRIMARY start path: its source select lists every started phrase
// (same kind included, Summary first, signed-off first), its second select lists the chosen source's clean versions,
// and the one Start sends `{source:'phrase', from_phrase_id, from_vector_hash}`. The rail's `+` beside the Plotlines
// heading opens the same choice in the new-instance form. There is no second start UI to bypass the picker.
import { PHRASE_PLOTLINES_KEY } from '../api';
import { phraseTitleFor } from './story-nav';
import type { StoryViewData } from './story-contract';

export interface PlotlinesHandoffProps {
    view: StoryViewData;
    /**
     * Navigate to the Plotlines Seed pane — the start surface with the source/version picker. Absent means this pane
     * was rendered without a shell's navigation, and the press is shut rather than dialing nothing (U-16).
     */
    onOpenSeed?: () => void;
}

export function PlotlinesHandoff({ view, onOpenSeed }: PlotlinesHandoffProps) {
    const kindTitle = phraseTitleFor(PHRASE_PLOTLINES_KEY);

    return (
        <div className="sv-summary-actions" data-testid="plotlines-handoff">
            <button
                type="button"
                className="sv-plotlines-handoff-button"
                data-testid="plotlines-handoff-start"
                disabled={onOpenSeed === undefined}
                // A shut control states why, on the spot (U-16); a live one names the destination and the choice it
                // opens, not an invisible body it would send.
                title={
                    onOpenSeed === undefined
                        ? 'This pane was rendered without the rail’s navigation, so there is no Seed pane to open.'
                        : `Open ${kindTitle}’s Seed pane: choose any started phrase and one of its clean compiled versions for the new instance’s Seed.`
                }
                onClick={() => onOpenSeed?.()}
            >
                {`New ${kindTitle} instance — choose its Seed`}
            </button>
            <p className="sv-group-notice" data-testid="plotlines-handoff-note">
                {`The Seed pane offers every started phrase, and the clean versions that phrase has compiled. The + beside ${phraseTitleFor(PHRASE_PLOTLINES_KEY)} in the Phrases rail opens the same choice in the new-instance form. Starting a ${kindTitle} stops and signs off nothing else.`}
            </p>
        </div>
    );
}

export default PlotlinesHandoff;
