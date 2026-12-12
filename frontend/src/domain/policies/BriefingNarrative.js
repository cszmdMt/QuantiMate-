/**
 * A napi összefoglaló számaiból köznyelvi magyar mondatok (tiszta JS).
 * Irányt nem állít: a modell a közzétett tesztekben az ár irányát nem
 * jósolta jobban a naiv referenciánál, ezért csak tartományról és
 * kockázatról beszél.
 */

/** @typedef {'range'|'regime'|'earnings'|'model'|'disclaimer'} NarrativeTopic */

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
 * @returns {{ headline: string, sentences: { tone: string, topic: NarrativeTopic, text: string }[] }}
 *   a `topic` a mondat témája ('range' | 'regime' | 'earnings' | 'model' | 'disclaimer')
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
      topic: 'range',
      text: `Holnapra a valószínű (50 %-os) tartomány ${usd(tomorrow.lower50)} – ${usd(tomorrow.upper50)}.`,
    });
  }
  const regime = briefing.regimeInfo;
  if (regime) {
    const sure = briefing.regime.probability ? ` (${pct(briefing.regime.probability)} valószínűséggel)` : '';
    const name = briefing.regime.label ? `„${briefing.regime.label}”` : regime.label.toLowerCase();
    sentences.push({
      tone: regime.tone,
      topic: 'regime',
      text:
        briefing.regime.state === 'turbulent'
          ? `A piac turbulens szakaszban van${sure} — érdemes a szokásosnál kisebb pozícióval kereskedni.`
          : `A piaci rezsim most ${name}${sure} — ez a hozamok és az ingadozás múltbeli mintájából képzett statisztikai csoport, nem irányjóslat.`,
    });
  }
  const earnings = briefing.nextEarnings;
  if (earnings) {
    const estimated = earnings.source === 'estimate';
    const when = estimated ? `becslés szerint ${earnings.date} körül` : earnings.date;
    sentences.push({
      tone: earnings.daysUntil <= 7 ? 'watch' : 'none',
      topic: 'earnings',
      text:
        earnings.daysUntil <= 7
          ? `Kb. ${earnings.daysUntil} nap múlva gyorsjelentés jön (${when}) — körülötte a kilengés a szokásosnál jóval nagyobb lehet.`
          : `A következő gyorsjelentés ${when} várható${estimated ? ' (a korábbi negyedéves ütemből; a pontos dátum még nincs kiírva)' : ''}.`,
    });
  }
  const model = briefing.volatility?.model;
  if (model && Number.isFinite(model.sigma)) {
    const ewma = briefing.volatility.daily;
    let validation = '';
    if (model.validation?.model && model.validation?.ewma) {
      const gain = 1 - model.validation.model / model.validation.ewma;
      validation =
        gain > 0
          ? ` A tanítás utáni validációs szakaszon a vesztesége kb. ${Math.round(gain * 100)} %-kal kisebb volt az egyszerű EWMA-énál — élő bizonyíték még nincs.`
          : ' A validációs szakaszon nem volt jobb az egyszerű EWMA-nál.';
    }
    sentences.push({
      tone: 'none',
      topic: 'model',
      text: `A LightGBM-modell holnapra kb. ${(model.sigma * 100).toFixed(1)} % napi ingadozást vár (az EWMA-becslés: ${(ewma * 100).toFixed(1)} %).${validation}`,
    });
  }
  sentences.push({
    tone: 'none',
    topic: 'disclaimer',
    text: 'Az összefoglaló kockázatot és tartományt becsül, irányt nem: a közzétett tesztekben a modell az ár irányát nem jósolta jobban a „holnap is annyi lesz” becslésnél.',
  });
  return { headline, sentences };
}
