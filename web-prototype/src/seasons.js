// The four seasons: which one it is, and the colors our own model uses for it.
// The season follows the date in the Shadow study panel ("Auto"), or can be picked by hand.
// The Realistic photo tiles get their seasonal look from the Storybook paint filter instead (see style.js).

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

/** Meteorological seasons (northern hemisphere): Mar-May spring, Jun-Aug summer, Sep-Nov autumn, Dec-Feb winter. */
export function seasonFromDate(date) {
  const m = date.getUTCMonth();
  return m >= 2 && m <= 4 ? 0 : m >= 5 && m <= 7 ? 1 : m >= 8 && m <= 10 ? 2 : 3;
}

// Ground colors per season [spring, summer, autumn, winter].
export const GRASS = [0x86a556, 0x76904a, 0x929853, 0xdfe4ea]; // fresh, deep, yellowing, snow
export const BASE  = [0xb9b5ab, 0xb9b5ab, 0xbab1a1, 0xd5d8dc]; // the site's bare ground; snow-covered in winter
