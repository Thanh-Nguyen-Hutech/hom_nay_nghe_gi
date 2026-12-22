/**
 * Web Audio API Case Opening Sound Engine
 * Pure browser-native synthesizer (zero external audio file dependency):
 * - Crisp mechanical CS:GO tick sound synced with reel cards crossing center pointer
 * - Rarity-tiered win sound effects (PURPLE/PINK chime, RED chord, GOLD jackpot fanfare)
 */

class SoundEngine {
    constructor() {
        this._ctx = null;
        this._enabled = true;
        this._lastTickTime = 0;
        this._activeNodes = new Set();
    }

    _ensureContext() {
        if (!this._enabled) return null;
        const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioCtx) return null;

        try {
            if (!this._ctx) {
                this._ctx = new AudioCtx();
            }
            if (this._ctx.state === 'suspended') {
                this._ctx.resume().catch(() => {});
            }
            return this._ctx;
        } catch {
            return null;
        }
    }

    /**
     * Unlock AudioContext explicitly on user interaction.
     */
    unlock() {
        this._ensureContext();
    }

    isEnabled() {
        return this._enabled;
    }

    setEnabled(enabled) {
        this._enabled = Boolean(enabled);
        if (!this._enabled) {
            this.stopSpinAudio();
        }
        return this._enabled;
    }

    _trackNode(node) {
        this._activeNodes.add(node);
        node.onended = () => {
            this._activeNodes.delete(node);
        };
    }

    /**
     * Crisp mechanical tick sound when a reel card passes under the golden pointer.
     * Throttled slightly (~26ms) so very fast early ticks never distort.
     * As `progress` approaches 1.0 (final deceleration), pitch/presence subtly sharpens for CS:GO tension.
     * @param {number} [progress=0] - Normalized spin progress in [0..1]
     */
    playTickSound(progress = 0) {
        if (!this._enabled) return;
        const nowPerf = performance.now();
        if (nowPerf - this._lastTickTime < 26) return;
        this._lastTickTime = nowPerf;

        const ctx = this._ensureContext();
        if (!ctx) return;

        const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
        const startFreq = 1120 + p * 220;
        const endFreq = 320 + p * 60;
        const peakGain = 0.095 + p * 0.032;

        try {
            const now = ctx.currentTime;

            // Mechanical click body
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(startFreq, now);
            osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.026);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(peakGain, now + 0.002);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.034);

            osc.connect(gain);
            gain.connect(ctx.destination);

            this._trackNode(osc);
            osc.start(now);
            osc.stop(now + 0.038);
        } catch {
            // Silently ignore audio errors
        }
    }

    /**
     * Play a rarity-appropriate win chime or GOLD jackpot fanfare.
     * @param {'GOLD'|'RED'|'PINK'|'PURPLE'|string} rarity
     * @param {boolean} [isPity=false]
     */
    playWinSound(rarity, isPity = false) {
        if (!this._enabled) return;
        const ctx = this._ensureContext();
        if (!ctx) return;

        const tier = String(rarity || 'PURPLE').toUpperCase();
        const now = ctx.currentTime;

        try {
            if (tier === 'GOLD' || isPity) {
                // Dramatic golden jackpot fanfare + shimmering chord
                const fanfare = [
                    { freq: 523.25, delay: 0.0, dur: 0.22, vol: 0.12, type: 'triangle' },   // C5
                    { freq: 659.25, delay: 0.08, dur: 0.24, vol: 0.12, type: 'triangle' },  // E5
                    { freq: 783.99, delay: 0.16, dur: 0.28, vol: 0.13, type: 'triangle' },  // G5
                    { freq: 1046.5, delay: 0.25, dur: 0.65, vol: 0.14, type: 'triangle' },  // C6
                    { freq: 1318.51, delay: 0.30, dur: 0.6, vol: 0.09, type: 'sine' },      // E6
                    { freq: 1567.98, delay: 0.35, dur: 0.65, vol: 0.08, type: 'sine' },     // G6
                    { freq: 261.63, delay: 0.25, dur: 0.7, vol: 0.1, type: 'sine' }         // C4 warm bass
                ];
                fanfare.forEach((n) => this._playTone(ctx, now + n.delay, n.freq, n.dur, n.vol, n.type));
            } else if (tier === 'RED') {
                // Rich dual-oscillator rising chord
                const notes = [
                    { freq: 440.0, delay: 0.0, dur: 0.22, vol: 0.1, type: 'triangle' },     // A4
                    { freq: 554.37, delay: 0.09, dur: 0.28, vol: 0.11, type: 'triangle' },  // C#5
                    { freq: 659.25, delay: 0.18, dur: 0.45, vol: 0.12, type: 'triangle' },  // E5
                    { freq: 880.0, delay: 0.22, dur: 0.45, vol: 0.07, type: 'sine' }        // A5
                ];
                notes.forEach((n) => this._playTone(ctx, now + n.delay, n.freq, n.dur, n.vol, n.type));
            } else if (tier === 'PINK') {
                // Bright 3-note harmonic chime
                const notes = [
                    { freq: 523.25, delay: 0.0, dur: 0.2, vol: 0.09, type: 'sine' },
                    { freq: 659.25, delay: 0.08, dur: 0.25, vol: 0.1, type: 'sine' },
                    { freq: 783.99, delay: 0.16, dur: 0.36, vol: 0.1, type: 'triangle' }
                ];
                notes.forEach((n) => this._playTone(ctx, now + n.delay, n.freq, n.dur, n.vol, n.type));
            } else {
                // Crisp 2-note chime for PURPLE
                this._playTone(ctx, now, 523.25, 0.18, 0.08, 'sine');
                this._playTone(ctx, now + 0.09, 659.25, 0.3, 0.09, 'triangle');
            }
        } catch {
            // Silently ignore audio errors
        }
    }

    _playTone(ctx, startTime, freq, duration, volume, type = 'sine') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        this._trackNode(osc);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
    }

    /**
     * Immediately stop active spin audio nodes.
     */
    stopSpinAudio() {
        for (const node of this._activeNodes) {
            try {
                node.stop();
            } catch {
                // Already stopped
            }
        }
        this._activeNodes.clear();
    }
}

export const soundEngine = new SoundEngine();
export default soundEngine;
