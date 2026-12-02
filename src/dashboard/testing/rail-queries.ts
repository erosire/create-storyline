/**
 * S2 (2026-11-29) — the rail queries a TEST needs once the rail became a TREE of phrase instances.
 *
 * WHY THESE LIVE IN `testing/` AND NOT IN EACH FILE. U2 replaced the fixed `Phrase 1 / 2 / 3` rail with one row per
 * phrase INSTANCE (`Summary 1`, `Plotlines 3`), which broke two habits every rail test used to rely on:
 *
 *   1. **A role query on the words.** A row is named `Summary 1`, and a role query on the words can match more than
 *      one element — the row and a descendant that repeats the name. The row's NAME NODE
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

/**
 * B4 (2026-12-02) — WHICH KIND SECTION a row sits in, read off the enclosing `.outline-kind` group's test id:
 * `outline-kind-summary`, `outline-kind-plotlines`, `outline-kind-narrative`.
 *
 * The old helper read a `data-depth` the flat rail no longer paints. Nesting was the S2 model; B4's rail is flat and
 * grouped by kind, so "where is this row?" is a section question, not a depth number. A row outside any group
 * answers `null` — which is what a test should assert for a heading or a knowledge row.
 */
export function railRowGroup(rail: Rail, label: string): string | null {
    const button = railPhraseRow(rail, label);
    // `railPhraseRow` answers the row's BUTTON; the `<li>` that sits in the rail's `<ol>` is the sibling the group
    // question is about. The group itself is the nearest kind heading: the rail's `<ol>` may only hold `<li>`
    // children, so the heading is its own `<li>` and its rows follow it rather than nesting inside it.
    // `closest` still answers first for any future markup that nests rows, so both shapes read the same way.
    const row = button.closest('li.outline-phase') ?? button;
    const nested = row.closest('.outline-kind');

    if (nested !== null) return nested.getAttribute('data-testid') ?? null;

    let sibling: Element | null = row;

    while ((sibling = sibling.previousElementSibling) !== null) {
        if (sibling.classList.contains('outline-kind')) return sibling.getAttribute('data-testid') ?? null;
    }

    return null;
}

/** The kind sections the rail paints, top to bottom (`outline-kind-summary`, …). */
export function railKindGroups(rail: Rail): string[] {
    return Array.from(rail.querySelectorAll<HTMLElement>('.outline-kind')).map(
        (group) => group.getAttribute('data-testid') ?? ''
    );
}
