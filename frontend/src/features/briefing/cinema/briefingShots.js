import { narrateBriefing } from '../../../domain/policies/BriefingNarrative.js';

/** Melyik háttér-fürthöz repül a kamera az adott témájú mondatnál. */
export const TOPIC_CLUSTERS = Object.freeze({
  headline: 'forecast',
  range: 'forecast',
  regime: 'regimes',
  earnings: 'data',
  model: 'explain',
  disclaimer: 'ledger',
});

/** Olvasási idő: rövid mondatnál is legalább 2,6 s, hosszúnál legfeljebb 7 s. */
export function holdFor(text) {
  return Math.min(7, Math.max(2.6, 1.4 + text.length * 0.04));
}

/**
 * A napi összefoglalóból a „mozi” jelenetei: a főmondat, majd minden mondat a
 * témájához illő fürtnél. A szöveg ugyanaz, mint az oldalon — semmi új állítás.
 * @param {import('../../../domain/models/MarketBriefing.js').MarketBriefing} briefing
 */
export function briefingShots(briefing) {
  const { headline, sentences } = narrateBriefing(briefing);
  return [
    { cluster: TOPIC_CLUSTERS.headline, caption: headline, tone: 'none', topic: 'headline', hold: holdFor(headline) },
    ...sentences.map((sentence) => ({
      cluster: TOPIC_CLUSTERS[sentence.topic] ?? 'forecast',
      caption: sentence.text,
      tone: sentence.tone,
      topic: sentence.topic,
      hold: holdFor(sentence.text),
    })),
  ];
}
