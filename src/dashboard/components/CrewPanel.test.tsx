// U-7 / D-18 / S-3 / S-6 / S-7 / U-8d — the live-thread panel.
//
// The right region lists THREADS: a run is one thread inside the phase's session (the UI's
// "phrase"), not the session itself, so a row exists from spawn to teardown (D-18) and carries
// what it is doing, what it costs in wall-clock (S-6, informational only per E-0), whether its
// internal panel disagreed (D-38), and the cord for that one thread (U-7). A delegated
// sub-context is a nested thread, with no row and no kill button of its own (S-7).
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CrewPanel } from './CrewPanel';
import { click } from '../testing/shell-fakes';
import { NOW, fixtureActions, fixtureNarrativeRuns, fixtureRuns, fixtureTemplates } from '../testing/story-fixtures';
// C2a/R4 — the phrase mark is a field the CREW LISTING's projection adds, so the rows a mark test builds are the
// projected rows (`api.ts:ProjectedRun`), not the bare §4.13 record.
import type { ProjectedRun } from '../api';
// T4 (AC2) — the custom-phrase mark cases read the same catalog rows the rail does.
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';

function renderCrew(runs = fixtureRuns(), handlers: Partial<Parameters<typeof CrewPanel>[0]> = {}) {
    return render(<CrewPanel runs={runs} templates={fixtureTemplates()} now={NOW} {...handlers} />);
}

/** The live rows (the closed ones are inside a collapsed details, and read differently). */
function liveRows(): HTMLElement[] {
    const list = document.querySelector('.sv-runs') as HTMLElement;
    return Array.from(list.querySelectorAll<HTMLElement>(':scope > .sv-run'));
}

describe('CrewPanel — the harnesses and what they are doing (U-7, D-18, S-3, S-6, S-7, U-8d)', () => {
    it('lists the live run with its kind, work item, elapsed time, and token count', () => {
        renderCrew();

        expect(screen.getByText('Threads — live on this story (U-7)')).toBeTruthy();
        expect(screen.getByText('1 running')).toBeTruthy();

        const [row] = liveRows();
        expect(liveRows().length).toBe(1);
        // U-8a: the crew that writes reads different from the crew that judges.
        expect((row.querySelector('.sv-run-kind') as HTMLElement).textContent).toBe('writer');
        expect(row.className).toContain('sv-run-writer');
        expect(within(row).getByText('Chapter crew')).toBeTruthy();
        expect(within(row).getByText('working')).toBeTruthy();
        expect(within(row).getByText('holds w-9')).toBeTruthy();
        expect(
            within(row).getByText('done when: every criterion the plotline names is answerable from the prose')
        ).toBeTruthy();

        // S-6: elapsed is shown, and the tooltip refuses to let it read as a limit (E-0).
        expect((row.querySelector('.sv-run-elapsed') as HTMLElement).textContent).toBe('2m 30s');
        expect(row.querySelector('.sv-run-elapsed')!.getAttribute('title')).toBe(
            'wall-clock, informational only (S-6, E-0)'
        );
        expect(within(row).getByText('1,234 tokens (informational — E-0)')).toBeTruthy();
    });

    it('says what a panel role inside the run is, and marks the answer that was not unanimous (D-38, U-8d)', () => {
        renderCrew();
        const [row] = liveRows();

        expect(
            within(row).getByText(
                'panel of 3 writer agents inside this one run · aggregate: merge · the loop gets one report (D-38)'
            )
        ).toBeTruthy();
        expect(
            within(row).getByText(
                'the run reported disagreement: 1 of 3 preferred the earlier cut — dissent recorded in the selection note.'
            )
        ).toBeTruthy();

        // S-7 / T-2b: the delegated sub-context is nested — no row, no cord of its own.
        const nested = row.querySelector('.sv-delegated') as HTMLElement;
        expect(within(nested).getByText('reader')).toBeTruthy();
        expect(within(nested).getByText('check C-8 against the plotline')).toBeTruthy();
        expect(
            within(nested).getByText('1 of 3 preferred the earlier cut — dissent recorded in the selection note.')
        ).toBeTruthy();
        expect(within(nested).getByText('300 tokens')).toBeTruthy();
        expect(within(nested).getByText('a thread this run spun — not a work item (S-7, T-2b)')).toBeTruthy();
        expect(nested.querySelector('.sv-run-kill')).toBeNull();
    });

    it('gives the live run exactly one cord, and records why a closed run ended (U-7, S-3, D-18)', async () => {
        const { actions, calls } = fixtureActions();
        renderCrew(fixtureRuns(), { onKillRun: (runId) => void actions.killRun?.(runId) });

        const [row] = liveRows();
        await click(within(row).getByRole('button', { name: 'Kill run' }));
        expect(calls.killRun).toEqual([['r-5']]);

        // The torn-down run is collapsed below, and its row says why it ended (S-3).
        const closed = document.querySelector('.sv-crew-closed') as HTMLElement;
        expect(within(closed).getByText('1 threads torn down — each row says why it ended (S-3)')).toBeTruthy();
        const ended = closed.querySelector('.sv-run-ended') as HTMLElement;
        expect(ended.textContent).toBe('ended 2026-11-11T11:34:20.000Z · killed by author stop (D-37)');
        expect(closed.querySelector('.sv-run-kill')).toBeNull();
        // Its elapsed time is measured to `ended_at`, not to now.
        expect((closed.querySelector('.sv-run-elapsed') as HTMLElement).textContent).toBe('4m 20s');
    });

    it('says so plainly when nothing is running, and keeps the cord disabled without the route', () => {
        const { rerender } = renderCrew(fixtureRuns().slice(1));

        expect(screen.getByText('No thread is running on this story right now.')).toBeTruthy();
        expect(screen.getByText('0 running')).toBeTruthy();

        rerender(<CrewPanel runs={fixtureRuns()} templates={fixtureTemplates()} now={NOW} />);
        const [row] = liveRows();
        const kill = within(row).getByRole('button', { name: 'Kill run' }) as HTMLButtonElement;
        expect(kill.disabled).toBe(true);
        expect(kill.getAttribute('title')).toBe('Tear this thread down; the Story keeps running (D-18, S-3)');
    });
});

