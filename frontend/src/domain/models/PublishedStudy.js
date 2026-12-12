/**
 * A közzétett kutatási futás (kalibráció, modellválasztás) adatai. A futás egyetlen
 * részvényre készült — más tickerre az eredményei NEM vihetők át.
 */
export const PUBLISHED_STUDY = Object.freeze({ run: 'test2', ticker: 'NVDA', version: 'V8.5' });

/** Vonatkozik-e a közzétett tanulmány erre a tickerre. */
export function hasPublishedStudy(ticker) {
  return String(ticker ?? '').toUpperCase() === PUBLISHED_STUDY.ticker;
}
