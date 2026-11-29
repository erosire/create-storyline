/**
 * S2 (2026-11-29) — the rail queries a TEST needs once the rail became a TREE of phrase instances.
 *
 * WHY THESE LIVE IN `testing/` AND NOT IN EACH FILE. U2 replaced the fixed `Phrase 1 / 2 / 3` rail with one row per
 * phrase INSTANCE (`Summary 1`, `Plotlines 3`), which broke two habits every rail test used to rely on:
 *
 *   1. **A role query on the words.** A row is named `Summary 1`, and the row's own spawn button is named
 *      "start a phrase from Summary 1" — so `getByRole('button', { name: /Summary/ })` is two elements, and the
 *      message Testing Library prints says nothing about which habit moved. The row's NAME NODE
 *      (`.outline-name`) is the one place the label is printed alone, so that is what these helpers match on.
 *   2. **A child list addressed by kind.** The children `<ul>` used to be `#outline-children-<key>`, which was
 *      unique only while a kind had one row. Three Plotlines instances would render three identical ids, so the
 *      list is addressed by the header's `aria-controls` — the IDREF the rail already maintains, and the one that
 *      cannot drift from the row it names.
 *
 * Both helpers take the rail ELEMENT rather than a container query: every caller already holds
 * `screen.getByTestId('story-outline')`, and scoping to it keeps a pane's own rows out of the result.
 */

/** The rail element every helper below expects: `screen.getByTestId('story-outline')`. */
type Rail = HTMLElement;

/** One phrase row's own label, read off the node that prints the label and nothing else. */
const rowLabel = (row: Element): string => row.querySelector('.outline-name')?.textContent ?? '';

/**
 * The rail row whose label is EXACTLY `label` ("Summary 1", "Plotlines 3", or a kind row's "Narrative").
 *
 * Exact, not substring: `Plotlines 1` and `Plotlines 12` are different rows, and a rail that quietly printed the
 * wrong instance is the failure this file exists to catch. Throws with the labels it DID see, because "row 4 is
 * undefined" tells the next reader nothing about a renamed row.
 */
export function railPhraseRow(rail: Rail, label: string): HTMLElement {
    const rows = Array.from(rail.querySelectorAll<HTMLElement>('.outline-item--phrase'));
    const match = rows.find((row) => rowLabel(row) === label);

    if (match !== undefined) return match;

    throw new Error(
        `no rail row named "${label}" — the rail has: ${rows.map((row) => `"${rowLabel(row)}"`).join(', ') || '(none)'}`
    );
}

/** The rows UNDER one phrase row (its Seed, its groups, its entries), in the order the rail paints them. */
export function railChildRows(rail: Rail, label: string): HTMLElement[] {
    const row = railPhraseRow(rail, label);
    // `aria-controls` rides the header ONLY while the list is in the DOM (a folded or childless phrase has no
    // IDREF), so its absence is the honest "this row lists nothing right now" — never a guess at another row's list.
    const listId = row.getAttribute('aria-controls');

    if (listId === null) return [];

    return Array.from(rail.querySelectorAll<HTMLElement>(`#${listId} button.outline-child`));
}

/** The labels of every rail row, top to bottom — the rail's shape in one line. */
export function railRowLabels(rail: Rail): string[] {
    return Array.from(rail.querySelectorAll<HTMLElement>('.outline-item--phrase')).map(rowLabel);
}

/** The rail row's nesting depth, as the rail drew it: 0 for a root, 1 for a phrase seeded from it. */
export function railRowDepth(rail: Rail, label: string): string | null {
    return railPhraseRow(rail, label).closest('.outline-phase')?.getAttribute('data-depth') ?? null;
}
