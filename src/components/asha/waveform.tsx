'use client';

// Live waveform canvas. Real amplitude from the AudioEngine when the mic is
// open; a gentle simulated wave in mock mode so the demo still feels alive.

import { useEffect, useRef } from 'react';
import type { AudioEngine } from '@/lib/audio-engine';

export function Waveform({ engine, simulated, active, noise }: {
  engine: AudioEngine | null;
  simulated: boolean;
  active: boolean;
  noise?: 'ok' | 'quiet' | 'loud';
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const raf = useRef<number>(0);
  const buf = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(new ArrayBuffer(256)));
  const t = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = noise === 'loud' ? '#dc2626' : noise === 'quiet' ? '#d97706' : '#0f766e';
      ctx.beginPath();

      if (active && engine && !simulated) {
        engine.waveform(buf.current);
        const step = Math.max(1, Math.floor(buf.current.length / (w / 3)));
        for (let x = 0, i = 0; x < w; x += 3, i += step) {
          const v = (buf.current[Math.min(i, buf.current.length - 1)] - 128) / 128;
          const y = h / 2 + v * (h / 2 - 4);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      } else {
        // simulated idle / mock wave
        t.current += active ? 0.12 : 0.03;
        const amp = active ? (0.25 + 0.18 * Math.sin(t.current * 0.8)) : 0.06;
        for (let x = 0; x < w; x += 3) {
          const v = Math.sin(x * 0.045 + t.current) * Math.sin(x * 0.011 + t.current * 0.5);
          const y = h / 2 + v * amp * (h / 2 - 4);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      raf.current = requestAnimationFrame(draw);
    };
    raf.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf.current);
  }, [engine, simulated, active, noise]);

  return (
    <canvas
      ref={canvasRef}
      width={480}
      height={96}
      className="w-full rounded-xl border bg-muted/40"
      style={{ height: 96 }}
      aria-hidden="true"
    />
  );
}
