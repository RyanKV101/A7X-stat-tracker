"use client";

import { useEffect, useRef } from "react";

import {
  REMEMBRANCE_ATTRIBUTE,
  REMEMBRANCE_EVENT,
  THEME_ATTRIBUTE,
  VIGIL_THEME,
} from "@/lib/dates-that-matter";
import { EGG_EVENT, type EggEventDetail } from "@/lib/easter-eggs";

/** Ember colours: antique gold, warm orange, crimson (theme palette + one warmer orange). */
const EMBER_COLORS = [
  [230, 180, 90],
  [240, 130, 60],
  [214, 80, 50],
  [200, 32, 60],
  // Silver: only for the "Vigil" theme (#47).
  [205, 212, 230],
] as const;

const NORMAL_COLORS = 4;
const SILVER = 4;

/** One ember per this many square CSS pixels, within MIN..MAX. */
const AREA_PER_EMBER = 24_000;
const MIN_EMBERS = 16;
const MAX_EMBERS = 64;
const SPRITE_SIZE = 32;
const MAX_DPR = 1.5;

/** Easter eggs (#46): how many extra embers a swarm / burst adds, and how much faster "king" rises. */
const SWARM_EMBERS = 260;
const BURST_EMBERS = 170;
const KING_SPEED = 2.6;

/** 28 December (#47): half as many embers, rising at about half the speed, gold only (silver with the vigil theme). */
const CALM_COUNT = 0.5;
const CALM_SPEED = 0.45;

type Ember = {
  x: number;
  y: number;
  /** Upward speed in px/s. */
  speed: number;
  /** Sideways speed in px/s and how fast the upward speed dies down (per s); 0 for normal embers. */
  vx: number;
  drag: number;
  /** Horizontal sway: amplitude (px), frequency (rad/s) and phase. */
  sway: number;
  swayFreq: number;
  phase: number;
  /** Radius of the glow in px. */
  size: number;
  /** Peak opacity. */
  alpha: number;
  /** Seconds lived and total lifetime; the ember fades in and out over its life. */
  age: number;
  life: number;
  color: number;
  /** Easter egg embers stay bright for most of their life instead of fading slowly. */
  steady: boolean;
};