// C2a / R4 (symptom 3) — WHICH PHRASE the thread is on, printed on the row.
//
// Before this mark, the only phrase words on screen were the rail's lit row, so a Phrase-② thread under a rail that
// still read Phrase ① was indistinguishable from the desk "going back to Phrase 1". The words come from the
// projection's `phrase_key` (`server/api/projections.ts:runPhraseKeyOf`), and the DESK NEVER GUESSES: a key the
// server could not resolve prints "phrase not named" rather than the Summary's name, which is the default this
// change removes. The label itself is the rail's own `phraseLabel` (`components/story-nav.ts`), so the number and
// the title cannot drift apart between the two panels.
describe('CrewPanel — the phrase mark on a thread row (C2a/R4, V-3)', () => {
    /** The fixture rows, wearing the phrase keys the crew listing's projection would give them. */
    function labelled(keys: ('summary' | 'plotlines' | 'narrative' | 'unknown' | undefined)[]): ProjectedRun[] {
        return fixtureRuns().map((run, index) => ({
            ...run,
            ...(keys[index] === undefined ? {} : { phrase_key: keys[index] })
        })) as ProjectedRun[];
    }

    it('names Phrase 2 out loud on a thread the projection files under Plotlines', () => {
        renderCrew(labelled(['plotlines', undefined]));

        const [row] = liveRows();
        const mark = row.querySelector('.sv-run-phrase') as HTMLElement;

        expect(mark.textContent).toBe('plotlines');
        expect(mark.className).toBe('sv-run-phrase sv-run-phrase-plotlines');
        // The tooltip says HOW the mark was derived, so the Author can tell a derived phrase from a guessed one.
        expect(mark.getAttribute('title')).toBe(
            'which phrase this thread belongs to, read off the group rows it holds or the phrase its claim key is keyed on (R4, V-3)'
        );
        // The mark sits in the WORK line, beside the claim it holds — the pair the Author reads together.
        expect((row.querySelector('.sv-run-work') as HTMLElement).textContent).toContain('holds w-9');
    });

    it('names Phrase 1 on a thread the projection files under the Summary, torn-down rows included', () => {
        renderCrew(labelled([undefined, 'summary']));

        const closed = document.querySelector('.sv-crew-closed') as HTMLElement;
        const mark = closed.querySelector('.sv-run-phrase') as HTMLElement;

        expect(mark.textContent).toBe('summary');
        expect(mark.className).toBe('sv-run-phrase sv-run-phrase-summary');
    });

    // T9 (2026-11-28) — PHRASE ③ ON A THREAD ROW. The panel already resolved any phrase through `ALL_STORY_PHRASES`,
    // so the narrative label needed no new branch — what needed pinning is that it does NOT fall through to
    // "phrase not named" now that the wire sends the key (`contract.ts:RunPhraseKey`), and that the number the row
    // prints is the rail's (3), not a copy of some server string. `story-nav.crew.test.ts` pins the same words on
    // the status line, from the same list; this pins them on the row.
    it('names Phrase 3 on a thread the projection files under the chapter prose (T9)', () => {
        renderCrew(labelled(['narrative', 'narrative']));

        const [live] = liveRows();
        const liveMark = live.querySelector('.sv-run-phrase') as HTMLElement;

        expect(liveMark.textContent).toBe('narrative');
        expect(liveMark.className).toBe('sv-run-phrase sv-run-phrase-narrative');
        // A NAMED thread: the derived-mark tooltip, not either "cannot name it" sentence.
        expect(liveMark.getAttribute('title')).toBe(
            'which phrase this thread belongs to, read off the group rows it holds or the phrase its claim key is keyed on (R4, V-3)'
        );
        // A prose thread that has already been torn down keeps its phrase too — R4's attribution is about the work,
        // not about whether a thread is still breathing.
        const closedMark = (document.querySelector('.sv-crew-closed') as HTMLElement).querySelector(
            '.sv-run-phrase'
        ) as HTMLElement;

        // T5-C2 — the CLOSED row carries the same word as the live one: the crew surface has only `phrase_key`, so the
        // one naming rule answers the KEY (`story-nav.crewPhraseMarks` → `phraseTitle`), never a pretty kind word.
        expect(closedMark.textContent).toBe('narrative');
        expect(closedMark.className).toBe('sv-run-phrase sv-run-phrase-narrative');
        // And the honest fallback stays where it belongs: nothing on this frame says "phrase not named".
        expect(document.body.textContent).not.toContain('phrase not named');
    });

    it('says "phrase not named" for an unresolvable key, and never falls back to Phrase 1', () => {
        renderCrew(labelled(['unknown', undefined]));

        const [row] = liveRows();
        const mark = row.querySelector('.sv-run-phrase') as HTMLElement;

        expect(mark.textContent).toBe('phrase not named');
        expect(mark.className).toBe('sv-run-phrase sv-run-phrase-unknown');
        // THE DEFAULT THAT USED TO LIE: an unresolved key rendered "Summary".
        expect(document.body.textContent).not.toContain('Summary');
        // The unknown's tooltip names the witness that WOULD have answered (the shared vector-hash family), and it
        // names it TRUTHFULLY: three phrases mint that family now (T13/F8 — Phrase ①'s deep review, Phrase ②'s
        // review seats and Phrase ③'s prose review seats, `server/loop/work.ts:2088-2093`), so the copy may no longer
        // say “both phrases”, and the sentence still refuses to guess which one it was.
        expect(mark.getAttribute('title')).toContain('all three phrases mint');
        expect(mark.getAttribute('title')).not.toContain('both phrases');
    });

    it('distinguishes a row that carries no key at all from one whose key the server could not resolve', () => {
        renderCrew(labelled([undefined, 'unknown']));

        // The live row carries NO `phrase_key` (it came off a route that does not attribute), so its sentence is
        // the absent-key one, and the torn-down row's is the shared-family one.
        const liveMark = liveRows()[0].querySelector('.sv-run-phrase') as HTMLElement;

        expect(liveMark.textContent).toBe('phrase not named');
        expect(liveMark.getAttribute('title')).toBe(
            'this row came from a route that attributes no phrase; only the crew listing does, and the desk will not invent one (R4)'
        );

        const closedMark = (document.querySelector('.sv-crew-closed') as HTMLElement).querySelector(
            '.sv-run-phrase'
        ) as HTMLElement;

        expect(closedMark.textContent).toBe('phrase not named');
        expect(closedMark.getAttribute('title')).not.toBe(liveMark.getAttribute('title'));
    });

    // T4 (AC2) — THE MARK ON A THREAD THE AUTHOR'S OWN PHRASE OWNS. `api.ts:RunPhraseKey` is widened, so the
    // projection can answer a workspace key none of the presets mint; the panel may print THAT phrase's name,
    // read off the same catalog the rail lists, and with the catalog unread it prints the key — never one of
    // the preset words, because guessing Phrase ① is the exact default R4 retired.
    it('attributes a custom-phrase thread by its catalog title when the catalog is in the frame', () => {
        const runs = fixtureRuns().map((run, index) =>
            index === 0 ? { ...run, phrase_key: 'world-bible' } : run
        ) as ProjectedRun[];

        renderCrew(runs, { phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW] });

        const [row] = liveRows();
        const mark = row.querySelector('.sv-run-phrase') as HTMLElement;

        // No number, and no catalog title: a custom phrase is not a rung of the pipeline, and the thread row
        // carries only `phrase_key` — no instance id — so the naming rule answers with the ID (T5 / T7 C2).
        expect(mark.textContent).toBe('world-bible');
        expect(mark.className).toBe('sv-run-phrase sv-run-phrase-world-bible');
        expect(document.body.textContent).not.toContain('Summary');
    });

    it('prints the bare key for a custom thread while the catalog has not landed', () => {
        const runs = fixtureRuns().map((run, index) =>
            index === 0 ? { ...run, phrase_key: 'world-bible' } : run
        ) as ProjectedRun[];

        renderCrew(runs);

        const [row] = liveRows();
        const mark = row.querySelector('.sv-run-phrase') as HTMLElement;

        expect(mark.textContent).toBe('world-bible');
        expect(mark.getAttribute('title')).toContain('has not been read');
    });
});

