/**
 * A napi összefoglaló számaiból köznyelvi magyar mondatok (tiszta JS).
 * Irányt nem állít: a modell a közzétett tesztekben az ár irányát nem
 * jósolta jobban a naiv referenciánál, ezért csak tartományról és
 * kockázatról beszél.
 */

const usd = (value) => `${value.toFixed(2)} $`;
const pct = (value) => `${Math.round(value * 100)} %`;

function activityPhrase(ratio) {
  if (!(ratio > 0)) return 'szokásos mértékben';
  if (ratio >= 1.5) return 'az átlagosnál jóval mozgalmasabban';
  if (ratio >= 1.15) return 'az átlagosnál mozgalmasabban';
  if (ratio <= 0.75) return 'az átlagosnál csendesebben';
  return 'nagyjából a szokásos mértékben';
}

/**
 * @param {import('../models/MarketBriefing.js').MarketBriefing} briefing
 * @returns {{ headline: string, sentences: { tone: string, text: string }[] }}
 */
export function narrateBriefing(briefing) {
  const sentences = [];
  const week = briefing.horizon(5) ?? briefing.horizons[0];
  const ratio = briefing.volatility?.vsTypical;

  const headline = week
    ? `${briefing.ticker} a következő ${week.horizon} napban várhatóan ${activityPhrase(ratio)} mozog; 90 % eséllyel a ${usd(week.lower90)} – ${usd(week.upper90)} sávban marad.`
    : `${briefing.ticker}: friss tartomány-becslés nem érhető el.`;

  const tomorrow = briefing.horizon(1);
  if (tomorrow) {
    sentences.push({
      tone: 'none',
      text: `Holnapra a valószínű (50 %-os) tartomány ${usd(tomorrow.lower50)} – ${usd(tomorrow.upper50)}.`,
    });
  }
  const regime = briefing.regimeInfo;
  if (regime) {
    const sure = briefing.regime.probability ? ` (${pct(briefing.regime.probability)} valószínűséggel)` : '';
    sentences.push({
      tone: regime.tone,
      text:
        briefing.regime.state === 'turbulent'
          ? `A piac turbulens szakaszban van${sure} — érdemes a szokásosnál kisebb pozícióval kereskedni.`
          : `A piaci rezsim ${regime.label.toLowerCase()}${sure}.`,
    });
  }
  const earnings = briefing.nextEarnings;
  if (earnings) {
    sentences.push({
      tone: earnings.daysUntil <= 7 ? 'watch' : 'none',
      text:
        earnings.daysUntil <= 7
          ? `${earnings.daysUntil} nap múlva gyorsjelentés jön (${earnings.date}) — körülötte a kilengés a szokásosnál jóval nagyobb lehet.`
          : `A következő gyorsjelentés ${earnings.date}-én lesz.`,
    });
  }
  sentences.push({
    tone: 'none',
    text: 'Az összefoglaló kockázatot és tartományt becsül, irányt nem: a közzétett tesztekben a modell az ár irányát nem jósolta jobban a „holnap is annyi lesz” becslésnél.',
  });
  return { headline, sentences };
}
