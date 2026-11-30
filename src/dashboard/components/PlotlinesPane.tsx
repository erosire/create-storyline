// Phrase 3 — Plotlines. One contract per chapter, without the prose.
//
// WHY IT STOPS AT THE CONTRACT: U-4's side-by-side reading is the Chapters phrase's job. On the
// Plotlines pane the Author is reviewing the promises themselves — what happens, in what order, and what the last
// one leaves different — so showing the prose here would repeat the next phrase and blur the question the screen is
// asking.
//
// R5 — the promises are a chapter's ordered BEATS, rendered by the one contract component the compare view shares
// (`PlotlineContract.tsx`). The five `Label: value` rows this card used to print are gone from the UI: the fields
// still exist on the row as data, and the compatibility read that recovers an old row's prose into beats is
// `story-contract.plotlineBeatsOf`, not a set of rows on the screen.
import type { Plotline } from '../../types';
// T11 (2026-11-30) — `phrasePaneTitle` is the heading's one word: the focused instance's projected label, else the
// phrase KEY. This pane is mounted for a classic book (`StoryView.tsx:581`), and its heading used to hardcode
// `Plotlines` — the kind's catalog title — under a rail row that reads `plotlines` (or the instance's label). Same
// second authority T10 removed from every helper-fed pane; this one was found by the audit because it never called
// the helper at all. The pane already holds `view`, so it calls the helper directly: no new prop, no caller change.
import { phrasePaneTitle, plotlinesInOrder } from './story-nav';
import { PlotlineContract } from './PlotlineContract';
import type { StoryViewData } from './story-contract';

function PlotlineCard({ plotline }: { plotline: Plotline }) {
    return (
        <article className="plot-card" data-plotline-id={plotline.id}>
            <header className="plot-card-head">
                <span className="plot-card-order">Plotline {plotline.order}</span>
                <h4 className="plot-card-title">{plotline.heading || 'Untitled contract'}</h4>
                <div className="plot-card-badges">
                    {plotline.contract_locked ? (
                        <span className="sv-badge sv-badge-lock">locked — agents propose (D-6)</span>
                    ) : (
                        <span className="sv-badge">editable</span>
                    )}
                    {!plotline.aligned ? (
                        <span className="sv-badge sv-badge-warn">not aligned to the Summary (C-2)</span>
                    ) : null}
                    {plotline.needs_recheck ? (
                        <span className="sv-badge sv-badge-warn">needs recheck (L-11)</span>
                    ) : null}
                </div>
            </header>

            {/* R5 — the contract as a LIST (see `PlotlineContract.tsx`): the beats in order, the optional
                guardrails (T4 renamed that block from `Important dialogue`), and the pane's own line when the row
                states no beat at all. */}
            <PlotlineContract
                plotline={plotline}
                contractClassName="plot-card-fields"
                fieldClassName="plot-card-field"
                testId={`plot-card-${plotline.id}`}
                emptyLine="No beats recorded on this contract — C-3 has no last beat to read (P4)."
            />
        </article>
    );
}

export interface PlotlinesPaneProps {
    view: StoryViewData;
    /** The rail's selected plotline, when the Author clicked one. */
    selectedRef?: string;
}

export function PlotlinesPane({ view, selectedRef }: PlotlinesPaneProps) {
    const plotlines = plotlinesInOrder(view);
    const shown = selectedRef ? plotlines.filter((plotline) => plotline.id === selectedRef) : plotlines;

    return (
        <section className="sv-pane sv-plotlines" aria-label="Plotlines">
            <header className="sv-pane-head">
                {/* T11 — the ONE naming rule, the same call the rail row resolves through: the focused Plotlines
                    instance's label (`Plotlines 2`) when the frame carries one, else the PHRASE ID (`plotlines`).
                    The `aria-label` stays the artifact class the section lists — the pane's accessible NAME is not
                    the phrase's heading — and `StoryView.test.tsx:246` reads it as that name. */}
                <h3 className="sv-pane-title">{phrasePaneTitle(view, 'plotlines')}</h3>
                <span className="sv-pane-badge">
                    the §4.3 contracts the plotline tools write, one per chapter, measured against the Summary
                </span>
            </header>

            {shown.length === 0 ? (
                // T-W4: this pane is the CLASSIC surface (a book on the chapter-entry pipeline opens
                // `PlotlinesPhrasePane` instead), so the sentence names the tools that produce these rows rather
                // than a phrase number that moved. It still says what has to happen first — the Summary signs off
                // before the plotline tools write a contract.
                <p className="sv-chapters-none">
                    No plotlines yet — the plotline tools lock one contract per chapter once the Summary is signed. Turn
                    on the chapter-entry Setting (Settings, Plotlines) to write chapter entries instead.
                </p>
            ) : (
                <div className="plot-list">
                    {shown.map((plotline) => (
                        <PlotlineCard key={plotline.id} plotline={plotline} />
                    ))}
                </div>
            )}
        </section>
    );
}

export default PlotlinesPane;