// T13/F4 (2026-11-28) — THE MARK AGAINST A REAL PROSE THREAD, not a row the test dressed up.
//
// Every narrative case above takes the fixture's UNATTRIBUTED rows and overlays a `phrase_key`, which is the right
// way to ask "what does the panel print for this key" and the wrong way to ask "does the desk still print it when
// the wire sends a row shaped like the one the server writes". `story-fixtures.ts:fixtureNarrativeRuns` is the
// latter: a live prose batch thread and a torn-down one, with the loop's own claim family
// (`wi_draft_groups_<the narrative phrase row id>_<the batch vector hash>_<attempt>`, `server/loop/work.ts:2032-2054`),
// the slug the loop binds (`writer-narrative`, work.ts:2076), the prose rows the thread holds (the first witness
// `server/api/projections.ts:runPhraseKeyOf` reads) and the projection's answer on `phrase_key`. If the fixture
// drifts away from that shape, this test is where it shows.
describe('CrewPanel — the phrase mark on the fixture’s prose threads (T13/F4)', () => {
    it('renders the fixture’s live and torn-down prose threads as Phrase 3, with no invented words', () => {
        renderCrew(fixtureNarrativeRuns());

        // The panel's counts come off the rows, and the fixture pair is exactly one live thread plus one closed.
        expect(screen.getByText('1 running')).toBeTruthy();
        expect(screen.getByText('1 threads torn down — each row says why it ended (S-3)')).toBeTruthy();

        const [row] = liveRows();
        const mark = row.querySelector('.sv-run-phrase') as HTMLElement;

        // The rail's words and the rail's class, straight off `phrase_key:'narrative'`.
        expect(mark.textContent).toBe('narrative');
        expect(mark.className).toBe('sv-run-phrase sv-run-phrase-narrative');
        expect(mark.getAttribute('title')).toBe(
            'which phrase this thread belongs to, read off the group rows it holds or the phrase its claim key is keyed on (R4, V-3)'
        );
        // THE CLAIM THE MARK SITS BESIDE is the family a prose batch really mints — a made-up ref would let this
        // suite pass while the fixture spelled the wire wrong.
        expect((row.querySelector('.sv-run-work') as HTMLElement).textContent).toContain(
            'holds wi_draft_groups_phrase_narrative_1_c3d5a97e6b281f40_1'
        );
        // S-6: the fixture's live thread started `ago(4)` against the frozen `NOW`, so the row says 4m 00s.
        expect((row.querySelector('.sv-run-elapsed') as HTMLElement).textContent).toBe('4m 00s');
        expect(within(row).getByText('2,140 tokens (informational — E-0)')).toBeTruthy();
        // `writer-narrative` is the wire's template slug and this Story assigns no template with that id or name, so
        // the row prints the ref it carries: a template lookup that legitimately misses, not a crew title invented here.
        expect(within(row).getByText('writer-narrative')).toBeTruthy();
        expect(row.querySelector('.sv-run-done')).toBeNull();
        // A NAMED thread, live or closed: neither row of this fixture falls through to the honest fallback.
        const closed = document.querySelector('.sv-crew-closed') as HTMLElement;
        const closedMark = closed.querySelector('.sv-run-phrase') as HTMLElement;

        // T5-C2 — same rule, closed row: `narrative`, the phrase key, as above.
        expect(closedMark.textContent).toBe('narrative');
        expect(closedMark.className).toBe('sv-run-phrase sv-run-phrase-narrative');
        // The closed row measures to `ended_at`, and the fixture's two threads are 4m apart on the clock.
        expect((closed.querySelector('.sv-run-elapsed') as HTMLElement).textContent).toBe('4m 00s');
        expect(document.body.textContent).not.toContain('phrase not named');
    });
});
