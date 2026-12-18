/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Play, Pause, RotateCcw, Trophy, Settings, Volume2, VolumeX, 
  Award, BarChart2, Zap, Shield, Ghost, Star, Scissors, Turtle, 
  Smartphone, Monitor, ChevronUp, ChevronDown, ChevronLeft, ChevronRight,
  Info, Check, Sparkles, Flame, Compass, Heart, Share2, HelpCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';

// --- SOUND SYNTHESIZER (Web Audio API) ---
class RetroAudio {
  ctx: AudioContext | null = null;
  enabled: boolean = true;
  musicEnabled: boolean = false;
  musicOsc: OscillatorNode | null = null;
  musicGain: GainNode | null = null;
  musicTimer: number | null = null;

  constructor() {
    // AudioContext will be initialized on first user interaction
  }

  init() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playBeep(freq: number, type: OscillatorType, duration: number, vol = 0.1) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Ignore audio errors
    }
  }

  playEat() {
    this.playBeep(440, 'square', 0.08, 0.15);
    setTimeout(() => this.playBeep(880, 'square', 0.1, 0.15), 50);
  }

  playPowerup() {
    this.playBeep(523.25, 'triangle', 0.1, 0.2);
    setTimeout(() => this.playBeep(659.25, 'triangle', 0.1, 0.2), 80);
    setTimeout(() => this.playBeep(783.99, 'triangle', 0.15, 0.2), 160);
  }

  playCrash() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    try {
      // Noise burst or descending pitch
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.4);

      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.4);
    } catch {}
  }

  playClick() {
    this.playBeep(600, 'sine', 0.04, 0.1);
  }

  playAchievement() {
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((note, index) => {
      setTimeout(() => this.playBeep(note, 'triangle', 0.15, 0.2), index * 100);
    });
  }

  toggleMusic(enable: boolean) {
    this.musicEnabled = enable;
    if (!enable) {
      if (this.musicTimer) clearInterval(this.musicTimer);
      if (this.musicOsc) {
        try { this.musicOsc.stop(); } catch {}
        this.musicOsc = null;
      }
    } else {
      // Simple chiptune arpeggio loop
      this.init();
      const notes = [220, 261.63, 329.63, 392.00, 440, 523.25];
      let i = 0;
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = window.setInterval(() => {
        if (!this.musicEnabled) return;
        this.playBeep(notes[i % notes.length], 'square', 0.12, 0.04);
        i++;
      }, 250);
    }
  }
}

const audio = new RetroAudio();

// --- TYPES ---
type GameMode = 'CLASSIC' | 'SPEEDRUN' | 'SURVIVAL' | 'LABYRINTH' | 'ZEN';
type ColorTheme = 'CLASSIC_GREEN' | 'AMBER' | 'SYNTHWAVE' | 'GAMEBOY' | 'CYBERPUNK' | 'ARCADE_RED';
type PowerUpType = 'SPEED' | 'SLOW' | 'MULTIPLIER' | 'GHOST' | 'SHRINK' | 'SHIELD';
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

interface Point {
  x: number;
  y: number;
}

interface PowerUp {
  x: number;
  y: number;
  type: PowerUpType;
  duration: number; // ticks left on board
}

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  date?: string;
}

interface Stats {
  gamesPlayed: number;
  totalApples: number;
  totalPowerups: number;
  maxCombo: number;
  playTimeMinutes: number;
}

const GRID_SIZE = 20;

