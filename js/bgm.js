/**
 * Web Audio API Ambient Lo-Fi Background Music (BGM) Synthesizer
 * Pure browser-native ES Module (zero external audio URLs, 100% GitHub Pages compatible):
 * - Warm dark-theme lo-fi chord loop (Cmaj9 -> Am9 -> Fmaj9 -> G13sus4 @ 72 BPM)
 * - Master chain: busGain -> warmth lowpass -> DynamicsCompressor -> duckGain -> volumeGain -> destination
 * - Graceful Browser Autoplay Policy handling (zero console errors, visual indicator + smooth fade-in on first gesture)
 * - Smart Audio Ducking when #resultModal opens/closes with YouTube playback
 */

const BPM = 72;
const BEAT_SEC = 60 / BPM; // ~0.8333s per quarter beat
const BEATS_PER_BAR = 4;
const SCHEDULE_INTERVAL_MS = 220;
const LOOKAHEAD_SEC = 0.65;

/**
 * 4-bar relaxing dark-ambient lo-fi progression:
 * Bar 0: Cmaj9   | Bar 1: Am9   | Bar 2: Fmaj9   | Bar 3: G13sus4
 */
const PROGRESSION = [
    {
        bass: 65.41,     // C2
        bassAlt: 98.00,  // G2
        pad: [130.81, 196.00, 246.94, 293.66],          // C3, G3, B3, D4
        rhodes: [164.81, 196.00, 246.94, 293.66, 392.00], // E3, G3, B3, D4, G4
        chime: [523.25, 659.25, 783.99]                  // C5, E5, G5
    },
    {
        bass: 55.00,     // A1
        bassAlt: 82.41,  // E2
        pad: [110.00, 164.81, 246.94, 261.63],          // A2, E3, B3, C4
        rhodes: [164.81, 196.00, 246.94, 261.63, 329.63], // E3, G3, B3, C4, E4
        chime: [587.33, 659.25, 880.00]                  // D5, E5, A5
    },
    {
        bass: 87.31,     // F2
        bassAlt: 65.41,  // C2
        pad: [174.61, 220.00, 261.63, 329.63],          // F3, A3, C4, E4
        rhodes: [174.61, 220.00, 261.63, 329.63, 392.00], // F3, A3, C4, E4, G4
        chime: [523.25, 659.25, 1046.50]                 // C5, E5, C6
    },
    {
        bass: 98.00,     // G2
        bassAlt: 73.42,  // D2
        pad: [146.83, 196.00, 261.63, 329.63],          // D3, G3, C4, E4
        rhodes: [174.61, 220.00, 261.63, 293.66, 329.63], // F3, A3, C4, D4, E4
        chime: [587.33, 783.99, 880.00]                  // D5, G5, A5
    }
];

function clamp01(value, fallback = 0.32) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(1, num));
}

export class BgmEngine {
    constructor() {
        this._ctx = null;
        this._busGain = null;
        this._warmFilter = null;
        this._compressor = null;
        this._duckGain = null;
        this._volumeGain = null;

        this._enabled = true;
        this._volume = 0.32;
        this._awaitingGesture = false;
        this._isDucked = false;
        this._isPageHidden = typeof document !== 'undefined' ? document.hidden : false;

        this._schedulerTimer = null;
        this._stopAfterFadeTimer = null;
        this._nextBeatTime = 0;
        this._beatIndex = 0;
        this._activeNodes = new Set();

        this._onStateChange = null;
        this._gestureListenersAttached = false;
        this._visibilityListenerAttached = false;

        this._boundGestureUnlock = this._handleGestureUnlock.bind(this);
        this._boundVisibilityChange = this._handleVisibilityChange.bind(this);
    }