/** A soft round glow per colour, drawn once and stamped for every ember. */
function makeSprites(): HTMLCanvasElement[] {
  return EMBER_COLORS.map(([r, g, b]) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = SPRITE_SIZE;
    const ctx = sprite.getContext("2d");
    if (ctx) {
      const half = SPRITE_SIZE / 2;
      const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
      glow.addColorStop(0, "rgba(255, 240, 210, 1)");
      glow.addColorStop(0.18, `rgba(${r}, ${g}, ${b}, 0.95)`);
      glow.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.35)`);
      glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
    }
    return sprite;
  });
}

/** How the regular embers look: normal, calm (28 December) or calm + silver (vigil theme). */
type EmberMood = "normal" | "calm" | "vigil";

function spawn(width: number, height: number, anywhere: boolean, mood: EmberMood): Ember {
  const calm = mood !== "normal";
  const life = (9 + Math.random() * 12) / (calm ? CALM_SPEED : 1);
  return {
    x: Math.random() * width,
    // New embers start just below the viewport; the first batch is spread over the screen.
    y: anywhere ? height * (0.25 + Math.random() * 0.8) : height + 10 + Math.random() * 40,
    speed: (14 + Math.random() * 30) * (calm ? CALM_SPEED : 1),
    vx: 0,
    drag: 0,
    sway: 6 + Math.random() * 22,
    swayFreq: 0.3 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    size: 3 + Math.random() * 4.5,
    alpha: calm ? 0.35 + Math.random() * 0.4 : 0.45 + Math.random() * 0.5,
    age: anywhere ? Math.random() * life * 0.7 : 0,
    life,
    color: mood === "vigil" ? SILVER : calm ? 0 : Math.floor(Math.random() * NORMAL_COLORS),
    steady: false,
  };
}

/**
 * "bat country": a swarm sweeping across from the left in a loose band, fluttering. With reduced
 * motion (`still`) the swarm is spread over the screen instead and drawn once.
 */
function spawnSwarm(width: number, height: number, durationS: number, still: boolean): Ember {
  const band = height * (0.35 + Math.random() * 0.2);
  const life = durationS * (0.7 + Math.random() * 0.3);
  return {
    x: still ? Math.random() * width : -Math.random() * width * 0.9,
    y: band + (Math.random() - 0.5) * height * 0.4,
    speed: (Math.random() - 0.5) * 60,
    vx: (width * 2) / life + Math.random() * 80,
    drag: 0,
    sway: 15 + Math.random() * 35,
    swayFreq: 5 + Math.random() * 6,
    phase: Math.random() * Math.PI * 2,
    size: 4 + Math.random() * 5,
    alpha: 0.85 + Math.random() * 0.15,
    age: still ? life * (0.2 + Math.random() * 0.4) : 0,
    life,
    color: 1 + Math.floor(Math.random() * 3),
    steady: true,
  };
}

/** Konami code: gold embers shooting up from the bottom and slowing down. */
function spawnBurst(width: number, height: number, still: boolean): Ember {
  const life = 2.4 + Math.random() * 1.1;
  return {
    x: width / 2 + (Math.random() - 0.5) * width * 0.5,
    y: still ? height * (0.1 + Math.random() * 0.85) : height + 10,
    // Fast enough to reach the top of a tall screen before slowing down (distance ≈ speed / drag).
    speed: height * (0.7 + Math.random() * 0.7),
    vx: (Math.random() - 0.5) * 420,
    drag: 0.8,
    sway: 4 + Math.random() * 10,
    swayFreq: 1 + Math.random(),
    phase: Math.random() * Math.PI * 2,
    size: 4 + Math.random() * 5,
    alpha: 0.85 + Math.random() * 0.15,
    age: still ? life * (0.2 + Math.random() * 0.4) : 0,
    life,
    color: Math.floor(Math.random() * 2),
    steady: true,
  };
}

/**
 * Site-wide ambience: a faint smoke haze rising from the bottom (CSS, `.smoke-*` in globals.css)
 * and a few glowing embers drifting up on a canvas. Fixed behind everything, never takes clicks,
 * hidden from screen readers. With "reduce motion" on, the smoke stands still and the embers are
 * drawn once without moving. Easter eggs (#46, `EGG_EVENT`) add a swarm or a burst of embers or
 * make them rise faster for a few seconds; with reduced motion a swarm / burst is drawn once and
 * "king" changes nothing here. On 28 December (#47, `REMEMBRANCE_ATTRIBUTE` on `<html>`, set by
 * `RemembranceDay`) the embers burn calmer: fewer, slower and gold only. The animation pauses by
 * itself when the tab is hidden (requestAnimationFrame).
 */
export function EmberBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const sprites = makeSprites();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let embers: Ember[] = [];
    /** Easter egg embers; they die out and are not replaced. */
    let extras: Ember[] = [];
    const readMood = (): EmberMood => {
      const root = document.documentElement;
      if (root.getAttribute(THEME_ATTRIBUTE) === VIGIL_THEME) return "vigil";
      return root.hasAttribute(REMEMBRANCE_ATTRIBUTE) ? "calm" : "normal";
    };
    let mood = readMood();
    let speedBoost = 1;
    let boostUntil = 0;
    let stillTimer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let last = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(
        Math.min(MAX_EMBERS, Math.max(MIN_EMBERS, (width * height) / AREA_PER_EMBER)) *
          (mood !== "normal" ? CALM_COUNT : 1),
      );
      embers = embers.slice(0, count);
      while (embers.length < count) embers.push(spawn(width, height, true, mood));
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      for (const ember of embers.concat(extras)) {
        const progress = ember.age / ember.life;
        // Fade in over the first 15% of its life, out over the last 40% (easter egg embers: 4% / 15%).
        const fade = ember.steady
          ? Math.min(1, progress / 0.04, (1 - progress) / 0.15)
          : Math.min(1, progress / 0.15, (1 - progress) / 0.4);
        const flicker = 0.75 + 0.25 * Math.sin(time * 0.006 + ember.phase * 3);
        ctx.globalAlpha = Math.max(0, ember.alpha * fade * flicker);
        const x = ember.x + Math.sin(ember.age * ember.swayFreq + ember.phase) * ember.sway;
        const size = ember.size * 2 * (ember.steady ? 1 : 0.6 + 0.4 * (1 - progress));
        ctx.drawImage(sprites[ember.color], x - size, ember.y - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (time: number) => {
      // Cap the step so a long pause (hidden tab) doesn't make embers jump.
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0;
      last = time;
      // Ease towards the boost while "king" runs and back to normal after.
      const target = performance.now() < boostUntil ? KING_SPEED : 1;
      speedBoost += (target - speedBoost) * Math.min(1, dt * 3);
      for (let i = 0; i < embers.length; i++) {
        const ember = embers[i];
        ember.age += dt;
        ember.y -= ember.speed * speedBoost * dt;
        if (ember.age >= ember.life || ember.y < -20) embers[i] = spawn(width, height, false, mood);
      }
      if (extras.length) {
        for (const ember of extras) {
          ember.age += dt;
          ember.x += ember.vx * dt;
          ember.y -= ember.speed * dt;
          if (ember.drag) ember.speed *= Math.exp(-ember.drag * dt);
        }
        extras = extras.filter((ember) => ember.age < ember.life);
      }
      draw(time);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (motion.matches) draw(0);
      else frame = requestAnimationFrame(tick);
    };

    const onResize = () => {
      resize();
      if (motion.matches) draw(0);
    };

    const onRemembrance = () => {
      const next = readMood();
      if (next === mood) return;
      mood = next;
      embers = [];
      onResize();
    };

    const onEgg = (event: Event) => {
      const { effect, durationMs } = (event as CustomEvent<EggEventDetail>).detail;
      const still = motion.matches;
      if (effect === "king") {
        boostUntil = performance.now() + durationMs;
        return;
      }
      if (effect === "swarm") {
        extras = Array.from({ length: SWARM_EMBERS }, () =>
          spawnSwarm(width, height, durationMs / 1000, still),
        );
      } else if (effect === "burst") {
        extras = Array.from({ length: BURST_EMBERS }, () => spawnBurst(width, height, still));
      } else {
        return;
      }
      if (still) {
        // Calm version: show the extra embers standing still for the length of the effect.
        clearTimeout(stillTimer);
        draw(0);
        stillTimer = setTimeout(() => {
          extras = [];
          draw(0);
        }, durationMs);
      }
    };

    resize();
    start();
    window.addEventListener("resize", onResize);
    window.addEventListener(EGG_EVENT, onEgg);
    window.addEventListener(REMEMBRANCE_EVENT, onRemembrance);
    motion.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(stillTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener(EGG_EVENT, onEgg);
      window.removeEventListener(REMEMBRANCE_EVENT, onRemembrance);
      motion.removeEventListener("change", start);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="smoke smoke-1" />
      <div className="smoke smoke-2" />
      <div className="smoke smoke-3" />
      <canvas ref={canvasRef} className="absolute inset-0 size-full opacity-90" />
    </div>
  );
}
