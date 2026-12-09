/**
 * VoiceManager
 *
 * Casts DIFFERENT natural voices for each character (Mother, The Void King,
 * Hero, Villager, Narrator) instead of reusing a single voice, keeps pitch
 * within natural non-robotic bounds, and breaks lines at dramatic pauses
 * (ellipses, dashes, commas) so dialogue feels acted rather than read.
 */

const CHARACTER_CAST_CONFIG = {
  Mother: {
    preferFemale: true,
    pitch: 1.02,
    rate: 0.93,
    nameHints: [/aria/i, /jenny/i, /sonia/i, /hazel/i, /uk english female/i, /samantha/i, /zira/i],
  },
  'The Void King': {
    preferFemale: false,
    pitch: 0.8,
    rate: 0.86,
    nameHints: [/guy/i, /christopher/i, /uk english male/i, /george/i, /daniel/i, /david/i],
  },
  Hero: {
    preferFemale: false,
    pitch: 1.0,
    rate: 0.98,
    nameHints: [/ryan/i, /andrew/i, /us english/i, /mark/i, /brian/i],
  },
  Villager: {
    preferFemale: false,
    pitch: 1.03,
    rate: 1.05,
    nameHints: [/brian/i, /mark/i, /david/i, /us english/i],
  },
  Narrator: {
    preferFemale: false,
    pitch: 0.93,
    rate: 0.94,
    nameHints: [/uk english male/i, /george/i, /daniel/i, /andrew/i, /guy/i, /david/i],
  },
};

export class VoiceManager {
  /**
   * @param {import('./AudioManager.js').AudioManager} audioManager
   */
  constructor(audioManager) {
    this.audioManager = audioManager;
    this.enabled = true;
    this.voices = [];
    this._castMap = new Map();
    this._supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this._lastSpokenKey = '';
    this._phraseTimer = null;
    this._activeSequenceId = 0;

    if (this._supported) {
      this._loadVoices();
      window.speechSynthesis.onvoiceschanged = () => this._loadVoices();
    }
  }

  _loadVoices() {
    if (!this._supported) return;
    this.voices = window.speechSynthesis.getVoices() || [];
    this._buildDistinctCast();
  }

  _baseQualityScore(voice) {
    const name = (voice.name || '').toLowerCase();
    const lang = (voice.lang || '').toLowerCase();
    let score = 0;
    if (lang.startsWith('en')) score += 30;
    if (/natural|neural|online/i.test(name)) score += 80;
    if (/google/i.test(name)) score += 65;
    if (/aria|jenny|sonia|libby|guy|ryan|andrew|brian|george|daniel|hazel/i.test(name)) {
      score += 20;
    }
    return score;
  }

  _isFemaleName(name) {
    return /female|aria|jenny|sonia|libby|ava|emma|samantha|victoria|karen|zira|hazel/i.test(name);
  }

  _isMaleName(name) {
    return /male|guy|ryan|andrew|brian|christopher|george|daniel|david|mark/i.test(name);
  }

