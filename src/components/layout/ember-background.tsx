"use client";

import { useEffect, useRef } from "react";

/** Ember colours: antique gold, warm orange, crimson (theme palette + one warmer orange). */
const EMBER_COLORS = [
  [230, 180, 90],
  [240, 130, 60],
  [214, 80, 50],
  [200, 32, 60],
] as const;

/** One ember per this many square CSS pixels, within MIN..MAX. */
const AREA_PER_EMBER = 24_000;
const MIN_EMBERS = 16;
const MAX_EMBERS = 64;
const SPRITE_SIZE = 32;
const MAX_DPR = 1.5;

type Ember = {
  x: number;
  y: number;
  /** Upward speed in px/s. */
  speed: number;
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

function spawn(width: number, height: number, anywhere: boolean): Ember {
  const life = 9 + Math.random() * 12;
  return {
    x: Math.random() * width,
    // New embers start just below the viewport; the first batch is spread over the screen.
    y: anywhere ? height * (0.25 + Math.random() * 0.8) : height + 10 + Math.random() * 40,
    speed: 14 + Math.random() * 30,
    sway: 6 + Math.random() * 22,
    swayFreq: 0.3 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    size: 3 + Math.random() * 4.5,
    alpha: 0.45 + Math.random() * 0.5,
    age: anywhere ? Math.random() * life * 0.7 : 0,
    life,
    color: Math.floor(Math.random() * EMBER_COLORS.length),
  };
}

/**
 * Site-wide ambience: a faint smoke haze rising from the bottom (CSS, `.smoke-*` in globals.css)
 * and a few glowing embers drifting up on a canvas. Fixed behind everything, never takes clicks,
 * hidden from screen readers. With "reduce motion" on, the smoke stands still and the embers are
 * drawn once without moving. The animation pauses by itself when the tab is hidden
 * (requestAnimationFrame).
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
        Math.min(MAX_EMBERS, Math.max(MIN_EMBERS, (width * height) / AREA_PER_EMBER)),
      );
      embers = embers.slice(0, count);
      while (embers.length < count) embers.push(spawn(width, height, true));
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      for (const ember of embers) {
        const progress = ember.age / ember.life;
        // Fade in over the first 15% of its life, out over the last 40%.
        const fade = Math.min(1, progress / 0.15, (1 - progress) / 0.4);
        const flicker = 0.75 + 0.25 * Math.sin(time * 0.006 + ember.phase * 3);
        ctx.globalAlpha = Math.max(0, ember.alpha * fade * flicker);
        const x = ember.x + Math.sin(ember.age * ember.swayFreq + ember.phase) * ember.sway;
        const size = ember.size * 2 * (0.6 + 0.4 * (1 - progress));
        ctx.drawImage(sprites[ember.color], x - size, ember.y - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (time: number) => {
      // Cap the step so a long pause (hidden tab) doesn't make embers jump.
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0;
      last = time;
      for (let i = 0; i < embers.length; i++) {
        const ember = embers[i];
        ember.age += dt;
        ember.y -= ember.speed * dt;
        if (ember.age >= ember.life || ember.y < -20) embers[i] = spawn(width, height, false);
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

    resize();
    start();
    window.addEventListener("resize", onResize);
    motion.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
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
