import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import {
  AppSection,
  CrowdPassthroughState,
  CrowdReactionEvent,
  CrowdTelemetry,
  DeckId,
  DeckState,
  MasterFxState,
  MixerState,
  ScenarioChallenge,
  StemMutes,
  SynthPattern,
  Track,
  TutorialLesson,
} from './types/dj';
import {
  checkCamelotCompatibility,
  generateWaveformFromPattern,
  INITIAL_TRACKS,
  VENUE_PROFILES,
} from './data/djCatalog';
import { djAudioEngine } from './audio/djAudioEngine';
import { TopBar } from './components/TopBar';
import { CrowdPassthroughStage } from './components/CrowdPassthroughStage';
import { DeckUnit } from './components/DeckUnit';
import { CenterMixer } from './components/CenterMixer';
import { LivePatternDrawer } from './components/LivePatternDrawer';
import { LinkImporterModal } from './components/LinkImporterModal';
import { PlaylistsView } from './components/PlaylistsView';
import { TutorialsView } from './components/TutorialsView';
import { ScenariosView } from './components/ScenariosView';
import { ActiveSessionBanner } from './components/ActiveSessionBanner';
import { StemStackView } from './components/StemStackView';

// three.js is large, so it loads only when the VR page is opened.
const VrStudioView = lazy(() => import('./components/VrStudioView'));

const STORAGE_KEYS = {
  CUSTOM_TRACKS: 'pulsedeck_custom_tracks_v1',
  COMPLETED_TUTORIALS: 'pulsedeck_tutorials_done_v1',
  COMPLETED_SCENARIOS: 'pulsedeck_scenarios_done_v1',
};

function createInitialDeck(id: DeckId, track: Track): DeckState {
  return {
    id,
    track,
    isPlaying: false,
    currentTime: 0,
    duration: track.durationSec,
    pitchPercent: 0,
    effectiveBpm: track.bpm,
    volume: 0.85,
    eqHigh: 0,
    eqMid: 0,
    eqLow: 0,
    killHigh: false,
    killMid: false,
    killLow: false,
    filter: 0,
    loopActive: false,
    loopBars: 4,
    cueTime: 0,
    activeStep: 0,
    stemMutes: { kick: false, perc: false, bass: false, synth: false },
    audioMode: track.audioUrl ? 'stream' : 'synth',
    audioError: null,
  };
}

