/**
 * Felolvasó (Adapter a böngésző `speechSynthesis` API-ja fölött): magyar
 * hangot keres, és rövid szöveget olvas fel. Beszédszintézis nélküli
 * környezetben csendben nem tesz semmit.
 */
export class SpeechAnnouncer {
  #synth;
  #Utterance;
  #lang;

  /**
   * @param {{ synth?: SpeechSynthesis|null, Utterance?: typeof SpeechSynthesisUtterance|null, lang?: string }} [options]
   */
  constructor({
    synth = globalThis.speechSynthesis ?? null,
    Utterance = globalThis.SpeechSynthesisUtterance ?? null,
    lang = 'hu-HU',
  } = {}) {
    this.#synth = synth;
    this.#Utterance = Utterance;
    this.#lang = lang;
  }

  get supported() {
    return Boolean(this.#synth && this.#Utterance);
  }

  /** A nyelvhez illő hang (először a pontos, aztán az azonos nyelvű), ha van ilyen telepítve. */
  voice() {
    if (!this.supported) return null;
    const voices = this.#synth.getVoices?.() ?? [];
    const base = this.#lang.split('-')[0].toLowerCase();
    const normalized = (voice) => String(voice.lang ?? '').replace('_', '-').toLowerCase();
    return (
      voices.find((voice) => normalized(voice) === this.#lang.toLowerCase()) ??
      voices.find((voice) => normalized(voice).split('-')[0] === base) ??
      null
    );
  }

  /**
   * Szöveg felolvasása a sor végére.
   * @param {string} text
   * @param {{ volume?: number }} [options]
   * @returns {boolean} elindult-e
   */
  speak(text, { volume = 1 } = {}) {
    const clean = String(text ?? '').trim();
    if (!this.supported || !clean) return false;
    const utterance = new this.#Utterance(clean);
    utterance.lang = this.#lang;
    utterance.volume = Math.min(1, Math.max(0, volume));
    utterance.rate = 1;
    const voice = this.voice();
    if (voice) utterance.voice = voice;
    this.#synth.speak(utterance);
    return true;
  }

  /** A folyamatban lévő és a sorban álló felolvasások elhallgattatása. */
  cancel() {
    if (this.supported) this.#synth.cancel();
  }
}