  /**
   * Assigns distinct voices across characters so Mother, Void King, Hero,
   * Villager, and Narrator sound noticeably different whenever multiple voices exist.
   */
  _buildDistinctCast() {
    this._castMap.clear();
    if (!this.voices || this.voices.length === 0) return;

    const enVoices = this.voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    const pool = (enVoices.length > 0 ? enVoices : this.voices).slice();
    pool.sort((a, b) => this._baseQualityScore(b) - this._baseQualityScore(a));

    const usedNames = new Set();
    const castOrder = ['Mother', 'The Void King', 'Hero', 'Narrator', 'Villager'];

    for (const role of castOrder) {
      const cfg = CHARACTER_CAST_CONFIG[role];
      let best = null;
      let bestScore = -9999;

      for (const v of pool) {
        const vName = v.name || '';
        let score = this._baseQualityScore(v);

        if (cfg.preferFemale && this._isFemaleName(vName)) score += 45;
        if (!cfg.preferFemale && this._isMaleName(vName)) score += 45;
        if (cfg.preferFemale && this._isMaleName(vName)) score -= 35;
        if (!cfg.preferFemale && this._isFemaleName(vName)) score -= 25;

        for (let h = 0; h < cfg.nameHints.length; h++) {
          if (cfg.nameHints[h].test(vName)) {
            score += 32 - h * 3;
            break;
          }
        }

        // Strongly prefer assigning a voice not already taken by another character
        if (!usedNames.has(vName)) {
          score += 55;
        }

        if (score > bestScore) {
          bestScore = score;
          best = v;
        }
      }

      if (best) {
        this._castMap.set(role, best);
        usedNames.add(best.name || '');
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stop();
    }
  }

  speakOnce(key, speaker, text) {
    if (key === this._lastSpokenKey) return;
    this._lastSpokenKey = key;
    this.speak(speaker, text);
  }

  resetLineCache() {
    this._lastSpokenKey = '';
  }

  /**
   * Splits dialogue into natural acted phrases on dramatic pauses ("...", "—", ".")
   * so delivery feels human rather than monotonic.
   */
  _splitPhrases(text) {
    const clean = text.replace(/^"|"$/g, '').trim();
    if (!clean) return [];

    const parts = clean
      .split(/(?<=\.\.\.|—|[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    return parts.length > 0 ? parts : [clean];
  }

  speak(speaker, text) {
    if (!this.enabled || this.audioManager.muted || !text) return;
    if (!this._supported || speaker === 'Title') return;

    const phrases = this._splitPhrases(text);
    if (phrases.length === 0) return;

    if (this.voices.length === 0) {
      this._loadVoices();
    }

    this._cancelSpeechOnly();
    const seqId = ++this._activeSequenceId;
    const cfg = CHARACTER_CAST_CONFIG[speaker] || CHARACTER_CAST_CONFIG.Narrator;
    const assignedVoice = this._castMap.get(speaker) || null;

    // Subtle atmospheric character voice cue behind key dramatic speakers
    if (speaker === 'The Void King') {
      this.audioManager.playVoidVoiceResonance?.();
    } else if (speaker === 'Mother') {
      this.audioManager.playWarmVoiceHalo?.();
    }

    const speakNext = (idx) => {
      if (seqId !== this._activeSequenceId || idx >= phrases.length) {
        this.audioManager.setMusicDucked(false);
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(phrases[idx]);
        if (assignedVoice) {
          utterance.voice = assignedVoice;
          const isNatural = /natural|neural|online|google/i.test(assignedVoice.name || '');
          // Keep pitch close to natural human formants on neural voices
          utterance.pitch = isNatural ? 0.94 + (cfg.pitch - 0.94) * 0.55 : cfg.pitch;
        } else {
          utterance.pitch = cfg.pitch;
        }
        utterance.rate = cfg.rate;
        utterance.volume = 1.0;

        utterance.onstart = () => {
          this.audioManager.setMusicDucked(true);
        };
        utterance.onend = () => {
          if (seqId !== this._activeSequenceId) return;
          if (idx + 1 < phrases.length) {
            const pauseMs = phrases[idx].endsWith('...') ? 320 : 170;
            this._phraseTimer = setTimeout(() => speakNext(idx + 1), pauseMs);
          } else {
            this.audioManager.setMusicDucked(false);
          }
        };
        utterance.onerror = () => {
          this.audioManager.setMusicDucked(false);
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        this.audioManager.setMusicDucked(false);
      }
    };

    speakNext(0);
  }

  _cancelSpeechOnly() {
    this._activeSequenceId += 1;
    if (this._phraseTimer) {
      clearTimeout(this._phraseTimer);
      this._phraseTimer = null;
    }
    if (this._supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  stop() {
    this._lastSpokenKey = '';
    this._cancelSpeechOnly();
    this.audioManager.setMusicDucked(false);
  }

  dispose() {
    this.stop();
  }
}
