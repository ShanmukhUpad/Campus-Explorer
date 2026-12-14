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
export const GRASS = [0x9fd07f, 0x86b766, 0xb9b471, 0xeef1f4]; // fresh, deep, straw, snow
export const BASE  = [0xe0dbcf, 0xe0dbcf, 0xe3d8c4, 0xf2f4f7]; // the site's bare ground; snow-covered in winter
