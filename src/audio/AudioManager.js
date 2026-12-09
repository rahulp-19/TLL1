/**
 * AudioManager
 *
 * Original real-time Web Audio API synthesizer & adaptive soundscape engine:
 * - 4 adaptive musical moods: 'menu' | 'peaceful' | 'storm' | 'explore'
 * - Rich layered background soundscapes: wind, rain, forest brook, fire crackle,
 *   songbirds, Void Portal resonance hum, thunder cracks, and title swells
 * - Procedural gameplay SFX: grass footsteps, jump/land, shockwave, discovery chime
 */

const MOOD_SCORES = {
  menu: {
    tempoMs: 680,
    chords: [
      [146.83, 220.0, 261.63, 329.63],
      [116.54, 174.61, 220.0, 293.66],
      [196.0, 233.08, 293.66, 349.23],
      [110.0, 164.81, 220.0, 261.63],
    ],
    arpWave: 'sine',
    padFilterHz: 750,
    melodyGain: 0.08,
  },
  peaceful: {
    tempoMs: 500,
    chords: [
      [174.61, 220.0, 261.63, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [116.54, 174.61, 220.0, 293.66],
    ],
    arpWave: 'triangle',
    padFilterHz: 1200,
    melodyGain: 0.1,
  },
  storm: {
    tempoMs: 380,
    chords: [
      [138.59, 164.81, 207.65, 246.94],
      [110.0, 164.81, 207.65, 277.18],
      [185.0, 220.0, 277.18, 329.63],
      [103.83, 155.56, 207.65, 246.94],
    ],
    arpWave: 'sawtooth',
    padFilterHz: 540,
    melodyGain: 0.075,
  },
  explore: {
    tempoMs: 590,
    chords: [
      [164.81, 246.94, 293.66, 392.0],
      [130.81, 196.0, 246.94, 329.63],
      [146.83, 220.0, 293.66, 369.99],
      [123.47, 185.0, 220.0, 293.66],
    ],
    arpWave: 'sine',
    padFilterHz: 940,
    melodyGain: 0.095,
  },
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.muted = false;
    this.currentMood = 'menu';

    this.masterGain = null;
    this.musicBus = null;
    this.musicDuckGain = null;
    this.ambienceBus = null;
    this.sfxBus = null;

    this._noiseBuffer = null;
    this._rainGain = null;
    this._windGain = null;
    this._brookGain = null;
    this._fireGain = null;
    this._fireActive = false;
    this._voidHumGain = null;

    this._stepTimer = null;
    this._chordIdx = 0;
    this._arpStep = 0;
    this._activePadOscs = [];
    this._padFilter = null;
    this._padGain = null;

    this._bindUnlockEvents();
  }

  _bindUnlockEvents() {
    this._onFirstGesture = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', this._onFirstGesture, { passive: true });
    window.addEventListener('keydown', this._onFirstGesture, { passive: true });
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this._setupGraph();
      this._startMusicLoop();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    return true;
  }

  _setupGraph() {
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.74;
    this.masterGain.connect(ctx.destination);

    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = 1.0;
    this.musicDuckGain.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.62;
    this.musicBus.connect(this.musicDuckGain);

    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.28;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.28;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1400;
    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(this.musicBus);
    this._reverbSend = delay;

    this._padFilter = ctx.createBiquadFilter();
    this._padFilter.type = 'lowpass';
    this._padFilter.frequency.value = 800;
    this._padGain = ctx.createGain();
    this._padGain.gain.value = 0.11;
    this._padFilter.connect(this._padGain);
    this._padGain.connect(this.musicBus);

    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = 0.56;
    this.ambienceBus.connect(this.masterGain);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.88;
    this.sfxBus.connect(this.masterGain);

    this._createNoiseBuffer();
    this._setupAmbienceBeds();
  }

  _createNoiseBuffer() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.06 * white) / 1.06;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    this._noiseBuffer = buffer;
  }

  _setupAmbienceBeds() {
    const ctx = this.ctx;
    if (!this._noiseBuffer) return;

    // 1. Wind bed with slow LFO modulation
    const windSource = ctx.createBufferSource();
    windSource.buffer = this._noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 360;
    windFilter.Q.value = 1.4;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.14;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 140;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    this._windGain = ctx.createGain();
    this._windGain.gain.value = 0.06;
    windSource.connect(windFilter);
    windFilter.connect(this._windGain);
    this._windGain.connect(this.ambienceBus);
    windSource.start();

    // 2. Rain bed (filtered crisp droplets + wash)
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = this._noiseBuffer;
    rainSource.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2400;
    rainFilter.Q.value = 0.7;
    this._rainGain = ctx.createGain();
    this._rainGain.gain.value = 0.0;
    rainSource.connect(rainFilter);
    rainFilter.connect(this._rainGain);
    this._rainGain.connect(this.ambienceBus);
    rainSource.start();

    // 3. Gentle forest brook / stream trickle (active in peaceful Scene 1)
    const brookSource = ctx.createBufferSource();
    brookSource.buffer = this._noiseBuffer;
    brookSource.loop = true;
    const brookFilter = ctx.createBiquadFilter();
    brookFilter.type = 'bandpass';
    brookFilter.frequency.value = 1350;
    brookFilter.Q.value = 2.2;
    this._brookGain = ctx.createGain();
    this._brookGain.gain.value = 0.0;
    brookSource.connect(brookFilter);
    brookFilter.connect(this._brookGain);
    this._brookGain.connect(this.ambienceBus);
    brookSource.start();

    // 4. Fire roar bed (for village burning in Scenes 2 & 3)
    const fireSource = ctx.createBufferSource();
    fireSource.buffer = this._noiseBuffer;
    fireSource.loop = true;
    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 420;
    this._fireGain = ctx.createGain();
    this._fireGain.gain.value = 0.0;
    fireSource.connect(fireFilter);
    fireFilter.connect(this._fireGain);
    this._fireGain.connect(this.ambienceBus);
    fireSource.start();

    // 5. Eerie Void Portal Resonance Hum
    const humOsc1 = ctx.createOscillator();
    const humOsc2 = ctx.createOscillator();
    humOsc1.type = 'sawtooth';
    humOsc2.type = 'triangle';
    humOsc1.frequency.value = 55;
    humOsc2.frequency.value = 82.41;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 180;
    this._voidHumGain = ctx.createGain();
    this._voidHumGain.gain.value = 0.0;
    humOsc1.connect(humFilter);
    humOsc2.connect(humFilter);
    humFilter.connect(this._voidHumGain);
    this._voidHumGain.connect(this.ambienceBus);
    humOsc1.start();
    humOsc2.start();
  }

  setMood(mood) {
    if (!MOOD_SCORES[mood] || mood === this.currentMood) return;
    this.currentMood = mood;
    this._arpStep = 0;

    if (this.ctx) {
      const score = MOOD_SCORES[mood];
      const now = this.ctx.currentTime;
      if (this._padFilter) {
        this._padFilter.frequency.setTargetAtTime(score.padFilterHz, now, 0.8);
      }
      this._triggerChordPad(score.chords[this._chordIdx % score.chords.length]);
      this._restartTimer();
    }
  }

  setWeatherAmbience({ rain = 0, wind = 0.06, brook = 0, fire = 0, voidHum = 0 } = {}) {
    this._fireActive = fire > 0.02;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this._rainGain) this._rainGain.gain.setTargetAtTime(Math.min(0.5, rain), now, 0.5);
    if (this._windGain) this._windGain.gain.setTargetAtTime(Math.min(0.4, wind), now, 0.5);
    if (this._brookGain) this._brookGain.gain.setTargetAtTime(Math.min(0.25, brook), now, 0.5);
    if (this._fireGain) this._fireGain.gain.setTargetAtTime(Math.min(0.35, fire), now, 0.4);
    if (this._voidHumGain) this._voidHumGain.gain.setTargetAtTime(Math.min(0.25, voidHum), now, 0.5);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.74, this.ctx.currentTime, 0.08);
    }
  }

  setMusicDucked(ducked) {
    if (!this.ctx || !this.musicDuckGain) return;
    this.musicDuckGain.gain.setTargetAtTime(ducked ? 0.24 : 1.0, this.ctx.currentTime, 0.2);
  }

  _startMusicLoop() {
    const score = MOOD_SCORES[this.currentMood];
    this._triggerChordPad(score.chords[0]);
    this._restartTimer();
  }

  _restartTimer() {
    if (this._stepTimer) clearInterval(this._stepTimer);
    const score = MOOD_SCORES[this.currentMood];
    this._stepTimer = setInterval(() => this._tickMusic(), score.tempoMs);
  }

  _tickMusic() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;

    const score = MOOD_SCORES[this.currentMood];
    const chord = score.chords[this._chordIdx % score.chords.length];

    if (this._arpStep % 8 === 0) {
      this._chordIdx = (this._chordIdx + 1) % score.chords.length;
      this._triggerChordPad(score.chords[this._chordIdx]);
    }

    const notePattern = [0, 1, 2, 3, 2, 1, 3, 2];
    const noteIndex = notePattern[this._arpStep % notePattern.length];
    const freq = chord[noteIndex] * (this._arpStep % 4 === 3 ? 2 : 1);
    this._playPluck(freq, score.arpWave, score.melodyGain);

    // Natural woodland songbirds in peaceful mood
    if (this.currentMood === 'peaceful' && (this._arpStep % 5 === 2 || this._arpStep % 7 === 0)) {
      this._playBirdChirp();
    }

    // Cinematic war-drum / timpani pulse in storm mood
    if (this.currentMood === 'storm' && this._arpStep % 2 === 0) {
      this._playWarDrum(this._arpStep % 4 === 0 ? 0.22 : 0.12);
    }

    // Crisp fire crackle pops during village attack
    if (this._fireActive) {
      this._playFireCrackle();
    }

    this._arpStep += 1;
  }

  _triggerChordPad(chord) {
    if (!this.ctx || !this._padFilter) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    for (const old of this._activePadOscs) {
      try {
        old.gain.gain.setTargetAtTime(0.0001, now, 0.45);
        old.osc.stop(now + 1.8);
      } catch {
        // Ignore
      }
    }
    this._activePadOscs = [];

    // Orchestral string chorus: pair slightly detuned oscillators per harmonic voice
    const voices = [chord[0] * 0.5, chord[1], chord[2]];
    const detunes = [-6, 6];
    for (const freq of voices) {
      for (const cents of detunes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = this.currentMood === 'storm' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(cents, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.95);

        osc.connect(gain);
        gain.connect(this._padFilter);
        osc.start(now);
        this._activePadOscs.push({ osc, gain });
      }
    }
  }

  _playWarDrum(peakGain = 0.18) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.26);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playVoidVoiceResonance() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(65.4, now);
    osc.frequency.exponentialRampToValueAtTime(49.0, now + 1.4);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    osc.connect(gain);
    gain.connect(this.ambienceBus);
    osc.start(now);
    osc.stop(now + 1.6);
  }

  playWarmVoiceHalo() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    this._playPluck(523.25, 'sine', 0.05);
  }

  _playPluck(freq, wave, peakGain) {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 1.1);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    if (this._reverbSend) {
      gain.connect(this._reverbSend);
    }

    osc.start(now);
    osc.stop(now + 1.5);
  }

  _playBirdChirp() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = 2200 + Math.random() * 900;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * 1.32, start + 0.04);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.08);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.026, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.085);

      osc.connect(gain);
      gain.connect(this.ambienceBus);
      osc.start(start);
      osc.stop(start + 0.095);
    }
  }

  _playFireCrackle() {
    if (!this.ctx || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceBus);
    src.start(now, Math.random(), 0.05);
  }

  playTitleSwell() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const chord = [164.81, 246.94, 329.63, 493.88];
    for (const freq of chord) {
      this._playPluck(freq, 'triangle', 0.1);
    }
  }

  playFootstep(isSprint = false) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isSprint ? 720 : 540;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    const peak = isSprint ? 0.095 : 0.06;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 0.8, 0.14);
  }

  playJump() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.14);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playLand() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playDiscoveryChime() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        if (this.ctx && !this.muted) {
          this._playPluck(freq, 'sine', 0.12);
        }
      }, idx * 95);
    });
  }

  playVoidShockwave() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 1.1);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 1.1);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 1.3);
  }

  playThunder() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Initial sharp lightning crack
    const crack = ctx.createBufferSource();
    crack.buffer = this._noiseBuffer;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.value = 1800;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.28, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.sfxBus);
    crack.start(now, 0, 0.22);

    // Deep rolling thunder tail
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(60, now + 2.2);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now, 0, 2.4);
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
    if (this._stepTimer) clearInterval(this._stepTimer);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