const THEMES: Record<ColorTheme, {
  name: string;
  bg: string;
  boardBg: string;
  gridColor: string;
  snakeHead: string;
  snakeBody: string;
  food: string;
  text: string;
  panel: string;
  accent: string;
  border: string;
}> = {
  CLASSIC_GREEN: {
    name: 'Phosphor Green',
    bg: 'bg-zinc-950',
    boardBg: 'bg-black',
    gridColor: 'rgba(34, 197, 94, 0.07)',
    snakeHead: 'bg-green-400 shadow-[0_0_10px_#4ade80]',
    snakeBody: 'bg-green-600',
    food: 'bg-emerald-400 shadow-[0_0_12px_#34d399]',
    text: 'text-green-400',
    panel: 'bg-zinc-900 border-green-500/30',
    accent: 'bg-green-500 hover:bg-green-400 text-black',
    border: 'border-green-500/40'
  },
  AMBER: {
    name: 'Amber Terminal',
    bg: 'bg-stone-950',
    boardBg: 'bg-stone-900',
    gridColor: 'rgba(245, 158, 11, 0.07)',
    snakeHead: 'bg-amber-400 shadow-[0_0_10px_#fbbf24]',
    snakeBody: 'bg-amber-600',
    food: 'bg-yellow-400 shadow-[0_0_12px_#facc15]',
    text: 'text-amber-400',
    panel: 'bg-stone-900 border-amber-500/30',
    accent: 'bg-amber-500 hover:bg-amber-400 text-stone-950',
    border: 'border-amber-500/40'
  },
  SYNTHWAVE: {
    name: 'Synthwave Neon',
    bg: 'bg-slate-950',
    boardBg: 'bg-purple-950/40',
    gridColor: 'rgba(236, 72, 153, 0.1)',
    snakeHead: 'bg-cyan-400 shadow-[0_0_12px_#22d3ee]',
    snakeBody: 'bg-pink-500 shadow-[0_0_8px_#ec4899]',
    food: 'bg-yellow-300 shadow-[0_0_15px_#fde047]',
    text: 'text-cyan-300',
    panel: 'bg-purple-900/40 border-pink-500/40',
    accent: 'bg-gradient-to-r from-pink-500 to-purple-600 hover:opacity-90 text-white',
    border: 'border-pink-500/40'
  },
  GAMEBOY: {
    name: 'Classic Handheld',
    bg: 'bg-[#8b956d]',
    boardBg: 'bg-[#9bbc0f]',
    gridColor: 'rgba(15, 56, 15, 0.1)',
    snakeHead: 'bg-[#0f380f]',
    snakeBody: 'bg-[#306230]',
    food: 'bg-[#0f380f]',
    text: 'text-[#0f380f]',
    panel: 'bg-[#9bbc0f] border-[#0f380f]/40',
    accent: 'bg-[#0f380f] hover:bg-[#306230] text-[#9bbc0f]',
    border: 'border-[#0f380f]/50'
  },
  CYBERPUNK: {
    name: 'Cyberpunk 2077',
    bg: 'bg-zinc-950',
    boardBg: 'bg-zinc-900',
    gridColor: 'rgba(234, 179, 8, 0.08)',
    snakeHead: 'bg-yellow-400 shadow-[0_0_12px_#facc15]',
    snakeBody: 'bg-cyan-500',
    food: 'bg-rose-500 shadow-[0_0_15px_#f43f5e]',
    text: 'text-yellow-400',
    panel: 'bg-zinc-900 border-yellow-500/40',
    accent: 'bg-yellow-400 hover:bg-yellow-300 text-black',
    border: 'border-yellow-500/50'
  },
  ARCADE_RED: {
    name: 'Arcade Crimson',
    bg: 'bg-zinc-950',
    boardBg: 'bg-zinc-900/80',
    gridColor: 'rgba(239, 68, 68, 0.08)',
    snakeHead: 'bg-red-500 shadow-[0_0_12px_#ef4444]',
    snakeBody: 'bg-rose-700',
    food: 'bg-amber-400 shadow-[0_0_12px_#fbbf24]',
    text: 'text-red-400',
    panel: 'bg-zinc-900 border-red-500/40',
    accent: 'bg-red-600 hover:bg-red-500 text-white',
    border: 'border-red-500/40'
  }
};

const INITIAL_ACHIEVEMENTS: Achievement[] = [
  { id: 'first_bite', title: 'First Bite', description: 'Eat your first apple in any mode.', icon: '🍎', unlocked: false },
  { id: 'century', title: 'Centurion', description: 'Eat 100 apples total across games.', icon: '💯', unlocked: false },
  { id: 'speed_demon', title: 'Speed Demon', description: 'Reach speed level 10 in Speed Run mode.', icon: '⚡', unlocked: false },
  { id: 'ghost_buster', title: 'Ghost Buster', description: 'Collect 5 Ghost power-ups.', icon: '👻', unlocked: false },
  { id: 'survivor', title: 'Hardened Survivor', description: 'Survive for over 3 minutes in Survival mode.', icon: '🛡️', unlocked: false },
  { id: 'maze_runner', title: 'Maze Runner', description: 'Score 40+ points in Labyrinth mode.', icon: '🌀', unlocked: false },
  { id: 'high_roller', title: 'High Roller', description: 'Score over 500 points in a single game.', icon: '🏆', unlocked: false },
  { id: 'theme_collector', title: 'Stylist', description: 'Try all 6 color themes.', icon: '🎨', unlocked: false }
];

const LABYRINTH_WALLS: Point[] = [
  // Center cross / obstacles
  { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 7, y: 5 }, { x: 12, y: 5 }, { x: 13, y: 5 }, { x: 14, y: 5 },
  { x: 5, y: 14 }, { x: 6, y: 14 }, { x: 7, y: 14 }, { x: 12, y: 14 }, { x: 13, y: 14 }, { x: 14, y: 14 },
  { x: 9, y: 8 }, { x: 10, y: 8 }, { x: 9, y: 11 }, { x: 10, y: 11 },
  { x: 3, y: 9 }, { x: 3, y: 10 }, { x: 16, y: 9 }, { x: 16, y: 10 }
];