function nowTimeStr(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>(
    new URLSearchParams(window.location.search).has('jam') ? 'stems' : 'studio',
  );
  const [importerOpen, setImporterOpen] = useState(false);
  const [patternDeckId, setPatternDeckId] = useState<DeckId | null>(null);

  // Track library (built-in + persisted custom imports)
  const [tracks, setTracks] = useState<Track[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_TRACKS);
      if (saved) {
        const parsed = JSON.parse(saved) as Track[];
        if (Array.isArray(parsed)) {
          // Drop blob URLs from previous browser sessions so they fall back gracefully
          const sanitized = parsed.map((t) =>
            t.audioUrl?.startsWith('blob:') ? { ...t, audioUrl: undefined } : t
          );
          return [...sanitized, ...INITIAL_TRACKS];
        }
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_TRACKS;
  });

  const [deckA, setDeckA] = useState<DeckState>(() =>
    createInitialDeck('A', INITIAL_TRACKS[0])
  );
  const [deckB, setDeckB] = useState<DeckState>(() =>
    createInitialDeck('B', INITIAL_TRACKS[1])
  );

  const [mixer, setMixer] = useState<MixerState>({
    crossfader: -1,
    crossfaderCurve: 'blend',
    masterVolume: 0.85,
    fx: { echo: false, reverb: false, hpfWash: false, brake: false },
  });

  const [passthrough, setPassthrough] = useState<CrowdPassthroughState>({
    venueId: 'warehouse',
    enabled: true,
    roomWetMix: 0.42,
    crowdVolume: 0.36,
  });

  const [levels, setLevels] = useState({ deckA: 0, deckB: 0, master: 0 });

  const [telemetry, setTelemetry] = useState<CrowdTelemetry>({
    energy: 52,
    grooveLock: 84,
    bassBalance: 96,
    harmonicStatus: 'solo',
    floorMood: 'Idle',
    reactions: [],
  });

  // Tutorials & Scenarios progress
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.COMPLETED_TUTORIALS);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [completedScenarios, setCompletedScenarios] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.COMPLETED_SCENARIOS);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [activeTutorial, setActiveTutorial] = useState<TutorialLesson | null>(null);
  const [tutorialStepsDone, setTutorialStepsDone] = useState<string[]>([]);
  const [activeScenario, setActiveScenario] = useState<ScenarioChallenge | null>(null);
  const [scenarioObjectivesDone, setScenarioObjectivesDone] = useState<string[]>([]);
  const [scenarioTwistAlert, setScenarioTwistAlert] = useState<string | null>(null);

  // Refs for real-time loops & gesture milestone detection
  const filterSweepArmedRef = useRef(false);
  const patternEditedRef = useRef(false);
  const lastReactionMsgRef = useRef('');
  const lastCheerTsRef = useRef(0);
  const scenarioStartTsRef = useRef<number | null>(null);
  const scenarioTwistFiredRef = useRef(false);

  const deckARef = useRef(deckA);
  const deckBRef = useRef(deckB);
  const mixerRef = useRef(mixer);
  const passthroughRef = useRef(passthrough);
  deckARef.current = deckA;
  deckBRef.current = deckB;
  mixerRef.current = mixer;
  passthroughRef.current = passthrough;

  const pushReaction = useCallback(
    (message: string, tone: CrowdReactionEvent['tone']) => {
      if (lastReactionMsgRef.current === message) return;
      lastReactionMsgRef.current = message;
      setTelemetry((prev) => ({
        ...prev,
        reactions: [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: nowTimeStr(),
            message,
            tone,
          },
          ...prev.reactions.slice(0, 6),
        ],
      }));
    },
    []
  );

  // Sync Web Audio Engine whenever deck, mixer, or passthrough changes
  useEffect(() => {
    if (deckA.isPlaying || deckB.isPlaying) {
      djAudioEngine.syncDeckState(deckA);
      djAudioEngine.syncDeckState(deckB);
      djAudioEngine.syncMixerState(mixer);
      djAudioEngine.syncPassthroughState(passthrough);
    }
  }, [deckA, deckB, mixer, passthrough]);

  // Also ensure pause & passthrough changes sync immediately
  useEffect(() => {
    djAudioEngine.syncPassthroughState(passthrough);
  }, [passthrough]);

  useEffect(() => {
    djAudioEngine.setCrowdEnergyFactor(telemetry.energy);
  }, [telemetry.energy]);

  // Real-time UI animation loop (levels, playhead time, active step)
  useEffect(() => {
    let rafId = 0;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      if (now - lastUiUpdate >= 45) {
        lastUiUpdate = now;
        const lv = djAudioEngine.getLevels();
        setLevels(lv);

        if (deckARef.current.isPlaying) {
          const tA = djAudioEngine.getDeckTime('A');
          const sA = djAudioEngine.getDeckStep('A');
          setDeckA((prev) =>
            prev.isPlaying ? { ...prev, currentTime: tA, activeStep: sA } : prev
          );
        }
        if (deckBRef.current.isPlaying) {
          const tB = djAudioEngine.getDeckTime('B');
          const sB = djAudioEngine.getDeckStep('B');
          setDeckB((prev) =>
            prev.isPlaying ? { ...prev, currentTime: tB, activeStep: sB } : prev
          );
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Live Crowd Simulation Physics Loop (every 600ms)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const a = deckARef.current;
      const b = deckBRef.current;
      const mx = mixerRef.current;
      const pt = passthroughRef.current;
      const venue = VENUE_PROFILES.find((v) => v.id === pt.venueId) || VENUE_PROFILES[0];

      const audibleA = a.isPlaying && a.volume > 0.08 && mx.crossfader < 0.92;
      const audibleB = b.isPlaying && b.volume > 0.08 && mx.crossfader > -0.92;
      const bothAudible = audibleA && audibleB;

      // Track filter sweep arming for drop detection
      if (a.filter > 0.42 || b.filter > 0.42 || mx.fx.hpfWash) {
        filterSweepArmedRef.current = true;
      }

      if (!audibleA && !audibleB) {
        setTelemetry((prev) => ({
          ...prev,
          energy: Math.max(18, prev.energy - 1.8),
          grooveLock: Math.max(20, prev.grooveLock - 2),
          bassBalance: 100,
          harmonicStatus: 'solo',
          floorMood: 'Idle',
        }));
        return;
      }

      // Compute BPM alignment & Harmonic fit
      const bpmDiff = Math.abs(a.effectiveBpm - b.effectiveBpm);
      let harmonicStatus: CrowdTelemetry['harmonicStatus'] = 'solo';
      let grooveLock = 90;
      let bassBalance = 96;

      if (bothAudible) {
        harmonicStatus = checkCamelotCompatibility(a.track.camelotKey, b.track.camelotKey);
        if (bpmDiff <= 0.8) grooveLock = 96;
        else if (bpmDiff <= 2.0) grooveLock = 80;
        else if (bpmDiff <= 4.0) grooveLock = 56;
        else grooveLock = 28;

        // Check low-end clash (both lows full while blended near center)
        const lowA = a.killLow ? -40 : a.eqLow;
        const lowB = b.killLow ? -40 : b.eqLow;
        const centerBlend = Math.abs(mx.crossfader) < 0.55;
        if (centerBlend && lowA > -6 && lowB > -6) {
          bassBalance = 36;
          pushReaction('Double bassline clash on the floor — cut one deck Low EQ.', 'warning');
        } else if (centerBlend && (lowA <= -10 || lowB <= -10)) {
          bassBalance = 94;
          if (bpmDiff <= 1.2) {
            pushReaction('Clean bass-swap blend — front row locked in!', 'positive');
          }
        } else {
          bassBalance = 82;
        }

        if (bpmDiff > 3.5) {
          pushReaction(
            `Tempo clash (${bpmDiff.toFixed(1)} BPM off) — floor losing rhythm!`,
            'warning'
          );
        } else if (harmonicStatus === 'matched' || harmonicStatus === 'compatible') {
          if (bpmDiff <= 1.2 && bassBalance >= 80) {
            pushReaction(
              `Harmonic lock (${a.track.camelotKey} → ${b.track.camelotKey}) — crowd cheering!`,
              'positive'
            );
          }
        }
      } else {
        const activeDeck = audibleA ? a : b;
        const [minV, maxV] = venue.preferredBpmRange;
        const inVenueRange =
          activeDeck.effectiveBpm >= minV - 3 && activeDeck.effectiveBpm <= maxV + 3;
        grooveLock = inVenueRange ? 92 : 76;
        bassBalance = activeDeck.killLow || activeDeck.eqLow < -14 ? 65 : 95;
      }

      // Detect clean drop release after filter sweep
      let dropBonus = 0;
      if (
        filterSweepArmedRef.current &&
        Math.abs(a.filter) <= 0.12 &&
        Math.abs(b.filter) <= 0.12 &&
        !mx.fx.hpfWash
      ) {
        filterSweepArmedRef.current = false;
        dropBonus = 8;
        pushReaction('Huge filter drop release — hands up across the venue!', 'positive');
        if (Date.now() - lastCheerTsRef.current > 4500) {
          lastCheerTsRef.current = Date.now();
          djAudioEngine.triggerCrowdCheer(0.85);
        }
      }

      // Calculate target energy
      const activeTrackEnergy = bothAudible
        ? (a.track.energy + b.track.energy) * 5
        : (audibleA ? a.track.energy : b.track.energy) * 10;

      const qualityFactor =
        grooveLock * 0.45 +
        bassBalance * 0.3 +
        (harmonicStatus === 'clash' ? 40 : 95) * 0.25;
      const targetEnergy = Math.min(
        98,
        Math.max(25, activeTrackEnergy * 0.52 + qualityFactor * 0.48 + dropBonus)
      );

      setTelemetry((prev) => {
        const nextEnergy = Math.min(
          100,
          Math.max(15, prev.energy + (targetEnergy - prev.energy) * 0.18 + dropBonus * 0.5)
        );
        const floorMood: CrowdTelemetry['floorMood'] =
          nextEnergy >= 84
            ? 'Electric'
            : nextEnergy >= 68
              ? 'Locked In'
              : nextEnergy >= 48
                ? 'Warming Up'
                : 'Restless';

        if (nextEnergy >= 86 && prev.energy < 86 && Date.now() - lastCheerTsRef.current > 6000) {
          lastCheerTsRef.current = Date.now();
          djAudioEngine.triggerCrowdCheer(0.75);
        }

        return {
          ...prev,
          energy: nextEnergy,
          grooveLock,
          bassBalance,
          harmonicStatus,
          floorMood,
        };
      });
    }, 600);

    return () => window.clearInterval(interval);
  }, [pushReaction]);

  // Real-time Interactive Tutorial Step Evaluator
  useEffect(() => {
    if (!activeTutorial) return;

    const newlyCompleted: string[] = [...tutorialStepsDone];
    const mark = (id: string) => {
      if (!newlyCompleted.includes(id)) newlyCompleted.push(id);
    };

    const bpmDiff = Math.abs(deckA.effectiveBpm - deckB.effectiveBpm);
    const fxActive = mixer.fx.echo || mixer.fx.reverb;

    if (activeTutorial.id === 'tut-beatmatch') {
      if (deckA.isPlaying) mark('bm-1');
      if (newlyCompleted.includes('bm-1') && bpmDiff <= 1.0) mark('bm-2');
      if (
        newlyCompleted.includes('bm-2') &&
        deckB.isPlaying &&
        Math.abs(mixer.crossfader) <= 0.28
      ) {
        mark('bm-3');
      }
    } else if (activeTutorial.id === 'tut-bass-swap') {
      if (deckA.isPlaying && (deckB.eqLow <= -12 || deckB.killLow)) mark('eq-1');
      if (
        newlyCompleted.includes('eq-1') &&
        deckB.isPlaying &&
        Math.abs(mixer.crossfader) <= 0.35
      ) {
        mark('eq-2');
      }
      if (
        newlyCompleted.includes('eq-2') &&
        !deckB.killLow &&
        deckB.eqLow >= -3 &&
        (deckA.killLow || deckA.eqLow <= -12)
      ) {
        mark('eq-3');
      }
    } else if (activeTutorial.id === 'tut-filter-drop') {
      if (deckA.isPlaying && passthrough.enabled) mark('fx-1');
      if (newlyCompleted.includes('fx-1') && deckA.filter >= 0.45 && fxActive) mark('fx-2');
      if (
        newlyCompleted.includes('fx-2') &&
        Math.abs(deckA.filter) <= 0.12 &&
        !mixer.fx.echo &&
        !mixer.fx.reverb
      ) {
        mark('fx-3');
      }
    } else if (activeTutorial.id === 'tut-harmonic') {
      if (deckA.isPlaying && deckB.isPlaying && bpmDiff <= 1.5) mark('hm-1');
      if (newlyCompleted.includes('hm-1') && passthrough.enabled && passthrough.roomWetMix >= 0.55) {
        mark('hm-2');
      }
      if (newlyCompleted.includes('hm-2') && mixer.crossfader >= 0.75) mark('hm-3');
    } else if (activeTutorial.id === 'tut-live-sculpt') {
      if (deckA.isPlaying && deckB.isPlaying && bpmDiff <= 1.5) mark('ls-1');
      if (newlyCompleted.includes('ls-1') && patternEditedRef.current) mark('ls-2');
      if (newlyCompleted.includes('ls-2') && Math.abs(mixer.crossfader) <= 0.35) mark('ls-3');
    }

    if (newlyCompleted.length !== tutorialStepsDone.length) {
      setTutorialStepsDone(newlyCompleted);
      const allDone = activeTutorial.steps.every((s) => newlyCompleted.includes(s.id));
      if (allDone && !completedTutorials.includes(activeTutorial.id)) {
        const nextList = [...completedTutorials, activeTutorial.id];
        setCompletedTutorials(nextList);
        localStorage.setItem(STORAGE_KEYS.COMPLETED_TUTORIALS, JSON.stringify(nextList));
        djAudioEngine.triggerCrowdCheer(0.9);
      }
    }
  }, [
    activeTutorial,
    tutorialStepsDone,
    completedTutorials,
    deckA,
    deckB,
    mixer,
    passthrough,
  ]);

  // Real-time Scenario Objectives & Timed Twist Events Evaluator
  useEffect(() => {
    if (!activeScenario) return;

    // Fire timed venue twist once when playing
    if (
      activeScenario.twistAtSeconds &&
      !scenarioTwistFiredRef.current &&
      (deckA.isPlaying || deckB.isPlaying)
    ) {
      if (scenarioStartTsRef.current === null) {
        scenarioStartTsRef.current = Date.now();
      }
      const elapsedSec = (Date.now() - scenarioStartTsRef.current) / 1000;
      if (elapsedSec >= activeScenario.twistAtSeconds) {
        scenarioTwistFiredRef.current = true;
        setScenarioTwistAlert(activeScenario.twistMessage || 'Live floor shift detected!');
        pushReaction(activeScenario.twistMessage || 'Live floor shift!', 'warning');

        if (activeScenario.twistEvent === 'bpm-drift') {
          setDeckA((prev) => ({
            ...prev,
            pitchPercent: 4.5,
            effectiveBpm: Number((prev.track.bpm * 1.045).toFixed(1)),
          }));
        } else if (activeScenario.twistEvent === 'energy-dip') {
          setTelemetry((prev) => ({ ...prev, energy: Math.max(30, prev.energy - 10) }));
        }
      }
    }

    const done: string[] = [...scenarioObjectivesDone];
    const mark = (id: string) => {
      if (!done.includes(id)) done.push(id);
    };
    const bpmDiff = Math.abs(deckA.effectiveBpm - deckB.effectiveBpm);

    if (activeScenario.id === 'scen-rooftop-sunset') {
      if (deckA.isPlaying && bpmDiff <= 1.5) mark('rooftop-1');
      if (
        deckA.isPlaying &&
        deckB.isPlaying &&
        Math.abs(mixer.crossfader) <= 0.45 &&
        telemetry.bassBalance >= 75
      ) {
        mark('rooftop-2');
      }
      if (deckB.isPlaying && mixer.crossfader >= 0.65 && telemetry.energy >= 78) {
        mark('rooftop-3');
      }
    } else if (activeScenario.id === 'scen-warehouse-peak') {
      if (passthrough.enabled && passthrough.roomWetMix >= 0.4) mark('wh-1');
      if (
        filterSweepArmedRef.current === false &&
        (deckA.isPlaying || deckB.isPlaying) &&
        (deckA.filter >= 0.4 || deckB.filter >= 0.4)
      ) {
        // armed
      }
      if (telemetry.reactions.some((r) => r.message.includes('filter drop release'))) {
        mark('wh-2');
      }
      if (telemetry.energy >= 86 && (deckA.isPlaying || deckB.isPlaying)) mark('wh-3');
    } else if (activeScenario.id === 'scen-wedding-rescue') {
      if (deckB.isPlaying && mixer.crossfader >= 0.65) mark('wed-1');
      if (
        done.includes('wed-1') &&
        (bpmDiff <= 1.8 || mixer.crossfaderCurve === 'cut' || !deckA.isPlaying)
      ) {
        mark('wed-2');
      }
      if (telemetry.energy >= 75) mark('wed-3');
    } else if (activeScenario.id === 'scen-festival-recovery') {
      if (mixer.fx.echo || mixer.fx.reverb) mark('fest-1');
      if (deckB.isPlaying && bpmDiff <= 1.5 && mixer.crossfader >= 0.7) mark('fest-2');
      if (done.includes('fest-2') && telemetry.energy >= 80) mark('fest-3');
    }

    if (done.length !== scenarioObjectivesDone.length) {
      setScenarioObjectivesDone(done);
      const allCleared = activeScenario.objectives.every((o) => done.includes(o.id));
      if (allCleared && !completedScenarios.includes(activeScenario.id)) {
        const nextList = [...completedScenarios, activeScenario.id];
        setCompletedScenarios(nextList);
        localStorage.setItem(STORAGE_KEYS.COMPLETED_SCENARIOS, JSON.stringify(nextList));
        djAudioEngine.triggerCrowdCheer(1.0);
        pushReaction('Gig objective complete — venue erupting!', 'positive');
      }
    }
  }, [
    activeScenario,
    scenarioObjectivesDone,
    completedScenarios,
    deckA,
    deckB,
    mixer,
    passthrough,
    telemetry,
    pushReaction,
  ]);

  // Deck action handlers
  const loadTrackToDeck = useCallback((deckId: DeckId, track: Track) => {
    djAudioEngine.initIfNeeded();
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({
      ...createInitialDeck(deckId, track),
      volume: prev.volume,
    }));
    djAudioEngine.loadTrack(
      deckId,
      track,
      (err) => {
        setter((prev) => ({ ...prev, audioError: err }));
      },
      (realDur) => {
        setter((prev) => ({ ...prev, duration: realDur }));
      }
    );
  }, []);

  const handleTogglePlay = (id: DeckId) => {
    djAudioEngine.initIfNeeded();
    const target = id === 'A' ? deckA : deckB;
    const setter = id === 'A' ? setDeckA : setDeckB;

    // Ensure audio engine has the deck's current track loaded on first play
    if (!target.isPlaying && target.currentTime === 0) {
      djAudioEngine.loadTrack(
        id,
        target.track,
        (err) => setter((prev) => ({ ...prev, audioError: err })),
        (realDur) => setter((prev) => ({ ...prev, duration: realDur }))
      );
    }

    const nextDeck = { ...target, isPlaying: !target.isPlaying };
    setter(nextDeck);
    djAudioEngine.syncDeckState(nextDeck);
    djAudioEngine.syncMixerState(mixer);
    djAudioEngine.syncPassthroughState(passthrough);
  };

  const handleCue = (id: DeckId) => {
    const target = id === 'A' ? deckA : deckB;
    const setter = id === 'A' ? setDeckA : setDeckB;
    const nextDeck = { ...target, isPlaying: false, currentTime: target.cueTime };
    djAudioEngine.seekDeck(id, target.cueTime);
    djAudioEngine.syncDeckState(nextDeck);
    setter(nextDeck);
  };

  const handleSync = (id: DeckId) => {
    const sourceDeck = id === 'A' ? deckB : deckA;
    const targetDeck = id === 'A' ? deckA : deckB;
    const setter = id === 'A' ? setDeckA : setDeckB;

    const targetBpm = sourceDeck.effectiveBpm;
    const rawPitch = ((targetBpm - targetDeck.track.bpm) / targetDeck.track.bpm) * 100;
    const clampedPitch = Math.max(-10, Math.min(10, Number(rawPitch.toFixed(1))));
    const effectiveBpm = Number((targetDeck.track.bpm * (1 + clampedPitch / 100)).toFixed(1));

    const nextDeck = { ...targetDeck, pitchPercent: clampedPitch, effectiveBpm };
    setter(nextDeck);
    djAudioEngine.syncDeckState(nextDeck);
  };

  const handleSeek = (id: DeckId, seconds: number) => {
    djAudioEngine.seekDeck(id, seconds);
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({ ...prev, currentTime: seconds }));
  };

  const handleNudge = (id: DeckId, deltaSec: number) => {
    djAudioEngine.nudgeDeck(id, deltaSec);
    const newT = djAudioEngine.getDeckTime(id);
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({ ...prev, currentTime: newT }));
  };

  const handlePitchChange = (id: DeckId, pitch: number) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const effectiveBpm = Number((prev.track.bpm * (1 + pitch / 100)).toFixed(1));
      const updated = { ...prev, pitchPercent: pitch, effectiveBpm };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleToggleLoop = (id: DeckId) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const nextActive = !prev.loopActive;
      djAudioEngine.setLoopAnchor(id, nextActive, prev.loopBars);
      return { ...prev, loopActive: nextActive };
    });
  };

  const handleLoopBarsChange = (id: DeckId, bars: 1 | 2 | 4 | 8) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      djAudioEngine.setLoopAnchor(id, prev.loopActive, bars);
      return { ...prev, loopBars: bars };
    });
  };

  const handleTriggerHotCue = (id: DeckId, index: number, setNew: boolean) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      if (setNew) {
        const nextCues = [...prev.track.cuePoints];
        nextCues[index] = Math.round(prev.currentTime);
        return {
          ...prev,
          track: { ...prev.track, cuePoints: nextCues },
        };
      }
      const targetSec = prev.track.cuePoints[index] ?? 0;
      djAudioEngine.seekDeck(id, targetSec);
      return { ...prev, currentTime: targetSec, cueTime: targetSec };
    });
  };

  const handleDeckEqChange = (
    id: DeckId,
    band: 'eqHigh' | 'eqMid' | 'eqLow',
    value: number
  ) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const updated = { ...prev, [band]: value };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleDeckKillToggle = (
    id: DeckId,
    band: 'killHigh' | 'killMid' | 'killLow'
  ) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const updated = { ...prev, [band]: !prev[band] };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleDeckFilterChange = (id: DeckId, value: number) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const updated = { ...prev, filter: value };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleDeckVolumeChange = (id: DeckId, value: number) => {
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const updated = { ...prev, volume: value };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleUpdatePattern = (id: DeckId, pattern: SynthPattern) => {
    patternEditedRef.current = true;
    const setter = id === 'A' ? setDeckA : setDeckB;
    djAudioEngine.updatePattern(id, pattern);
    const nextWaveform = generateWaveformFromPattern(pattern, id === 'A' ? 11 : 23);
    setter((prev) => ({
      ...prev,
      track: { ...prev.track, pattern, waveform: nextWaveform },
    }));
  };

  const handleToggleStemMute = (id: DeckId, stem: keyof StemMutes) => {
    patternEditedRef.current = true;
    const setter = id === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const updated = {
        ...prev,
        stemMutes: { ...prev.stemMutes, [stem]: !prev.stemMutes[stem] },
      };
      djAudioEngine.syncDeckState(updated);
      return updated;
    });
  };

  const handleImportTrack = (track: Track, loadToDeck?: DeckId) => {
    setTracks((prev) => {
      const next = [track, ...prev];
      try {
        const customOnly = next.filter((t) => t.id.startsWith('custom-'));
        localStorage.setItem(STORAGE_KEYS.CUSTOM_TRACKS, JSON.stringify(customOnly));
      } catch {
        // ignore storage quota
      }
      return next;
    });

    if (loadToDeck) {
      loadTrackToDeck(loadToDeck, track);
      setActiveSection('studio');
      pushReaction(`Loaded "${track.title}" onto Deck ${loadToDeck}.`, 'neutral');
    }
  };

  const handleStartTutorial = (lesson: TutorialLesson) => {
    const trackA = tracks.find((t) => t.id === lesson.recommendedDeckAId) || tracks[0];
    const trackB = tracks.find((t) => t.id === lesson.recommendedDeckBId) || tracks[1];
    loadTrackToDeck('A', trackA);
    loadTrackToDeck('B', trackB);
    setMixer((prev) => ({ ...prev, crossfader: -1, fx: { echo: false, reverb: false, hpfWash: false, brake: false } }));
    setPassthrough((prev) => ({ ...prev, venueId: lesson.recommendedVenueId, enabled: true }));
    setActiveScenario(null);
    setScenarioTwistAlert(null);
    setActiveTutorial(lesson);
    setTutorialStepsDone([]);
    patternEditedRef.current = false;
    setActiveSection('studio');
  };

  const handleLaunchScenario = (scenario: ScenarioChallenge) => {
    const trackA = tracks.find((t) => t.id === scenario.deckATrackId) || tracks[0];
    const trackB = tracks.find((t) => t.id === scenario.deckBTrackId) || tracks[1];
    loadTrackToDeck('A', trackA);
    loadTrackToDeck('B', trackB);
    setMixer((prev) => ({ ...prev, crossfader: -1, fx: { echo: false, reverb: false, hpfWash: false, brake: false } }));
    setPassthrough((prev) => ({ ...prev, venueId: scenario.venueId, enabled: true, roomWetMix: 0.45 }));
    setTelemetry((prev) => ({
      ...prev,
      energy: scenario.startingEnergy,
      reactions: [
        {
          id: `start-${Date.now()}`,
          timestamp: nowTimeStr(),
          message: `Stage live at ${VENUE_PROFILES.find((v) => v.id === scenario.venueId)?.name}. Press Play on Deck A to begin.`,
          tone: 'neutral',
        },
      ],
    }));
    setActiveTutorial(null);
    setActiveScenario(scenario);
    setScenarioObjectivesDone([]);
    setScenarioTwistAlert(null);
    scenarioStartTsRef.current = null;
    scenarioTwistFiredRef.current = false;
    setActiveSection('studio');
  };

  const activeBpm = deckA.isPlaying
    ? deckA.effectiveBpm
    : deckB.isPlaying
      ? deckB.effectiveBpm
      : deckA.effectiveBpm;

  const isAnyPlaying = deckA.isPlaying || deckB.isPlaying;

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100 flex flex-col">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenImporter={() => setImporterOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-5">
        {activeSection === 'studio' && (
          <div className="space-y-4">
            <ActiveSessionBanner
              activeTutorial={activeTutorial}
              tutorialCompletedSteps={tutorialStepsDone}
              activeScenario={activeScenario}
              scenarioCompletedObjectives={scenarioObjectivesDone}
              scenarioTwistAlert={scenarioTwistAlert}
              onDismiss={() => {
                setActiveTutorial(null);
                setActiveScenario(null);
                setScenarioTwistAlert(null);
              }}
            />

            <CrowdPassthroughStage
              passthrough={passthrough}
              telemetry={telemetry}
              masterLevel={levels.master}
              activeBpm={activeBpm}
              isAnyDeckPlaying={isAnyPlaying}
              onUpdatePassthrough={(patch) =>
                setPassthrough((prev) => ({ ...prev, ...patch }))
              }
              onTestCrowdCheer={() => {
                djAudioEngine.initIfNeeded();
                djAudioEngine.triggerCrowdCheer(0.9);
                pushReaction('Crowd roar auditioned through venue passthrough.', 'positive');
              }}
            />

            {/* Main 3-Column DJ Hardware Console */}
            <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px_1fr] gap-4 items-stretch">
              <DeckUnit
                deck={deckA}
                otherDeckBpm={deckB.effectiveBpm}
                level={levels.deckA}
                onTogglePlay={handleTogglePlay}
                onCue={handleCue}
                onSync={handleSync}
                onSeek={handleSeek}
                onNudge={handleNudge}
                onPitchChange={handlePitchChange}
                onToggleLoop={handleToggleLoop}
                onLoopBarsChange={handleLoopBarsChange}
                onTriggerHotCue={handleTriggerHotCue}
                onOpenPatternEditor={(id) =>
                  setPatternDeckId((prev) => (prev === id ? null : id))
                }
              />

              <CenterMixer
                deckA={deckA}
                deckB={deckB}
                mixer={mixer}
                levels={levels}
                onDeckEqChange={handleDeckEqChange}
                onDeckKillToggle={handleDeckKillToggle}
                onDeckFilterChange={handleDeckFilterChange}
                onDeckVolumeChange={handleDeckVolumeChange}
                onCrossfaderChange={(val) =>
                  setMixer((prev) => {
                    const updated = { ...prev, crossfader: val };
                    djAudioEngine.syncMixerState(updated);
                    return updated;
                  })
                }
                onCrossfaderCurveChange={(curve) =>
                  setMixer((prev) => {
                    const updated = { ...prev, crossfaderCurve: curve };
                    djAudioEngine.syncMixerState(updated);
                    return updated;
                  })
                }
                onMasterVolumeChange={(vol) =>
                  setMixer((prev) => {
                    const updated = { ...prev, masterVolume: vol };
                    djAudioEngine.syncMixerState(updated);
                    return updated;
                  })
                }
                onToggleFx={(fxKey: keyof MasterFxState) =>
                  setMixer((prev) => {
                    const updated = {
                      ...prev,
                      fx: { ...prev.fx, [fxKey]: !prev.fx[fxKey] },
                    };
                    djAudioEngine.syncMixerState(updated);
                    return updated;
                  })
                }
                onTriggerBrake={(id) => {
                  djAudioEngine.triggerVinylBrake(id);
                }}
              />

              <DeckUnit
                deck={deckB}
                otherDeckBpm={deckA.effectiveBpm}
                level={levels.deckB}
                onTogglePlay={handleTogglePlay}
                onCue={handleCue}
                onSync={handleSync}
                onSeek={handleSeek}
                onNudge={handleNudge}
                onPitchChange={handlePitchChange}
                onToggleLoop={handleToggleLoop}
                onLoopBarsChange={handleLoopBarsChange}
                onTriggerHotCue={handleTriggerHotCue}
                onOpenPatternEditor={(id) =>
                  setPatternDeckId((prev) => (prev === id ? null : id))
                }
              />
            </div>

            {patternDeckId && (
              <LivePatternDrawer
                deck={patternDeckId === 'A' ? deckA : deckB}
                onClose={() => setPatternDeckId(null)}
                onUpdatePattern={handleUpdatePattern}
                onToggleStemMute={handleToggleStemMute}
              />
            )}

            {/* Quick Crate Strip beneath console */}
            <section
              aria-label="Quick Crate Browser"
              className="rounded-lg border border-[#242933] bg-[#14171D] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#222730]">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Quick Load Crate
                  </h3>
                  <p className="text-xs text-slate-400">
                    Load any track onto Deck A or Deck B without leaving the booth · {tracks.length} tracks ready
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('playlists')}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  Open Full Playlists
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {tracks.slice(0, 8).map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-2 rounded border border-[#232833] bg-[#101318] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-100">
                        {track.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
                        <span>{track.bpm} BPM</span>
                        <span aria-hidden="true">·</span>
                        <span>{track.camelotKey}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-sans">{track.genre}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadTrackToDeck('A', track)}
                        className={`rounded border px-2 py-1 font-mono text-[10px] font-semibold transition-colors ${
                          deckA.track.id === track.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-[#2C3340] bg-[#191D25] text-slate-300 hover:text-amber-300'
                        }`}
                      >
                        A
                      </button>
                      <button
                        type="button"
                        onClick={() => loadTrackToDeck('B', track)}
                        className={`rounded border px-2 py-1 font-mono text-[10px] font-semibold transition-colors ${
                          deckB.track.id === track.id
                            ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                            : 'border-[#2C3340] bg-[#191D25] text-slate-300 hover:text-sky-300'
                        }`}
                      >
                        B
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeSection === 'stems' && <StemStackView />}

        {activeSection === 'vr' && (
          <Suspense fallback={null}>
            <VrStudioView />
          </Suspense>
        )}

        {activeSection === 'playlists' && (
          <PlaylistsView
            tracks={tracks}
            deckATrack={deckA.track}
            deckBTrack={deckB.track}
            onLoadTrack={(deckId, track) => {
              loadTrackToDeck(deckId, track);
              setActiveSection('studio');
            }}
            onOpenImporter={() => setImporterOpen(true)}
          />
        )}

        {activeSection === 'tutorials' && (
          <TutorialsView
            completedTutorialIds={completedTutorials}
            activeTutorialId={activeTutorial?.id ?? null}
            onStartTutorial={handleStartTutorial}
          />
        )}

        {activeSection === 'scenarios' && (
          <ScenariosView
            completedScenarioIds={completedScenarios}
            activeScenarioId={activeScenario?.id ?? null}
            onLaunchScenario={handleLaunchScenario}
          />
        )}
      </main>

      <LinkImporterModal
        isOpen={importerOpen}
        onClose={() => setImporterOpen(false)}
        onImportTrack={handleImportTrack}
      />
    </div>
  );
}
