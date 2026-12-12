import { TourController } from '../../core/tour/TourController.js';

/**
 * Az első indításos bemutató lépései. A `target` CSS-szelektor; ha az elem
 * nincs a lapon (pl. egyetlen ticker esetén nincs választó), a lépés kimarad.
 * Cél nélküli lépés a képernyő közepén jelenik meg.
 */
export const TOUR_STEPS = Object.freeze([
  {
    id: 'welcome',
    target: null,
    title: 'Üdv a QuantiMate-ben',
    text: 'Egy rövid körút a felületen — kb. fél perc. Bármikor kihagyhatod (Esc), és később a parancspalettából újraindíthatod.',
  },
  {
    id: 'navigation',
    target: '.qm-app__nav',
    title: 'Oldalak',
    text: 'Felül a mindennapi eszközök, a KUTATÁS csoportban a modell mélyebb rétegei. Oldalváltáskor a kamera a háttérben az oldal fürtjéhez repül.',
  },
  {
    id: 'headline',
    target: '.qm-brief-hero',
    title: 'A nap főmondata',
    text: 'Mekkora mozgásra számíthatsz, köznyelven — tartományról és kockázatról, irányjóslat nélkül. A „Napi mozi” filmszerűen végigvezet rajta.',
  },
  {
    id: 'ticker',
    target: '.qm-app__ticker',
    title: 'Részvény választása',
    text: 'Váltáskor minden adat erre a tickerre frissül, és a háttér csillagképe is átrendeződik a ticker saját színeiben.',
  },
  {
    id: 'mode',
    target: '.qm-app__mode',
    title: 'Kezdő vagy haladó nézet',
    text: 'Kezdő módban magyarázatokat kapsz, haladóban minden statisztikai részletet látsz.',
  },
  {
    id: 'visual',
    target: '.qm-visual__toggle',
    title: 'Látványszint',
    text: 'A grafika a gépedhez igazodik (AUTO). Itt kézzel is választhatsz: ULTRA, NORMÁL vagy TAKARÉKOS.',
  },
  {
    id: 'palette',
    target: '.qm-palette-hint',
    title: 'Parancspaletta',
    text: 'Ctrl+K (vagy „/”) bárhonnan: ugrás oldalra, ticker-váltás, beállítások — gépelve.',
  },
  {
    id: 'background',
    target: null,
    title: 'Az élő háttér',
    text: 'A háttér a piac hangulatát követi: turbulens piacon nyugtalanabb, és ha egy riasztás valós jelet ad, lökéshullám fut végig rajta. Jó elemzést!',
  },
]);

const targetExists = (step) => !step.target || (typeof document !== 'undefined' && document.querySelector(step.target) !== null);

/** Az alkalmazás egyetlen bemutató-példánya (a paletta is ezt indítja újra). */
export const firstRunTour = new TourController(TOUR_STEPS, { isAvailable: targetExists });