export default function App() {
  // Navigation & Screens
  const [screen, setScreen] = useState<'TITLE' | 'PLAYING' | 'GAMEOVER' | 'PAUSED'>('TITLE');
  const [gameMode, setGameMode] = useState<GameMode>('CLASSIC');
  const [theme, setTheme] = useState<ColorTheme>('CLASSIC_GREEN');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(false);
  const [mobileControls, setMobileControls] = useState<boolean>(true);

  // Game Core State
  const [snake, setSnake] = useState<Point[]>([
    { x: 10, y: 10 },
    { x: 10, y: 11 },
    { x: 10, y: 12 }
  ]);
  const [direction, setDirection] = useState<Direction>('UP');
  const [nextDirection, setNextDirection] = useState<Direction>('UP');
  const [food, setFood] = useState<Point>({ x: 5, y: 5 });
  const [powerUp, setPowerUp] = useState<PowerUp | null>(null);
  const [obstacles, setObstacles] = useState<Point[]>([]);
  
  // Scoring & Modifiers
  const [score, setScore] = useState<number>(0);
  const [highScores, setHighScores] = useState<Record<GameMode, number>>({
    CLASSIC: 0,
    SPEEDRUN: 0,
    SURVIVAL: 0,
    LABYRINTH: 0,
    ZEN: 0
  });
  const [applesEaten, setApplesEaten] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [speedLevel, setSpeedLevel] = useState<number>(1);
  const [timeLeft, setTimeLeft] = useState<number>(60); // For Speed Run

  // Active PowerUp Effects
  const [activeEffects, setActiveEffects] = useState<{
    speed: boolean;
    slow: boolean;
    multiplier: boolean;
    ghost: boolean;
    shield: boolean;
  }>({
    speed: false,
    slow: false,
    multiplier: false,
    ghost: false,
    shield: false
  });
  const [effectTimers, setEffectTimers] = useState<{
    speed: number;
    slow: number;
    multiplier: number;
    ghost: number;
    shield: number;
  }>({ speed: 0, slow: 0, multiplier: 0, ghost: 0, shield: 0 });

  // Modals & Achievements
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showAchievements, setShowAchievements] = useState<boolean>(false);
  const [showStats, setShowStats] = useState<boolean>(false);
  const [achievements, setAchievements] = useState<Achievement[]>(INITIAL_ACHIEVEMENTS);
  const [stats, setStats] = useState<Stats>({
    gamesPlayed: 0,
    totalApples: 0,
    totalPowerups: 0,
    maxCombo: 0,
    playTimeMinutes: 0
  });
  const [unlockedPopup, setUnlockedPopup] = useState<string | null>(null);
  const [viewedThemes, setViewedThemes] = useState<string[]>(['CLASSIC_GREEN']);

  // Load persistence on mount
  useEffect(() => {
    const savedScores = localStorage.getItem('retro_snake_highscores');
    if (savedScores) {
      try { setHighScores(JSON.parse(savedScores)); } catch {}
    }
    const savedAch = localStorage.getItem('retro_snake_achievements');
    if (savedAch) {
      try { setAchievements(JSON.parse(savedAch)); } catch {}
    }
    const savedStats = localStorage.getItem('retro_snake_stats');
    if (savedStats) {
      try { setStats(JSON.parse(savedStats)); } catch {}
    }
  }, []);

  // Save High Scores
  const saveHighScore = (mode: GameMode, newScore: number) => {
    setHighScores(prev => {
      const updated = { ...prev, [mode]: Math.max(prev[mode], newScore) };
      localStorage.setItem('retro_snake_highscores', JSON.stringify(updated));
      return updated;
    });
  };

  // Unlock Achievement
  const unlockAchievement = useCallback((id: string) => {
    setAchievements(prev => {
      const target = prev.find(a => a.id === id);
      if (target && !target.unlocked) {
        audio.playAchievement();
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
        setUnlockedPopup(target.title);
        setTimeout(() => setUnlockedPopup(null), 3500);

        const updated = prev.map(a => a.id === id ? { ...a, unlocked: true } : a);
        localStorage.setItem('retro_snake_achievements', JSON.stringify(updated));
        return updated;
      }
      return prev;
    });
  }, []);

  // Track Theme view
  const handleSelectTheme = (t: ColorTheme) => {
    setTheme(t);
    audio.playClick();
    if (!viewedThemes.includes(t)) {
      const nextThemes = [...viewedThemes, t];
      setViewedThemes(nextThemes);
      if (nextThemes.length >= 6) {
        unlockAchievement('theme_collector');
      }
    }
  };

  // Spawn food avoiding snake & walls
  const generateFood = useCallback((currentSnake: Point[], currentObstacles: Point[]): Point => {
    while (true) {
      const x = Math.floor(Math.random() * GRID_SIZE);
      const y = Math.floor(Math.random() * GRID_SIZE);
      const collision = currentSnake.some(s => s.x === x && s.y === y) ||
                        currentObstacles.some(o => o.x === x && o.y === y);
      if (!collision) return { x, y };
    }
  }, []);

  // Spawn PowerUp occasionally
  const maybeSpawnPowerUp = useCallback((currentSnake: Point[], currentObstacles: Point[]) => {
    if (powerUp) return;
    if (Math.random() < 0.25) { // 25% chance per tick if none exists
      const types: PowerUpType[] = ['SPEED', 'SLOW', 'MULTIPLIER', 'GHOST', 'SHRINK', 'SHIELD'];
      const type = types[Math.floor(Math.random() * types.length)];
      const pos = generateFood(currentSnake, currentObstacles);
      setPowerUp({ ...pos, type, duration: 40 }); // lasts 40 ticks on board
    }
  }, [powerUp, generateFood]);

  // Start Game
  const startGame = (mode: GameMode) => {
    audio.playClick();
    audio.init();
    setGameMode(mode);
    setScore(0);
    setApplesEaten(0);
    setCombo(0);
    setSpeedLevel(1);
    setTimeLeft(mode === 'SPEEDRUN' ? 60 : 0);
    
    let initialObstacles: Point[] = [];
    if (mode === 'LABYRINTH') {
      initialObstacles = [...LABYRINTH_WALLS];
    }
    setObstacles(initialObstacles);

    const initSnake = [
      { x: 10, y: 10 },
      { x: 10, y: 11 },
      { x: 10, y: 12 }
    ];
    setSnake(initSnake);
    setDirection('UP');
    setNextDirection('UP');
    setFood(generateFood(initSnake, initialObstacles));
    setPowerUp(null);
    setActiveEffects({ speed: false, slow: false, multiplier: false, ghost: false, shield: false });
    setEffectTimers({ speed: 0, slow: 0, multiplier: 0, ghost: 0, shield: 0 });

    setScreen('PLAYING');

    // Update stats
    setStats(prev => {
      const updated = { ...prev, gamesPlayed: prev.gamesPlayed + 1 };
      localStorage.setItem('retro_snake_stats', JSON.stringify(updated));
      return updated;
    });
  };

  // Sound toggle handler
  const toggleSound = () => {
    audio.enabled = !soundEnabled;
    setSoundEnabled(!soundEnabled);
    audio.playClick();
  };

  const toggleMusicPlay = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    audio.toggleMusic(next);
    audio.playClick();
  };

  // Game Tick speed calculation
  const getTickInterval = () => {
    let base = 120;
    if (gameMode === 'SPEEDRUN') {
      base = Math.max(60, 140 - (speedLevel * 8));
    }
    if (activeEffects.speed) base *= 0.7;
    if (activeEffects.slow) base *= 1.5;
    return base;
  };

  // Main Game Loop Timer
  useEffect(() => {
    if (screen !== 'PLAYING') return;

    const interval = setInterval(() => {
      // Speed run timer
      if (gameMode === 'SPEEDRUN') {
        setTimeLeft(prev => {
          if (prev <= 1) {
            setScreen('GAMEOVER');
            audio.playCrash();
            return 0;
          }
          return prev - 1;
        });
      }

      // Decrement powerup effects timers
      setEffectTimers(prev => {
        const next = { ...prev };
        (['speed', 'slow', 'multiplier', 'ghost', 'shield'] as (keyof typeof prev)[]).forEach(k => {
          if (next[k] > 0) {
            next[k] -= 1;
            if (next[k] === 0) {
              setActiveEffects(ef => ({ ...ef, [k]: false }));
            }
          }
        });
        return next;
      });

      // Powerup board duration
      setPowerUp(prev => {
        if (!prev) return null;
        if (prev.duration <= 1) return null;
        return { ...prev, duration: prev.duration - 1 };
      });

      // Survival mode obstacle spawn
      if (gameMode === 'SURVIVAL' && Math.random() < 0.08 && obstacles.length < 25) {
        const newObs = generateFood(snake, obstacles);
        setObstacles(obs => [...obs, newObs]);
      }

      setDirection(nextDirection);
      const head = { ...snake[0] };

      switch (nextDirection) {
        case 'UP': head.y -= 1; break;
        case 'DOWN': head.y += 1; break;
        case 'LEFT': head.x -= 1; break;
        case 'RIGHT': head.x += 1; break;
      }

      // Wall collision check
      let hitWall = head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE;
      if (hitWall) {
        if (gameMode === 'ZEN') {
          // Wrap around in zen mode
          if (head.x < 0) head.x = GRID_SIZE - 1;
          if (head.x >= GRID_SIZE) head.x = 0;
          if (head.y < 0) head.y = GRID_SIZE - 1;
          if (head.y >= GRID_SIZE) head.y = 0;
          hitWall = false;
        } else if (activeEffects.ghost) {
          // Wrap around in ghost mode
          if (head.x < 0) head.x = GRID_SIZE - 1;
          if (head.x >= GRID_SIZE) head.x = 0;
          if (head.y < 0) head.y = GRID_SIZE - 1;
          if (head.y >= GRID_SIZE) head.y = 0;
          hitWall = false;
        }
      }

      // Self & obstacle collision
      const hitSelf = snake.slice(1).some(s => s.x === head.x && s.y === head.y);
      const hitObstacle = obstacles.some(o => o.x === head.x && o.y === head.y);

      if ((hitWall || hitSelf || hitObstacle) && gameMode !== 'ZEN') {
        if (activeEffects.shield) {
          // Consume shield
          setActiveEffects(ef => ({ ...ef, shield: false }));
          setEffectTimers(et => ({ ...et, shield: 0 }));
          audio.playCrash();
        } else {
          audio.playCrash();
          setScreen('GAMEOVER');
          saveHighScore(gameMode, score);
          return;
        }
      }

      const newSnake = [head, ...snake];

      // Eat Food check
      if (head.x === food.x && head.y === food.y) {
        audio.playEat();
        const pts = activeEffects.multiplier ? 20 : 10;
        const newScore = score + pts;
        setScore(newScore);
        saveHighScore(gameMode, newScore);

        const newApples = applesEaten + 1;
        setApplesEaten(newApples);

        const newC = combo + 1;
        setCombo(newC);
        setStats(prev => {
          const maxC = Math.max(prev.maxCombo, newC);
          const totalA = prev.totalApples + 1;
          const updated = { ...prev, maxCombo: maxC, totalApples: totalA };
          localStorage.setItem('retro_snake_stats', JSON.stringify(updated));
          return updated;
        });

        // Achievements check
        if (newApples >= 1) unlockAchievement('first_bite');
        if (newApples >= 100) unlockAchievement('century');
        if (newScore >= 500) unlockAchievement('high_roller');
        if (gameMode === 'LABYRINTH' && newScore >= 40) unlockAchievement('maze_runner');

        if (gameMode === 'SPEEDRUN' && newApples % 3 === 0) {
          setSpeedLevel(l => Math.min(15, l + 1));
          if (speedLevel + 1 >= 10) unlockAchievement('speed_demon');
        }

        setFood(generateFood(newSnake, obstacles));
        maybeSpawnPowerUp(newSnake, obstacles);
      } else {
        newSnake.pop(); // remove tail if didn't eat
      }

      // Eat PowerUp check
      if (powerUp && head.x === powerUp.x && head.y === powerUp.y) {
        audio.playPowerup();
        const type = powerUp.type;
        setPowerUp(null);

        setStats(prev => {
          const updated = { ...prev, totalPowerups: prev.totalPowerups + 1 };
          localStorage.setItem('retro_snake_stats', JSON.stringify(updated));
          return updated;
        });

        if (type === 'SPEED') {
          setActiveEffects(ef => ({ ...ef, speed: true }));
          setEffectTimers(et => ({ ...et, speed: 30 }));
        } else if (type === 'SLOW') {
          setActiveEffects(ef => ({ ...ef, slow: true }));
          setEffectTimers(et => ({ ...et, slow: 30 }));
        } else if (type === 'MULTIPLIER') {
          setActiveEffects(ef => ({ ...ef, multiplier: true }));
          setEffectTimers(et => ({ ...et, multiplier: 25 }));
        } else if (type === 'GHOST') {
          setActiveEffects(ef => ({ ...ef, ghost: true }));
          setEffectTimers(et => ({ ...et, ghost: 20 }));
          unlockAchievement('ghost_buster');
        } else if (type === 'SHRINK') {
          if (newSnake.length > 4) {
            newSnake.splice(Math.floor(newSnake.length / 2));
          }
        } else if (type === 'SHIELD') {
          setActiveEffects(ef => ({ ...ef, shield: true }));
          setEffectTimers(et => ({ ...et, shield: 50 }));
        }
      }

      setSnake(newSnake);
    }, getTickInterval());

    return () => clearInterval(interval);
  }, [screen, snake, direction, nextDirection, food, powerUp, obstacles, score, applesEaten, combo, speedLevel, gameMode, activeEffects, generateFood, maybeSpawnPowerUp, unlockAchievement]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'KeyW'].includes(e.code)) {
        if (direction !== 'DOWN') setNextDirection('UP');
        e.preventDefault();
      } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
        if (direction !== 'UP') setNextDirection('DOWN');
        e.preventDefault();
      } else if (['ArrowLeft', 'KeyA'].includes(e.code)) {
        if (direction !== 'RIGHT') setNextDirection('LEFT');
        e.preventDefault();
      } else if (['ArrowRight', 'KeyD'].includes(e.code)) {
        if (direction !== 'LEFT') setNextDirection('RIGHT');
        e.preventDefault();
      } else if (e.code === 'Space') {
        if (screen === 'PLAYING') setScreen('PAUSED');
        else if (screen === 'PAUSED') setScreen('PLAYING');
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [direction, screen]);

  // Touch swipe support
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 30 && direction !== 'LEFT') setNextDirection('RIGHT');
      else if (dx < -30 && direction !== 'RIGHT') setNextDirection('LEFT');
    } else {
      if (dy > 30 && direction !== 'UP') setNextDirection('DOWN');
      else if (dy < -30 && direction !== 'DOWN') setNextDirection('UP');
    }
    touchStartRef.current = null;
  };

  const currentTheme = THEMES[theme];

  return (
    <div className={`min-h-screen ${currentTheme.bg} ${currentTheme.text} font-mono select-none flex flex-col items-center justify-between p-4 transition-colors duration-500`}>
      
      {/* HEADER / TOP BAR */}
      <header className="w-full max-w-2xl flex items-center justify-between py-3 px-4 rounded-xl border border-white/10 backdrop-blur-md bg-black/40 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="text-xl animate-pulse">🐍</span>
          <h1 className="text-base font-bold tracking-wider">RETRO SNAKE</h1>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={toggleSound}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition border border-white/10"
            title="Toggle Sound"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button 
            onClick={toggleMusicPlay}
            className={`p-2 rounded-lg transition border border-white/10 ${musicEnabled ? 'bg-green-500/20 text-green-400 border-green-500/40' : 'bg-white/5 hover:bg-white/10'}`}
            title="Toggle Chiptune Music"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button 
            onClick={() => { setShowAchievements(true); audio.playClick(); }}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition border border-white/10"
            title="Achievements"
          >
            <Award className="w-4 h-4" />
          </button>
          <button 
            onClick={() => { setShowStats(true); audio.playClick(); }}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition border border-white/10"
            title="Statistics"
          >
            <BarChart2 className="w-4 h-4" />
          </button>
          <button 
            onClick={() => { setShowSettings(true); audio.playClick(); }}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition border border-white/10"
            title="Settings & Themes"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="w-full max-w-2xl flex-1 flex flex-col items-center justify-center my-4">
        
        {/* TITLE MENU SCREEN */}
        {screen === 'TITLE' && (
          <div className="w-full flex flex-col items-center justify-center gap-6 p-6 rounded-2xl bg-black/50 border border-white/10 backdrop-blur-xl shadow-2xl animate-fade-in">
            <div className="text-center">
              <div className="text-5xl mb-2 animate-bounce">🕹️</div>
              <h2 className="text-3xl font-black tracking-widest drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                ARCADE SNAKE
              </h2>
              <p className="text-xs opacity-70 mt-1">THE ULTIMATE RETRO EXPERIENCE</p>
            </div>

            {/* Game Mode Select */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
              {[
                { id: 'CLASSIC' as GameMode, title: 'Classic Mode', desc: 'Traditional rules. Walls kill.', icon: '🎯' },
                { id: 'SPEEDRUN' as GameMode, title: 'Speed Run', desc: '60s time trial. Gets faster!', icon: '⚡' },
                { id: 'SURVIVAL' as GameMode, title: 'Survival Mode', desc: 'Obstacles spawn over time.', icon: '🛡️' },
                { id: 'LABYRINTH' as GameMode, title: 'Labyrinth Maze', desc: 'Navigate internal walls.', icon: '🌀' },
                { id: 'ZEN' as GameMode, title: 'Zen Mode', desc: 'No dying. Pure relaxation.', icon: '🧘' }
              ].map(m => (
                <button
                  key={m.id}
                  onClick={() => startGame(m.id)}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left bg-white/5 hover:bg-white/10 ${currentTheme.border} group`}
                >
                  <span className="text-2xl">{m.icon}</span>
                  <div>
                    <div className="font-bold text-sm group-hover:scale-105 transition">{m.title}</div>
                    <div className="text-[11px] opacity-60">{m.desc}</div>
                  </div>
                </button>
              ))}
            </div>

            {/* High Score preview */}
            <div className="text-xs opacity-80 flex items-center gap-2 mt-2">
              <Trophy className="w-4 h-4 text-yellow-400" />
              <span>High Score ({gameMode}): <strong className="text-white font-bold">{highScores[gameMode]}</strong></span>
            </div>
          </div>
        )}

        {/* PLAYING & PAUSED SCREENS */}
        {(screen === 'PLAYING' || screen === 'PAUSED') && (
          <div className="w-full flex flex-col items-center gap-4">
            
            {/* HUD */}
            <div className={`w-full flex items-center justify-between px-4 py-2 rounded-xl border ${currentTheme.panel} bg-black/40`}>
              <div className="flex items-center gap-4 text-xs font-bold">
                <div>SCORE: <span className="text-white text-sm">{score}</span></div>
                <div>BEST: <span className="opacity-80">{highScores[gameMode]}</span></div>
                {gameMode === 'SPEEDRUN' && (
                  <div className="text-amber-400">TIME: {timeLeft}s</div>
                )}
                {gameMode === 'SPEEDRUN' && (
                  <div className="text-cyan-400">LVL: {speedLevel}</div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setScreen(screen === 'PLAYING' ? 'PAUSED' : 'PLAYING')}
                  className="px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-bold transition flex items-center gap-1"
                >
                  {screen === 'PLAYING' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {screen === 'PLAYING' ? 'PAUSE' : 'RESUME'}
                </button>
                <button 
                  onClick={() => setScreen('TITLE')}
                  className="px-3 py-1 rounded bg-red-500/20 hover:bg-red-500/40 text-red-300 text-xs font-bold transition"
                >
                  QUIT
                </button>
              </div>
            </div>

            {/* Active Powerup status pills */}
            <div className="flex flex-wrap gap-2 min-h-[28px] items-center justify-center">
              {activeEffects.speed && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-xs border border-cyan-500/40 animate-pulse">
                  <Zap className="w-3 h-3" /> Speed ({effectTimers.speed})
                </span>
              )}
              {activeEffects.slow && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs border border-blue-500/40 animate-pulse">
                  <Turtle className="w-3 h-3" /> Slow ({effectTimers.slow})
                </span>
              )}
              {activeEffects.multiplier && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-300 text-xs border border-yellow-500/40 animate-pulse">
                  <Star className="w-3 h-3" /> 2x Score ({effectTimers.multiplier})
                </span>
              )}
              {activeEffects.ghost && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-xs border border-purple-500/40 animate-pulse">
                  <Ghost className="w-3 h-3" /> Ghost ({effectTimers.ghost})
                </span>
              )}
              {activeEffects.shield && (
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs border border-emerald-500/40 animate-pulse">
                  <Shield className="w-3 h-3" /> Shield ({effectTimers.shield})
                </span>
              )}
            </div>

            {/* GAME BOARD CANVAS */}
            <div 
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className={`relative w-[340px] h-[340px] sm:w-[420px] sm:h-[420px] ${currentTheme.boardBg} rounded-xl border-2 ${currentTheme.border} shadow-[0_0_30px_rgba(0,0,0,0.8)] overflow-hidden flex items-center justify-center`}
              style={{
                backgroundImage: `linear-gradient(${currentTheme.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${currentTheme.gridColor} 1px, transparent 1px)`,
                backgroundSize: '21px 21px'
              }}
            >
              {/* Grid Cells Rendering */}
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
                const x = idx % GRID_SIZE;
                const y = Math.floor(idx / GRID_SIZE);

                const isHead = snake[0].x === x && snake[0].y === y;
                const isBody = snake.slice(1).some(s => s.x === x && s.y === y);
                const isFood = food.x === x && food.y === y;
                const isPowerUp = powerUp && powerUp.x === x && powerUp.y === y;
                const isObstacle = obstacles.some(o => o.x === x && o.y === y);

                let cellContent = null;
                let cellClass = '';

                if (isHead) {
                  cellClass = `${currentTheme.snakeHead} rounded-sm scale-95 z-10`;
                } else if (isBody) {
                  cellClass = `${currentTheme.snakeBody} rounded-xs opacity-90`;
                } else if (isFood) {
                  cellClass = `${currentTheme.food} rounded-full animate-bounce`;
                } else if (isPowerUp) {
                  cellClass = 'bg-yellow-400 rounded-lg shadow-[0_0_15px_#facc15] animate-pulse flex items-center justify-center text-[10px] text-black font-bold z-25';
                  cellContent = powerUp.type === 'SPEED' ? '⚡' : 
                                powerUp.type === 'SLOW' ? '🐢' : 
                                powerUp.type === 'MULTIPLIER' ? '⭐' : 
                                powerUp.type === 'GHOST' ? '👻' : 
                                powerUp.type === 'SHRINK' ? '✂️' : '🛡️';
                } else if (isObstacle) {
                  cellClass = 'bg-zinc-700 border border-zinc-500 rounded-sm';
                }

                return (
                  <div
                    key={idx}
                    className={`absolute transition-all duration-75 ${cellClass}`}
                    style={{
                      width: `${100 / GRID_SIZE}%`,
                      height: `${100 / GRID_SIZE}%`,
                      left: `${(x * 100) / GRID_SIZE}%`,
                      top: `${(y * 100) / GRID_SIZE}%`
                    }}
                  >
                    {cellContent}
                  </div>
                );
              })}

              {/* PAUSED OVERLAY */}
              {screen === 'PAUSED' && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-4 z-30">
                  <div className="text-2xl font-bold tracking-widest animate-pulse">GAME PAUSED</div>
                  <button 
                    onClick={() => setScreen('PLAYING')}
                    className={`px-6 py-2 rounded-xl font-bold ${currentTheme.accent} transition`}
                  >
                    RESUME GAME
                  </button>
                </div>
              )}
            </div>

            {/* MOBILE VIRTUAL D-PAD CONTROLS */}
            {mobileControls && (
              <div className="flex flex-col items-center gap-1 mt-2 sm:hidden">
                <button 
                  onClick={() => { if (direction !== 'DOWN') setNextDirection('UP'); }}
                  className="w-14 h-14 rounded-xl bg-white/10 active:bg-white/30 border border-white/20 flex items-center justify-center text-xl shadow"
                >
                  <ChevronUp className="w-6 h-6" />
                </button>
                <div className="flex gap-16">
                  <button 
                    onClick={() => { if (direction !== 'RIGHT') setNextDirection('LEFT'); }}
                    className="w-14 h-14 rounded-xl bg-white/10 active:bg-white/30 border border-white/20 flex items-center justify-center text-xl shadow"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button 
                    onClick={() => { if (direction !== 'LEFT') setNextDirection('RIGHT'); }}
                    className="w-14 h-14 rounded-xl bg-white/10 active:bg-white/30 border border-white/20 flex items-center justify-center text-xl shadow"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </div>
                <button 
                  onClick={() => { if (direction !== 'UP') setNextDirection('DOWN'); }}
                  className="w-14 h-14 rounded-xl bg-white/10 active:bg-white/30 border border-white/20 flex items-center justify-center text-xl shadow"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* GAME OVER SCREEN */}
        {screen === 'GAMEOVER' && (
          <div className="w-full flex flex-col items-center justify-center gap-6 p-6 rounded-2xl bg-black/70 border border-red-500/30 backdrop-blur-xl shadow-2xl animate-fade-in max-w-md">
            <div className="text-center">
              <div className="text-4xl mb-1">💀</div>
              <h2 className="text-2xl font-black text-red-400 tracking-widest">GAME OVER</h2>
              <p className="text-xs opacity-70 mt-1">THE SNAKE MET ITS END</p>
            </div>

            <div className="w-full bg-white/5 rounded-xl p-4 border border-white/10 flex flex-col gap-2 text-sm">
              <div className="flex justify-between">
                <span className="opacity-70">Final Score:</span>
                <span className="font-bold text-white text-base">{score}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">Apples Eaten:</span>
                <span className="font-bold text-white">{applesEaten}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">Max Combo:</span>
                <span className="font-bold text-white">{combo}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2">
                <span className="opacity-70">High Score ({gameMode}):</span>
                <span className="font-bold text-yellow-400">{highScores[gameMode]}</span>
              </div>
            </div>

            <div className="w-full flex gap-3">
              <button 
                onClick={() => startGame(gameMode)}
                className={`flex-1 py-3 rounded-xl font-bold flex items-center justify-center gap-2 ${currentTheme.accent} shadow-lg transition`}
              >
                <RotateCcw className="w-4 h-4" /> PLAY AGAIN
              </button>
              <button 
                onClick={() => setScreen('TITLE')}
                className="px-4 py-3 rounded-xl font-bold bg-white/10 hover:bg-white/20 border border-white/10 transition"
              >
                MAIN MENU
              </button>
            </div>
          </div>
        )}

      </main>

      {/* FOOTER PWA & INFO */}
      <footer className="w-full max-w-2xl flex flex-col sm:flex-row items-center justify-between py-2 px-4 gap-2 text-xs opacity-70 border-t border-white/10">
        <div>Retro Snake Arcade PWA v2.5</div>
        <div className="flex items-center gap-3">
          <span>Swipe or D-Pad to steer</span>
          <span>·</span>
          <span>Offline Ready</span>
        </div>
      </footer>

      {/* --- MODALS --- */}

      {/* SETTINGS & THEMES MODAL */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-white/10 p-6 shadow-2xl flex flex-col gap-5 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Settings className="w-5 h-5 text-green-400" /> Settings & Customization
              </h3>
              <button 
                onClick={() => setShowSettings(false)}
                className="text-white/60 hover:text-white font-bold text-base px-2 py-1 rounded bg-white/5"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {/* Theme selector */}
              <div>
                <label className="text-xs opacity-70 mb-2 block font-bold">ARCADE COLOR THEME</label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(THEMES) as ColorTheme[]).map(tKey => (
                    <button
                      key={tKey}
                      onClick={() => handleSelectTheme(tKey)}
                      className={`p-2.5 rounded-xl border flex items-center justify-between transition ${theme === tKey ? 'border-green-400 bg-green-500/10 font-bold' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                    >
                      <span>{THEMES[tKey].name}</span>
                      {theme === tKey && <Check className="w-4 h-4 text-green-400" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile controls toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span>On-screen D-Pad (Mobile)</span>
                <button 
                  onClick={() => setMobileControls(!mobileControls)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${mobileControls ? 'bg-green-500 text-black' : 'bg-white/10'}`}
                >
                  {mobileControls ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            </div>

            <button 
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold transition mt-2"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* ACHIEVEMENTS MODAL */}
      {showAchievements && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-white/10 p-6 shadow-2xl flex flex-col gap-4 text-sm max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Award className="w-5 h-5 text-yellow-400" /> Achievement Badges
              </h3>
              <button 
                onClick={() => setShowAchievements(false)}
                className="text-white/60 hover:text-white font-bold text-base px-2 py-1 rounded bg-white/5"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {achievements.map(ach => (
                <div 
                  key={ach.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition ${ach.unlocked ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-white/5 border-white/10 opacity-50'}`}
                >
                  <span className="text-3xl">{ach.icon}</span>
                  <div className="flex-1">
                    <div className="font-bold flex items-center gap-2">
                      {ach.title}
                      {ach.unlocked && <span className="text-[10px] bg-yellow-500/20 text-yellow-300 px-1.5 py-0.5 rounded">UNLOCKED</span>}
                    </div>
                    <div className="text-xs opacity-70">{ach.description}</div>
                  </div>
                </div>
              ))}
            </div>

            <button 
              onClick={() => setShowAchievements(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold transition"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* STATS MODAL */}
      {showStats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-white/10 p-6 shadow-2xl flex flex-col gap-4 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-cyan-400" /> Career Statistics
              </h3>
              <button 
                onClick={() => setShowStats(false)}
                className="text-white/60 hover:text-white font-bold text-base px-2 py-1 rounded bg-white/5"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs opacity-70">Games Played</div>
                <div className="text-2xl font-black text-cyan-400 mt-1">{stats.gamesPlayed}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs opacity-70">Total Apples</div>
                <div className="text-2xl font-black text-green-400 mt-1">{stats.totalApples}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs opacity-70">Power-Ups</div>
                <div className="text-2xl font-black text-yellow-400 mt-1">{stats.totalPowerups}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs opacity-70">Max Combo</div>
                <div className="text-2xl font-black text-purple-400 mt-1">{stats.maxCombo}</div>
              </div>
            </div>

            <button 
              onClick={() => setShowStats(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold transition mt-2"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* ACHIEVEMENT UNLOCKED TOAST */}
      {unlockedPopup && (
        <div className="fixed top-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-yellow-500 text-black font-bold shadow-2xl animate-bounce">
          <Award className="w-6 h-6" />
          <div>
            <div className="text-xs uppercase tracking-wider">Achievement Unlocked!</div>
            <div className="text-sm font-black">{unlockedPopup}</div>
          </div>
        </div>
      )}

    </div>
  );
}
