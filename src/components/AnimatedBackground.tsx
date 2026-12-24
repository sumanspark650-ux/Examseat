import React, { useEffect, useRef } from 'react';

interface AnimatedBackgroundProps {
  variant?: 'portal' | 'workspace';
}

interface BokehParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  alpha: number;
}

export const AnimatedBackground: React.FC<AnimatedBackgroundProps> = ({
  variant = 'portal',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isPortal = variant === 'portal';
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mediaQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let startTime = performance.now();

    const cols = isPortal ? 92 : 74;
    const rows = isPortal ? 48 : 38;

    // Seed ambient floating dust / bokeh specks
    const bokehCount = isPortal ? 46 : 30;
    const bokeh: BokehParticle[] = Array.from({ length: bokehCount }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const rand1 = seed / 233280;
      const rand2 = ((seed * 7 + 13) % 233280) / 233280;
      const rand3 = ((seed * 19 + 37) % 233280) / 233280;
      const isLarge = rand3 > 0.86;
      return {
        x: rand1,
        y: rand2,
        r: isLarge ? 2.4 + rand1 * 2.8 : 0.7 + rand3 * 1.4,
        vx: (rand2 - 0.5) * 0.006,
        vy: -0.003 - rand3 * 0.008,
        phase: rand1 * Math.PI * 2,
        speed: 0.6 + rand2 * 1.2,
        alpha: isLarge ? 0.14 + rand1 * 0.14 : 0.25 + rand3 * 0.45,
      };
    });

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeSec: number) => {
      // Base deep obsidian canvas
      ctx.globalCompositeOperation = 'source-over';
      const bgGrad = ctx.createLinearGradient(0, height, width, 0);
      bgGrad.addColorStop(0, '#02060f');
      bgGrad.addColorStop(0.45, '#040914');
      bgGrad.addColorStop(1, '#020409');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft ambient blue illumination along the sweeping diagonal crest
      const intensity = isPortal ? 1 : 0.65;
      const glowA = ctx.createRadialGradient(
        width * 0.46,
        height * 0.52,
        0,
        width * 0.46,
        height * 0.52,
        Math.max(width, height) * 0.46
      );
      glowA.addColorStop(0, `rgba(0, 155, 255, ${0.14 * intensity})`);
      glowA.addColorStop(0.45, `rgba(14, 72, 175, ${0.07 * intensity})`);
      glowA.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowA;
      ctx.fillRect(0, 0, width, height);

      const glowB = ctx.createRadialGradient(
        width * 0.84,
        height * 0.16,
        0,
        width * 0.84,
        height * 0.16,
        Math.max(width, height) * 0.34
      );
      glowB.addColorStop(0, `rgba(34, 211, 238, ${0.13 * intensity})`);
      glowB.addColorStop(0.55, `rgba(29, 78, 216, ${0.06 * intensity})`);
      glowB.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowB;
      ctx.fillRect(0, 0, width, height);

      // Additive glow pass for the 3D particle wave ribbon
      ctx.globalCompositeOperation = 'lighter';

      const fov = Math.max(width, height) * 0.92;
      const camZ = 520;
      const tiltAngle = -0.39; // bottom-left to top-right diagonal sweep
      const cosTilt = Math.cos(tiltAngle);
      const sinTilt = Math.sin(tiltAngle);
      const spanX = width * 1.42;
      const spanZ = 540;
      const t = timeSec * 0.55;

      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1); // 0 = near edge, 1 = far edge
        const zBase = (v - 0.5) * spanZ;

        // Slight edge fade across front/back of ribbon
        const rowFade = Math.sin(v * Math.PI);

        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1); // 0 = left, 1 = right
          const xBase = (u - 0.5) * spanX;

          // Layered harmonic wave creating the twisted luminous fold
          const wave1 = Math.sin(u * 5.2 - t * 1.15 + v * 2.1) * 76;
          const wave2 = Math.cos(u * 3.1 + v * 4.4 - t * 0.72) * 58;
          const wave3 = Math.sin((u + v) * 8.0 - t * 0.9) * 18;
          const twist = Math.sin((u - 0.5) * 3.4 + t * 0.35) * (v - 0.5) * 125;

          const yLocal = wave1 * 0.72 + wave2 * 0.56 + wave3 + twist;
          const zLocal = zBase + Math.sin(u * 3.8 + t * 0.45) * 44;

          // Apply diagonal tilt (bottom-left -> top-right)
          const xRot = xBase * cosTilt - yLocal * sinTilt;
          const yRot = xBase * sinTilt + yLocal * cosTilt;

          const depth = zLocal + camZ;
          if (depth <= 40) continue;

          const scale = fov / depth;
          const sx = width * 0.5 + xRot * scale;
          const sy = height * 0.52 + yRot * scale;

          if (sx < -24 || sx > width + 24 || sy < -24 || sy > height + 24) continue;

          // Highlight crest intensity when local slope folds near viewer line of sight
          const crest = Math.max(0, Math.min(1, 0.5 + (yLocal * -0.0055) + Math.sin(u * 6.0 - v * 3.0 + t * 0.8) * 0.25));
          const colFade = Math.sin(u * Math.PI);
          const edgeMask = Math.pow(colFade, 0.38) * Math.pow(rowFade, 0.52);

          // Near-front bokeh blur simulation vs sharp cyan ridge
          const depthFactor = Math.max(0.2, Math.min(1.15, 520 / depth));
          const radius = (0.75 + crest * 1.15) * depthFactor * (isPortal ? 1.08 : 0.95);
          const alpha =
            (0.14 + Math.pow(crest, 2.0) * 0.78) *
            edgeMask *
            Math.min(1, depthFactor * 0.95) *
            intensity;

          if (alpha < 0.025) continue;

          // Color ramp: deep royal blue -> vivid electric blue -> bright cyan-white ridge
          const red = Math.round(12 + Math.pow(crest, 3.2) * 145);
          const green = Math.round(92 + Math.pow(crest, 1.35) * 155);
          const blue = Math.round(215 + crest * 40);

          ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${Math.min(0.95, alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, radius, 0, Math.PI * 2);
          ctx.fill();

          // Extra soft halo strictly on the brightest ridge particles
          if (isPortal && crest > 0.76 && (r + c) % 3 === 0) {
            ctx.fillStyle = `rgba(56, 224, 255, ${(alpha * 0.22).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, radius * 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Floating ambient bokeh particles
      for (let i = 0; i < bokeh.length; i++) {
        const p = bokeh[i];
        const px = ((p.x + p.vx * timeSec * 12) % 1 + 1) % 1;
        const py = ((p.y + p.vy * timeSec * 8) % 1 + 1) % 1;
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * p.speed + p.phase);
        const a = p.alpha * pulse * intensity;

        const sx = px * width;
        const sy = py * height;

        if (p.r > 2.2) {
          const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, p.r * 2.2);
          grad.addColorStop(0, `rgba(125, 220, 255, ${(a * 0.7).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(37, 150, 255, ${(a * 0.25).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, sy, p.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(148, 226, 255, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';
    };

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      drawFrame(elapsed);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
        drawFrame(2.4);
      } else if (!reducedMotion && rafId === null) {
        startTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    mediaQuery.addEventListener('change', handleMotionChange);

    if (reducedMotion) {
      drawFrame(2.4);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', resize);
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, [variant]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#03060c] print:hidden"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      {variant === 'workspace' && (
        <div className="absolute inset-0 bg-slate-950/35" />
      )}
    </div>
  );
};