    /**
     * Initialize BGM Engine with persisted preferences and attempt autoplay gracefully.
     * @param {{ enabled?: boolean, volume?: number, onStateChange?: (state: ReturnType<BgmEngine['getState']>) => void }} [options={}]
     */
    init({ enabled = true, volume = 0.32, onStateChange = null } = {}) {
        this._enabled = Boolean(enabled);
        this._volume = clamp01(volume, 0.32);
        this._onStateChange = typeof onStateChange === 'function' ? onStateChange : null;

        this._attachVisibilityListener();

        if (this._enabled) {
            this._attemptStart({ fromGesture: false });
        } else {
            this._awaitingGesture = false;
            this._detachGestureListeners();
            this._emitState();
        }
    }

    /**
     * Return a clean snapshot of current BGM engine state for UI & automated QA.
     */
    getState() {
        const isPlaying = Boolean(
            this._enabled &&
            !this._isDucked &&
            !this._awaitingGesture &&
            !this._isPageHidden &&
            this._ctx &&
            this._ctx.state === 'running' &&
            this._schedulerTimer !== null
        );
        return {
            enabled: this._enabled,
            volume: this._volume,
            isPlaying,
            awaitingGesture: this._awaitingGesture,
            isDucked: this._isDucked
        };
    }

    /**
     * Enable or disable background music with smooth fade-in / fade-out.
     * @param {boolean} enabled
     */
    setEnabled(enabled) {
        const next = Boolean(enabled);
        this._enabled = next;

        if (this._stopAfterFadeTimer !== null) {
            clearTimeout(this._stopAfterFadeTimer);
            this._stopAfterFadeTimer = null;
        }

        if (!next) {
            this._awaitingGesture = false;
            this._detachGestureListeners();
            this._stopScheduler();

            if (this._ctx && this._volumeGain) {
                try {
                    const now = this._ctx.currentTime;
                    this._volumeGain.gain.cancelScheduledValues(now);
                    this._volumeGain.gain.setTargetAtTime(0.0001, now, 0.045);
                } catch {
                    // Non-fatal
                }
                this._stopAfterFadeTimer = setTimeout(() => {
                    this._stopAfterFadeTimer = null;
                    if (!this._enabled) {
                        this._stopActiveVoices();
                    }
                }, 220);
            } else {
                this._stopActiveVoices();
            }

            this._emitState();
            return;
        }

        // Re-enabling BGM (typically invoked from user gesture)
        this._attemptStart({ fromGesture: true });
    }

    /**
     * Explicitly unlock and start BGM from a direct user gesture (e.g. clicking #bgmToggleBtn when awaiting gesture).
     */
    unlock() {
        if (!this._enabled) return;
        this._attemptStart({ fromGesture: true });
    }

    /**
     * Smoothly adjust BGM volume (`0..1`) without clicks or pops.
     * @param {number} vol01
     */
    setVolume(vol01) {
        this._volume = clamp01(vol01, this._volume);

        if (this._ctx && this._volumeGain && this._enabled && !this._awaitingGesture) {
            try {
                const now = this._ctx.currentTime;
                this._volumeGain.gain.cancelScheduledValues(now);
                this._volumeGain.gain.setTargetAtTime(this._computeGainLevel(this._volume), now, 0.035);
            } catch {
                // Non-fatal
            }
        }

        this._emitState();
    }

    /**
     * Smart Audio Ducking: smoothly fade BGM out and pause scheduling when YouTube player modal opens.
     */
    duck() {
        if (this._isDucked) return;
        this._isDucked = true;
        this._stopScheduler();

        if (this._ctx && this._duckGain) {
            try {
                const now = this._ctx.currentTime;
                this._duckGain.gain.cancelScheduledValues(now);
                this._duckGain.gain.setTargetAtTime(0.0001, now, 0.065);
            } catch {
                // Non-fatal
            }
        }

        this._emitState();
    }

