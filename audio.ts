// Procedural Web Audio API sound engine for THAR 4x4 & Garage vehicles (zero external files)

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private mudNoiseGain: GainNode | null = null;
  private mudNoiseFilter: BiquadFilterNode | null = null;

  // Brake friction & tire screech nodes
  private brakeNoiseGain: GainNode | null = null;
  private brakeNoiseFilter: BiquadFilterNode | null = null;
  private brakeSquealOsc: OscillatorNode | null = null;
  private brakeSquealGain: GainNode | null = null;
  private wasBraking = false;

  // Dual-tone Steering Wheel Horn
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hornActive = false;

  // Police Dual-Tone Rapid Yelp Siren + Environmental Audio
  private sirenOsc: OscillatorNode | null = null;
  private sirenOsc2: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenActive = false;
  private sirenPhase = 0;
  private rainNoiseFilter: BiquadFilterNode | null = null;
  private rainNoiseGain: GainNode | null = null;
  private cityHumFilter: BiquadFilterNode | null = null;
  private cityHumGain: GainNode | null = null;
  private noiseSources: AudioBufferSourceNode[] = [];

  private muted = false;
  private started = false;

  public init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.46;
      master.connect(ctx.destination);
      this.masterGain = master;

      // 1. Twin-Oscillator Engine Rumble
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      engineFilter.Q.value = 2.2;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.08;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 44;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 22;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Shared White Noise Buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // 2. Tire / Mud Squelch & Gravel Noise Loop
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const mudFilter = ctx.createBiquadFilter();
      mudFilter.type = 'bandpass';
      mudFilter.frequency.value = 420;
      mudFilter.Q.value = 1.4;

      const mudGain = ctx.createGain();
      mudGain.gain.value = 0;

      noiseSrc.connect(mudFilter);
      mudFilter.connect(mudGain);
      mudGain.connect(master);
      noiseSrc.start();
      this.noiseSources.push(noiseSrc);

      this.mudNoiseFilter = mudFilter;
      this.mudNoiseGain = mudGain;

      // 3. Realistic Brake Skid + Pad Friction Sound
      const brakeNoiseSrc = ctx.createBufferSource();
      brakeNoiseSrc.buffer = noiseBuf;
      brakeNoiseSrc.loop = true;

      const brakeFilter = ctx.createBiquadFilter();
      brakeFilter.type = 'bandpass';
      brakeFilter.frequency.value = 1450;
      brakeFilter.Q.value = 3.2;

      const brakeGain = ctx.createGain();
      brakeGain.gain.value = 0;

      brakeNoiseSrc.connect(brakeFilter);
      brakeFilter.connect(brakeGain);
      brakeGain.connect(master);
      brakeNoiseSrc.start();
      this.noiseSources.push(brakeNoiseSrc);

      const squealOsc = ctx.createOscillator();
      squealOsc.type = 'triangle';
      squealOsc.frequency.value = 940;
      const squealFilter = ctx.createBiquadFilter();
      squealFilter.type = 'bandpass';
      squealFilter.frequency.value = 1050;
      squealFilter.Q.value = 4.0;
      const squealGain = ctx.createGain();
      squealGain.gain.value = 0;

      squealOsc.connect(squealFilter);
      squealFilter.connect(squealGain);
      squealGain.connect(master);
      squealOsc.start();

      this.brakeNoiseFilter = brakeFilter;
      this.brakeNoiseGain = brakeGain;
      this.brakeSquealOsc = squealOsc;
      this.brakeSquealGain = squealGain;

      // 4. Dual-Tone Steering Wheel Center Horn
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 820;
      hornFilter.Q.value = 1.1;

      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;

      const hornOsc1 = ctx.createOscillator();
      hornOsc1.type = 'sawtooth';
      hornOsc1.frequency.value = 410;

      const hornOsc2 = ctx.createOscillator();
      hornOsc2.type = 'sawtooth';
      hornOsc2.frequency.value = 515;

      hornOsc1.connect(hornFilter);
      hornOsc2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);

      hornOsc1.start();
      hornOsc2.start();

      this.hornOsc1 = hornOsc1;
      this.hornOsc2 = hornOsc2;
      this.hornGain = hornGain;

      // 5. Police Patrol Rapid "Taay-Taay-Taay-Taay" Dual-Horn Siren
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'sawtooth';
      sirenOsc.frequency.value = 760;
      const sirenOsc2 = ctx.createOscillator();
      sirenOsc2.type = 'square';
      sirenOsc2.frequency.value = 764;
      const sirenOsc2Gain = ctx.createGain();
      sirenOsc2Gain.gain.value = 0.35;

      const sirenFilter = ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 1280;
      sirenFilter.Q.value = 1.6;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;

      sirenOsc.connect(sirenFilter);
      sirenOsc2.connect(sirenOsc2Gain);
      sirenOsc2Gain.connect(sirenFilter);
      sirenFilter.connect(sirenGain);
      sirenGain.connect(master);
      sirenOsc.start();
      sirenOsc2.start();
      this.sirenOsc = sirenOsc;
      this.sirenOsc2 = sirenOsc2;
      this.sirenGain = sirenGain;

      // 6. Procedural Rain Shower & Distant City Traffic Hum
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1950;
      rainFilter.Q.value = 0.55;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.noiseSources.push(rainSrc);
      this.rainNoiseFilter = rainFilter;
      this.rainNoiseGain = rainGain;

      const citySrc = ctx.createBufferSource();
      citySrc.buffer = noiseBuf;
      citySrc.loop = true;
      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = 'lowpass';
      cityFilter.frequency.value = 240;
      cityFilter.Q.value = 0.8;
      const cityGain = ctx.createGain();
      cityGain.gain.value = 0;
      citySrc.connect(cityFilter);
      cityFilter.connect(cityGain);
      cityGain.connect(master);
      citySrc.start();
      this.noiseSources.push(citySrc);
      this.cityHumFilter = cityFilter;
      this.cityHumGain = cityGain;

      this.started = true;
    } catch {
      // Ignore Web Audio restrictions
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.46, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setEnvironmentAudio(rainFactor: number, isInCity: boolean, speedKmh: number) {
    if (!this.started || !this.ctx || !this.rainNoiseGain || !this.cityHumGain) return;
    const now = this.ctx.currentTime;
    const rainVol = this.muted ? 0 : Math.min(0.16, rainFactor * 0.14);
    if (this.rainNoiseFilter) {
      this.rainNoiseFilter.frequency.setTargetAtTime(1650 + Math.min(700, speedKmh * 10), now, 0.12);
    }
    this.rainNoiseGain.gain.setTargetAtTime(rainVol, now, 0.15);

    const cityVol = this.muted ? 0 : isInCity ? 0.045 : 0.014;
    if (this.cityHumFilter) {
      this.cityHumFilter.frequency.setTargetAtTime(isInCity ? 260 : 170, now, 0.25);
    }
    this.cityHumGain.gain.setTargetAtTime(cityVol, now, 0.25);
  }

  public setHorn(active: boolean, freqs: [number, number] = [410, 515]) {
    if (active && !this.started) {
      this.init();
    }
    this.hornActive = active;
    if (!this.started || !this.ctx || !this.hornGain || !this.hornOsc1 || !this.hornOsc2) return;
    const now = this.ctx.currentTime;
    if (active && !this.muted) {
      this.hornOsc1.frequency.setValueAtTime(freqs[0], now);
      this.hornOsc2.frequency.setValueAtTime(freqs[1], now);
      this.hornGain.gain.setTargetAtTime(0.24, now, 0.015);
    } else {
      this.hornGain.gain.setTargetAtTime(0.0, now, 0.03);
    }
  }

  public isHornOn(): boolean {
    return this.hornActive;
  }

  private playBrakeBite(speedKmh: number) {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.09);
    const amp = Math.min(0.22, 0.06 + (speedKmh / 100) * 0.14);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public update(
    rpm: number,
    throttle: number,
    speedKmh: number,
    slip: number,
    isMud: boolean,
    isBraking = false,
    isAsphalt = false
  ) {
    if (!this.started || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;

    const normRpm = Math.max(0, Math.min(1, (rpm - 800) / 5700));
    const baseFreq = 36 + normRpm * 104;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(150 + normRpm * 380 + throttle * 160, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.06 + throttle * 0.09 + normRpm * 0.05, now, 0.06);

    if (this.mudNoiseGain && this.mudNoiseFilter) {
      const tireActivity = Math.min(1, (speedKmh / 55) * 0.45 + slip * 0.75);
      this.mudNoiseFilter.frequency.setTargetAtTime(isMud ? 260 : isAsphalt ? 820 : 620, now, 0.08);
      this.mudNoiseGain.gain.setTargetAtTime(
        tireActivity * (isMud ? 0.14 : isAsphalt ? 0.04 : 0.06),
        now,
        0.06
      );
    }

    // Brake Friction & Tire Screech Sound when Braking at speed
    const activeBrakeSound = isBraking && speedKmh > 4;
    if (activeBrakeSound && !this.wasBraking) {
      this.playBrakeBite(speedKmh);
    }
    this.wasBraking = activeBrakeSound;

    if (this.brakeNoiseGain && this.brakeNoiseFilter && this.brakeSquealOsc && this.brakeSquealGain) {
      if (activeBrakeSound) {
        const speedNorm = Math.min(1, speedKmh / 75);
        this.brakeNoiseFilter.frequency.setTargetAtTime(
          isAsphalt ? 1650 + speedNorm * 750 : 760 + speedNorm * 450,
          now,
          0.04
        );
        this.brakeNoiseGain.gain.setTargetAtTime(0.11 + speedNorm * 0.18, now, 0.04);

        this.brakeSquealOsc.frequency.setTargetAtTime(
          isAsphalt ? 880 + speedNorm * 420 : 520 + speedNorm * 180,
          now,
          0.05
        );
        this.brakeSquealGain.gain.setTargetAtTime(
          isAsphalt ? 0.045 + speedNorm * 0.065 : 0.015 + speedNorm * 0.025,
          now,
          0.04
        );
      } else {
        this.brakeNoiseGain.gain.setTargetAtTime(0, now, 0.05);
        this.brakeSquealGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }
  }

  public playPedestrianScream(gender: 'man' | 'woman', strength = 0.8) {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const volScale = Math.min(1, Math.max(0.45, strength));

    // 1. Body Impact Thud
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(125, now);
    thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.13);
    thudGain.gain.setValueAtTime(0.32 * volScale, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.16);

    // 2. Formant-Shaped Human Scream / Shout
    const vOsc1 = this.ctx.createOscillator();
    const vOsc2 = this.ctx.createOscillator();
    vOsc1.type = 'sawtooth';
    vOsc2.type = 'triangle';

    const startPitch = gender === 'woman' ? 560 : 210;
    const peakPitch = gender === 'woman' ? 790 : 315;
    const endPitch = gender === 'woman' ? 320 : 125;

    vOsc1.frequency.setValueAtTime(startPitch, now + 0.01);
    vOsc1.frequency.linearRampToValueAtTime(peakPitch, now + 0.07);
    vOsc1.frequency.exponentialRampToValueAtTime(endPitch, now + 0.52);

    vOsc2.frequency.setValueAtTime(startPitch * 1.015, now + 0.01);
    vOsc2.frequency.linearRampToValueAtTime(peakPitch * 1.02, now + 0.07);
    vOsc2.frequency.exponentialRampToValueAtTime(endPitch * 0.99, now + 0.52);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(gender === 'woman' ? 1480 : 880, now);
    formant.frequency.linearRampToValueAtTime(gender === 'woman' ? 1120 : 620, now + 0.5);
    formant.Q.value = 3.6;

    const screamGain = this.ctx.createGain();
    screamGain.gain.setValueAtTime(0.001, now);
    screamGain.gain.linearRampToValueAtTime(0.28 * volScale, now + 0.045);
    screamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);

    vOsc1.connect(formant);
    vOsc2.connect(formant);
    formant.connect(screamGain);
    screamGain.connect(this.masterGain);

    vOsc1.start(now + 0.01);
    vOsc2.start(now + 0.01);
    vOsc1.stop(now + 0.56);
    vOsc2.stop(now + 0.56);
  }

  public setPoliceSiren(active: boolean, dt: number, nearestDistM: number | null) {
    if (!this.started || !this.ctx || !this.sirenOsc || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    this.sirenActive = active;
    if (active && !this.muted) {
      // Rapid distinct "TAAY - TAAY - TAAY - TAAY" Indian police interceptor horn yelp (~4.8 blasts/sec)
      this.sirenPhase += dt * 4.85;
      const c = this.sirenPhase - Math.floor(this.sirenPhase);
      let freq = 620;
      let env = 0.5;
      if (c < 0.22) {
        // Snappy rising bark ("TAA-")
        const t = c / 0.22;
        freq = 580 + t * 590;
        env = 0.72 + t * 0.28;
      } else if (c < 0.68) {
        // Crisp falling tail ("-AAY!")
        const t = (c - 0.22) / 0.46;
        freq = 1170 - t * 480;
        env = 1.0 - t * 0.22;
      } else {
        // Brief gap between blasts so every "TAAY" hits cleanly
        const t = (c - 0.68) / 0.32;
        freq = 690 - t * 140;
        env = 0.35 * (1 - t * 0.55);
      }

      this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.008);
      if (this.sirenOsc2) {
        this.sirenOsc2.frequency.setTargetAtTime(freq * 1.006, now, 0.008);
      }
      const distAtten =
        nearestDistM === null ? 0.12 : Math.max(0.055, Math.min(0.24, 2.15 / Math.max(8, nearestDistM)));
      this.sirenGain.gain.setTargetAtTime(distAtten * env, now, 0.012);
    } else if (!this.sirenActive) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  public playTrainHorn() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [185, 233, 277]; // Authentic Indian Railway WAP locomotive twin/triple chord
    for (const freq of chord) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 680;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.08);
      g.gain.setValueAtTime(0.10, now + 0.55);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.88);
    }
  }

  public playImpact(strength: number) {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    g.gain.setValueAtTime(Math.min(0.32, strength * 0.35), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playGunshot() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sharp supersonic crack + low muzzle punch
    const punchOsc = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punchOsc.type = 'sawtooth';
    punchOsc.frequency.setValueAtTime(290, now);
    punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    punchGain.gain.setValueAtTime(0.42, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    punchOsc.connect(punchGain);
    punchGain.connect(this.masterGain);
    punchOsc.start(now);
    punchOsc.stop(now + 0.14);

    const bufLen = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650;
    filter.Q.value = 0.8;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
  }

  public playWasted() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [196, 155.56, 116.54];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const t0 = now + idx * 0.14;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, t0 + 0.55);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.58);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    });
  }

  public playPunchSwing() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playPunchHit() {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.13);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playClick(high = false) {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 720 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 380 : 220, now + 0.05);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCheckpoint(isLap = false) {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = isLap ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.07;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public dispose() {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.brakeSquealOsc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      this.sirenOsc?.stop();
      this.sirenOsc2?.stop();
      this.noiseSources.forEach((src) => src.stop());
      this.noiseSources = [];
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
