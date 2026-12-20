<script lang="ts">
  // A burst of confetti (0.104.0): the getting-started wizard's welcome. Drawn on a canvas over the
  // page that lets every click through, for about four seconds, then it removes itself. Nothing is
  // drawn for people who asked their system for less motion. `fireworks` adds that many bursts in
  // the air after the poppers, half a second apart: the bigger party (a new paid membership).
  import { onMount } from 'svelte';

  let { fireworks = 0 }: { fireworks?: number } = $props();
  let canvas = $state<HTMLCanvasElement>();
  let done = $state(false);

  const COLOURS = ['#147D78', '#73D5C6', '#F2A93B', '#E8546B', '#6C5CE7', '#2F9E44', '#FFD43B'];
  const BASE = 4200;

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !canvas) { done = true; return; }
    const context = canvas.getContext('2d');
    if (!context) { done = true; return; }
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.scale(ratio, ratio);
    // Two party poppers, bottom left and bottom right, aimed up and in.
    const DURATION = BASE + fireworks * 500;
    type Piece = { x: number; y: number; vx: number; vy: number; size: number; spin: number; turn: number; colour: string; round: boolean; at: number };
    const pieces: Piece[] = Array.from({ length: 160 }, (_, i) => {
      const left = i % 2 === 0;
      const angle = (left ? -60 : -120) * Math.PI / 180 + (Math.random() - 0.5) * 0.9;
      const speed = 9 + Math.random() * 9;
      return {
        x: left ? width * 0.08 : width * 0.92, y: height * 0.95,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 6, spin: Math.random() * Math.PI, turn: (Math.random() - 0.5) * 0.3,
        colour: COLOURS[i % COLOURS.length], round: Math.random() < 0.3, at: 0,
      };
    });
    // Fireworks: a ring of pieces from a point high on the page, each burst its own colour mix.
    for (let f = 0; f < fireworks; f++) {
      const cx = width * (0.2 + Math.random() * 0.6);
      const cy = height * (0.15 + Math.random() * 0.25);
      for (let i = 0; i < 90; i++) {
        const angle = (i / 90) * Math.PI * 2 + Math.random() * 0.1;
        const speed = 4 + Math.random() * 5;
        pieces.push({
          x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          size: 4 + Math.random() * 4, spin: Math.random() * Math.PI, turn: (Math.random() - 0.5) * 0.3,
          colour: COLOURS[(i + f * 2) % COLOURS.length], round: Math.random() < 0.6, at: 600 + f * 500,
        });
      }
    }
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = now - start;
      context.clearRect(0, 0, width, height);
      context.globalAlpha = t > DURATION - 900 ? Math.max(0, (DURATION - t) / 900) : 1;
      for (const p of pieces) {
        if (t < p.at) continue;
        p.vy += 0.22;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.spin += p.turn;
        context.save();
        context.translate(p.x, p.y);
        context.rotate(p.spin);
        context.fillStyle = p.colour;
        if (p.round) { context.beginPath(); context.arc(0, 0, p.size / 2, 0, Math.PI * 2); context.fill(); }
        else context.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(Math.cos(p.spin))));
        context.restore();
      }
      if (t < DURATION) frame = requestAnimationFrame(draw);
      else done = true;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if !done}<canvas class="confetti" bind:this={canvas} aria-hidden="true"></canvas>{/if}

<style>
  .confetti { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2600; pointer-events: none; }
</style>