    /**
     * Smart Audio Ducking: smoothly fade BGM back in when YouTube player modal closes (if still enabled).
     */
    unduck() {
        if (!this._isDucked) return;
        this._isDucked = false;

        if (this._ctx && this._duckGain) {
            try {
                const now = this._ctx.currentTime;
                this._duckGain.gain.cancelScheduledValues(now);
                if (this._enabled && !this._isPageHidden && this._ctx.state === 'running') {
                    this._duckGain.gain.setTargetAtTime(1.0, now, 0.12);
                    this._startScheduler();
                } else {
                    this._duckGain.gain.setValueAtTime(1.0, now);
                }
            } catch {
                // Non-fatal
            }
        }

        this._emitState();
    }

    /* ======================================================================
       INTERNAL AUDIO GRAPH & AUTOPLAY HANDLING
       ====================================================================== */

    _computeGainLevel(vol01) {
        if (vol01 <= 0.001) return 0.0001;
        // Perceptual loudness curve with generous headroom before compressor
        return Math.max(0.0001, Math.pow(vol01, 1.3) * 0.62);
    }

    _ensureGraph() {
        if (this._ctx) return this._ctx;

        const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioCtx) return null;

        try {
            const ctx = new AudioCtx();

            const busGain = ctx.createGain();
            busGain.gain.setValueAtTime(0.85, ctx.currentTime);

            const warmFilter = ctx.createBiquadFilter();
            warmFilter.type = 'lowpass';
            warmFilter.frequency.setValueAtTime(1850, ctx.currentTime);
            warmFilter.Q.setValueAtTime(0.65, ctx.currentTime);

            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.setValueAtTime(-16, ctx.currentTime);
            compressor.knee.setValueAtTime(20, ctx.currentTime);
            compressor.ratio.setValueAtTime(4, ctx.currentTime);
            compressor.attack.setValueAtTime(0.012, ctx.currentTime);
            compressor.release.setValueAtTime(0.22, ctx.currentTime);

            const duckGain = ctx.createGain();
            duckGain.gain.setValueAtTime(this._isDucked ? 0.0001 : 1.0, ctx.currentTime);

            const volumeGain = ctx.createGain();
            volumeGain.gain.setValueAtTime(0.0001, ctx.currentTime);

            busGain.connect(warmFilter);
            warmFilter.connect(compressor);
            compressor.connect(duckGain);
            duckGain.connect(volumeGain);
            volumeGain.connect(ctx.destination);

            this._ctx = ctx;
            this._busGain = busGain;
            this._warmFilter = warmFilter;
            this._compressor = compressor;
            this._duckGain = duckGain;
            this._volumeGain = volumeGain;

            return ctx;
        } catch {
            return null;
        }
    }

    _attemptStart({ fromGesture = false } = {}) {
        if (!this._enabled) return;

        const ctx = this._ensureGraph();
        if (!ctx) {
            this._awaitingGesture = false;
            this._emitState();
            return;
        }

        const beginPlayback = () => {
            if (!this._enabled || !this._ctx || this._ctx.state !== 'running') return;

            this._awaitingGesture = false;
            this._detachGestureListeners();

            try {
                const now = this._ctx.currentTime;
                const targetGain = this._computeGainLevel(this._volume);
                this._volumeGain.gain.cancelScheduledValues(now);
                // Smooth ~500ms fade-in
                this._volumeGain.gain.setTargetAtTime(targetGain, now, 0.14);

                this._duckGain.gain.cancelScheduledValues(now);
                this._duckGain.gain.setTargetAtTime(this._isDucked || this._isPageHidden ? 0.0001 : 1.0, now, 0.08);
            } catch {
                // Non-fatal
            }

            if (!this._isDucked && !this._isPageHidden) {
                this._startScheduler();
            }
            this._emitState();
        };

        if (ctx.state === 'running') {
            beginPlayback();
            return;
        }

        // Try resuming silently (browsers may suspend before first user gesture)
        try {
            const resumePromise = ctx.resume();
            if (resumePromise && typeof resumePromise.then === 'function') {
                resumePromise
                    .then(() => {
                        if (ctx.state === 'running' && this._enabled) {
                            beginPlayback();
                        } else if (this._enabled) {
                            this._markAwaitingGesture();
                        }
                    })
                    .catch(() => {
                        // Silently handle autoplay rejection — zero console errors
                        if (this._enabled) {
                            this._markAwaitingGesture();
                        }
                    });
            }
        } catch {
            // Silently handle autoplay block
        }

        // Immediately reflect suspended state if browser hasn't resumed synchronously
        if (ctx.state !== 'running' && !fromGesture) {
            this._markAwaitingGesture();
        } else if (ctx.state !== 'running' && fromGesture) {
            // Keep awaiting listener armed just in case browser rejected this event type
            this._markAwaitingGesture();
        }
    }

    _markAwaitingGesture() {
        if (!this._enabled) return;
        const changed = !this._awaitingGesture;
        this._awaitingGesture = true;
        this._attachGestureListeners();
        if (changed) {
            this._emitState();
        }
    }

    _attachGestureListeners() {
        if (this._gestureListenersAttached || typeof window === 'undefined') return;
        this._gestureListenersAttached = true;
        window.addEventListener('pointerdown', this._boundGestureUnlock, { passive: true, capture: true });
        window.addEventListener('keydown', this._boundGestureUnlock, { passive: true, capture: true });
    }

    _detachGestureListeners() {
        if (!this._gestureListenersAttached || typeof window === 'undefined') return;
        this._gestureListenersAttached = false;
        window.removeEventListener('pointerdown', this._boundGestureUnlock, { capture: true });
        window.removeEventListener('keydown', this._boundGestureUnlock, { capture: true });
    }

    _handleGestureUnlock(event) {
        // If user clicked directly on #bgmToggleBtn, let its click handler unlock cleanly without double-toggling
        if (
            event?.type === 'pointerdown' &&
            event.target &&
            typeof event.target.closest === 'function' &&
            event.target.closest('#bgmToggleBtn')
        ) {
            return;
        }

        this._detachGestureListeners();
        if (!this._enabled) return;
        this._attemptStart({ fromGesture: true });
    }

    _attachVisibilityListener() {
        if (this._visibilityListenerAttached || typeof document === 'undefined') return;
        this._visibilityListenerAttached = true;
        document.addEventListener('visibilitychange', this._boundVisibilityChange);
    }

    _handleVisibilityChange() {
        this._isPageHidden = Boolean(document.hidden);

        if (this._isPageHidden) {
            this._stopScheduler();
            if (this._ctx && this._duckGain && !this._isDucked) {
                try {
                    const now = this._ctx.currentTime;
                    this._duckGain.gain.cancelScheduledValues(now);
                    this._duckGain.gain.setTargetAtTime(0.0001, now, 0.06);
                } catch {
                    // Non-fatal
                }
            }
            this._emitState();
            return;
        }

        // Returning to visible tab
        if (this._enabled && !this._isDucked && !this._awaitingGesture && this._ctx && this._ctx.state === 'running') {
            try {
                const now = this._ctx.currentTime;
                this._duckGain.gain.cancelScheduledValues(now);
                this._duckGain.gain.setTargetAtTime(1.0, now, 0.12);
            } catch {
                // Non-fatal
            }
            this._startScheduler();
        }
        this._emitState();
    }

    _emitState() {
        if (typeof this._onStateChange === 'function') {
            try {
                this._onStateChange(this.getState());
            } catch {
                // Non-fatal
            }
        }
    }

    /* ======================================================================
       LOOKAHEAD LO-FI SCHEDULER & SYNTH VOICES
       ====================================================================== */

    _startScheduler() {
        if (this._schedulerTimer !== null || !this._ctx) return;
        if (!this._enabled || this._isDucked || this._isPageHidden || this._ctx.state !== 'running') return;

        this._nextBeatTime = this._ctx.currentTime + 0.08;
        this._scheduleAhead();
        this._schedulerTimer = setInterval(() => {
            this._scheduleAhead();
        }, SCHEDULE_INTERVAL_MS);
    }

    _stopScheduler() {
        if (this._schedulerTimer !== null) {
            clearInterval(this._schedulerTimer);
            this._schedulerTimer = null;
        }
    }

    _scheduleAhead() {
        if (!this._ctx || !this._enabled || this._isDucked || this._isPageHidden || this._ctx.state !== 'running') {
            this._stopScheduler();
            return;
        }

        const now = this._ctx.currentTime;
        // Recover cleanly if timer drifted while throttled
        if (this._nextBeatTime < now - 0.25) {
            this._nextBeatTime = now + 0.06;
        }

        while (this._nextBeatTime < now + LOOKAHEAD_SEC) {
            this._scheduleBeat(this._beatIndex, this._nextBeatTime);
            this._nextBeatTime += BEAT_SEC;
            this._beatIndex = (this._beatIndex + 1) % (PROGRESSION.length * BEATS_PER_BAR);
        }
    }

    _scheduleBeat(beatIndex, time) {
        const barIdx = Math.floor(beatIndex / BEATS_PER_BAR);
        const beatInBar = beatIndex % BEATS_PER_BAR;
        const chord = PROGRESSION[barIdx];
        if (!chord) return;

        const barDur = BEAT_SEC * BEATS_PER_BAR;

        if (beatInBar === 0) {
            // Warm breathing ambient pad spanning full bar
            this._playPadChord(chord.pad, time, barDur + 0.35);

            // Soft Rhodes chord on downbeat with delicate human strum
            this._playRhodesChord(chord.rhodes, time, BEAT_SEC * 2.2, 0.068);

            // Warm mellow sub-bass root
            this._playBass(chord.bass, time, BEAT_SEC * 2.6, 0.14);
        } else if (beatInBar === 2) {
            // Syncopated lo-fi Rhodes comp on the "and" of beat 2 (offset half beat)
            this._playRhodesChord(chord.rhodes.slice(1), time + BEAT_SEC * 0.5, BEAT_SEC * 1.45, 0.044);

            // Sparse bell chime on bars 0 and 2
            if (barIdx === 0 || barIdx === 2) {
                const chimeFreq = chord.chime[(barIdx + 1) % chord.chime.length];
                this._playChime(chimeFreq, time + BEAT_SEC * 0.25, BEAT_SEC * 1.8, 0.026);
            }
        } else if (beatInBar === 3) {
            // Gentle walking bass pickup on the "and" of beat 3
            this._playBass(chord.bassAlt, time + BEAT_SEC * 0.5, BEAT_SEC * 0.75, 0.085);

            // Airy chime accent on bar 1 and bar 3
            if (barIdx === 1 || barIdx === 3) {
                const chimeFreq = chord.chime[barIdx % chord.chime.length];
                this._playChime(chimeFreq, time + BEAT_SEC * 0.5, BEAT_SEC * 1.5, 0.022);
            }
        }
    }

    _trackVoice(node) {
        this._activeNodes.add(node);
        node.onended = () => {
            this._activeNodes.delete(node);
        };
    }

    _stopActiveVoices() {
        for (const node of this._activeNodes) {
            try {
                node.stop();
            } catch {
                // Already stopped
            }
        }
        this._activeNodes.clear();
    }

    /**
     * Warm breathing low-passed pad chord bed.
     */
    _playPadChord(freqs, startTime, duration) {
        const ctx = this._ctx;
        if (!ctx || !this._busGain) return;

        const perVoiceVol = 0.032 / Math.max(1, freqs.length * 0.45);
        freqs.forEach((freq, i) => {
            try {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = i % 2 === 0 ? 'sine' : 'triangle';
                osc.frequency.setValueAtTime(freq, startTime);
                // Subtle warm analog detune (+/- 3.5 cents)
                osc.detune.setValueAtTime(i % 2 === 0 ? -3.5 : 3.5, startTime);

                const attack = 0.55;
                const releaseStart = Math.max(startTime + attack + 0.1, startTime + duration - 0.8);

                gain.gain.setValueAtTime(0.0001, startTime);
                gain.gain.linearRampToValueAtTime(perVoiceVol, startTime + attack);
                gain.gain.setValueAtTime(perVoiceVol * 0.88, releaseStart);
                gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

                osc.connect(gain);
                gain.connect(this._busGain);

                this._trackVoice(osc);
                osc.start(startTime);
                osc.stop(startTime + duration + 0.05);
            } catch {
                // Non-fatal
            }
        });
    }

    /**
     * Soft detuned Rhodes / Electric Piano chord with gentle arpeggiated strum.
     */
    _playRhodesChord(freqs, startTime, duration, peakVol) {
        const ctx = this._ctx;
        if (!ctx || !this._busGain) return;

        const perNoteVol = peakVol / Math.max(1, freqs.length * 0.55);
        freqs.forEach((freq, idx) => {
            const t = startTime + idx * 0.022;
            try {
                // Fundamental warm sine body
                const bodyOsc = ctx.createOscillator();
                const bodyGain = ctx.createGain();
                bodyOsc.type = 'sine';
                bodyOsc.frequency.setValueAtTime(freq, t);
                bodyOsc.detune.setValueAtTime((idx - 2) * 1.8, t);

                bodyGain.gain.setValueAtTime(0.0001, t);
                bodyGain.gain.linearRampToValueAtTime(perNoteVol, t + 0.018);
                bodyGain.gain.exponentialRampToValueAtTime(perNoteVol * 0.35, t + duration * 0.45);
                bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

                bodyOsc.connect(bodyGain);
                bodyGain.connect(this._busGain);
                this._trackVoice(bodyOsc);
                bodyOsc.start(t);
                bodyOsc.stop(t + duration + 0.04);

                // Soft bell-like 2nd harmonic tine (decays quickly for warmth)
                const tineOsc = ctx.createOscillator();
                const tineGain = ctx.createGain();
                tineOsc.type = 'triangle';
                tineOsc.frequency.setValueAtTime(freq * 2, t);

                const tineDur = Math.min(0.42, duration * 0.32);
                tineGain.gain.setValueAtTime(0.0001, t);
                tineGain.gain.linearRampToValueAtTime(perNoteVol * 0.22, t + 0.01);
                tineGain.gain.exponentialRampToValueAtTime(0.0001, t + tineDur);

                tineOsc.connect(tineGain);
                tineGain.connect(this._busGain);
                this._trackVoice(tineOsc);
                tineOsc.start(t);
                tineOsc.stop(t + tineDur + 0.03);
            } catch {
                // Non-fatal
            }
        });
    }

    /**
     * Soft warm lo-fi sub-bass note.
     */
    _playBass(freq, startTime, duration, peakVol) {
        const ctx = this._ctx;
        if (!ctx || !this._busGain) return;

        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, startTime);

            gain.gain.setValueAtTime(0.0001, startTime);
            gain.gain.linearRampToValueAtTime(peakVol, startTime + 0.05);
            gain.gain.exponentialRampToValueAtTime(peakVol * 0.55, startTime + duration * 0.55);
            gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

            osc.connect(gain);
            gain.connect(this._busGain);

            this._trackVoice(osc);
            osc.start(startTime);
            osc.stop(startTime + duration + 0.04);
        } catch {
            // Non-fatal
        }
    }

    /**
     * Delicate sparse pentatonic bell chime sparkle.
     */
    _playChime(freq, startTime, duration, peakVol) {
        const ctx = this._ctx;
        if (!ctx || !this._busGain) return;

        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, startTime);

            gain.gain.setValueAtTime(0.0001, startTime);
            gain.gain.linearRampToValueAtTime(peakVol, startTime + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

            osc.connect(gain);
            gain.connect(this._busGain);

            this._trackVoice(osc);
            osc.start(startTime);
            osc.stop(startTime + duration + 0.04);
        } catch {
            // Non-fatal
        }
    }
}

export const bgmEngine = new BgmEngine();
export default bgmEngine;
