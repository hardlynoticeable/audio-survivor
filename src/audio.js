export class AudioInput {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.dataArray = null;
        this.isInitialized = false;
    }

    async init() {
        if (this.isInitialized) return;

        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 2048; // Good balance for pitch detection
        this.dataArray = new Float32Array(this.analyser.fftSize);

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.microphone = this.audioContext.createMediaStreamSource(stream);
            this.microphone.connect(this.analyser);
            this.isInitialized = true;

            // Resume context if suspended (browser policy)
            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }
        } catch (err) {
            console.error('Error initializing audio:', err);
            throw err;
        }
    }

    getPitch() {
        if (!this.isInitialized) return null;

        this.analyser.getFloatTimeDomainData(this.dataArray);

        // Volume threshold to avoid noise
        let sum = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
            sum += this.dataArray[i] * this.dataArray[i];
        }
        const rms = Math.sqrt(sum / this.dataArray.length);
        if (rms < 0.01) return null; // Too quiet

        const frequency = this.autoCorrelate(this.dataArray, this.audioContext.sampleRate);
        if (frequency === -1) return null;

        const note = this.frequencyToNote(frequency);
        return { frequency, note, volume: rms };
    }

    autoCorrelate(buffer, sampleRate) {
        // Implements the YIN algorithm/autocorrelation
        let SIZE = buffer.length;
        let sumOfSquares = 0;
        for (let i = 0; i < SIZE; i++) {
            sumOfSquares += buffer[i] * buffer[i];
        }

        // Normalize
        // Simplified autocorrelation
        let bestOffset = -1;
        let bestCorrelation = 0;
        let foundGoodCorrelation = false;
        let correlations = new Array(SIZE).fill(0);

        for (let offset = 0; offset < SIZE; offset++) {
            let correlation = 0;
            for (let i = 0; i < SIZE - offset; i++) {
                correlation += buffer[i] * buffer[i + offset];
            }
            correlations[offset] = correlation;

            // Check for peak
            if (correlation > 0.9 && correlation > bestCorrelation) {
                foundGoodCorrelation = true;
                if (correlation > bestCorrelation) {
                    bestCorrelation = correlation;
                    bestOffset = offset;
                }
            } else if (foundGoodCorrelation) {
                // Peak passed
                // However, simple autocorrelation has a peak at 0. We need the SECOND peak.
            }
        }

        // Re-do with a better approach: find the first peak after a zero crossing
        // (Standard method for guitar tuners)
        let best_frequency = -1;

        // This is a naive implementation; replace with better one if needed
        // Using a known reliable snippet for structure
        let r1 = 0, r2 = SIZE - 1, thres = 0.2;
        for (let i = 0; i < SIZE / 2; i++) {
            if (Math.abs(buffer[i]) < thres) { r1 = i; break; }
        }
        for (let i = 1; i < SIZE / 2; i++) {
            if (Math.abs(buffer[SIZE - i]) < thres) { r2 = SIZE - i; break; }
        }

        buffer = buffer.slice(r1, r2);
        SIZE = buffer.length;

        let c = new Array(SIZE).fill(0);
        for (let i = 0; i < SIZE; i++) {
            for (let j = 0; j < SIZE - i; j++) {
                c[i] = c[i] + buffer[j] * buffer[j + i];
            }
        }

        let d = 0; while (c[d] > c[d + 1]) d++;
        let maxval = -1, maxpos = -1;
        for (let i = d; i < SIZE; i++) {
            if (c[i] > maxval) {
                maxval = c[i];
                maxpos = i;
            }
        }
        let T0 = maxpos;

        // Parabolic interpolation
        let x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1];
        let a = (x1 + x3 - 2 * x2) / 2;
        let b = (x3 - x1) / 2;
        if (a) T0 = T0 - b / (2 * a);

        return sampleRate / T0;
    }

    frequencyToNote(frequency) {
        const noteStrings = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        const pitch = 12 * (Math.log(frequency / 440) / Math.log(2));
        const noteIndex = Math.round(pitch) + 69;
        const note = noteIndex % 12;
        const octave = Math.floor(noteIndex / 12) - 1;
        return noteStrings[note]; // + octave; // Just return note name for now
    }
}
