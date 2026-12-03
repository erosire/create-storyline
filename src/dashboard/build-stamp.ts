// The build identity printed under the Storyline wordmark, e.g. "12.03.183045".
//
// WHY THIS IS COMPUTED AT BUILD TIME (vite.config.ts), NOT HERE: the stamp
// names the artifact that was produced, so it must be the moment the build ran.
// A `new Date()` in the browser would print the visitor's clock instead.
//
// This module stays pure so the format is testable with a pinned timestamp
// instead of freezing the clock.

/**
 * Month, day, hour, minute and second (MM.DD.HHMMSS) of the machine running
 * the build: 2026-12-03 18:30:45 -> "12.03.183045".
 */
export const formatBuildStamp = (date: Date): string => {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    const second = String(date.getSeconds()).padStart(2, '0');
    return `${month}.${day}.${hour}${minute}${second}`;
};
