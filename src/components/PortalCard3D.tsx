import React, { useEffect, useRef } from 'react';

interface PortalCard3DProps {
  accent: 'blue' | 'emerald';
  children: React.ReactNode;
}

interface DustParticle {
  x: number;
  y: number;
  z: number; // 0.25 (far) -> 1 (near)
  r: number;
  speed: number;
  driftY: number;
  phase: number;
  isBright: boolean;
}

interface NebulaPuff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
  phase: number;
}

export const PortalCard3D: React.FC<PortalCard3DProps> = ({ accent, children }) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const card = cardRef.current;
    if (!canvas || !card) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mediaQuery.matches;

    let width = Math.max(1, card.clientWidth);
    let height = Math.max(1, card.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId: number | null = null;
    let startTime = performance.now();

    const isBlue = accent === 'blue';
    // Harmonized color ramps matching the attached glowing cyan/blue nebula beam
    const coreRgb = isBlue ? '56, 224, 255' : '45, 232, 214';
    const midRgb = isBlue ? '14, 138, 224' : '16, 175, 168';
    const deepRgb = isBlue ? '8, 58, 128' : '6, 86, 98';
    const flareRgb = isBlue ? '155, 240, 255' : '148, 250, 235';

    // Seed nebula haze puffs distributed along the horizontal beam
    const puffs: NebulaPuff[] = Array.from({ length: 16 }, (_, i) => {
      const s1 = ((i * 7919 + 104729) % 233280) / 233280;
      const s2 = ((i * 6271 + 49297) % 233280) / 233280;
      const s3 = ((i * 3571 + 19391) % 233280) / 233280;
      return {
        x: s1,
        y: 0.48 + (s2 - 0.5) * 0.34,
        rx: 0.14 + s3 * 0.2,
        ry: 0.1 + s2 * 0.16,
        speed: 0.008 + s3 * 0.014,
        alpha: 0.11 + s1 * 0.12,
        phase: s2 * Math.PI * 2,
      };
    });

    // Seed 3D depth-layered stardust particles flowing along the light beam
    const particles: DustParticle[] = Array.from({ length: 145 }, (_, i) => {
      const s1 = ((i * 9301 + 49297) % 233280) / 233280;
      const s2 = ((i * 4211 + 13997) % 233280) / 233280;
      const s3 = ((i * 2311 + 8731) % 233280) / 233280;
      const z = 0.28 + s3 * 0.72;
      // Concentrate particles vertically near the horizontal beam center
      const gaussian = ((s2 + ((i * 1791) % 100) / 100) * 0.5 - 0.5) * 2;
      const isBright = s3 > 0.9;
      return {
        x: s1,
        y: 0.5 + gaussian * (0.48 * (1.15 - z * 0.42)),
        z,
        r: isBright ? 1.8 + s1 * 1.4 : 0.45 + z * 1.15,
        speed: (0.012 + s3 * 0.032) * (0.65 + z * 0.8),
        driftY: (s1 - 0.5) * 0.008,
        phase: s2 * Math.PI * 2,
        isBright,
      };
    });

    const resize = () => {
      width = Math.max(1, card.clientWidth);
      height = Math.max(1, card.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (t: number) => {
      const pxShift = pointerRef.current.x;
      const pyShift = pointerRef.current.y;

      // Deep midnight ocean-blue backdrop matching reference
      ctx.globalCompositeOperation = 'source-over';
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#020712');
      bg.addColorStop(0.5, isBlue ? '#031226' : '#031521');
      bg.addColorStop(1, isBlue ? '#051f3d' : '#04222b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Upper-right deep atmospheric wash (echoes the reference image lighting)
      const topRightWash = ctx.createRadialGradient(
        width * (0.86 + pxShift * 0.05),
        height * (0.14 + pyShift * 0.05),
        0,
        width * 0.82,
        height * 0.22,
        width * 0.72
      );
      topRightWash.addColorStop(0, `rgba(${midRgb}, 0.34)`);
      topRightWash.addColorStop(0.55, `rgba(${deepRgb}, 0.16)`);
      topRightWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = topRightWash;
      ctx.fillRect(0, 0, width, height);

      // Lower misty atmosphere wash
      const lowerWash = ctx.createRadialGradient(
        width * 0.25,
        height * 0.88,
        0,
        width * 0.3,
        height * 0.85,
        width * 0.75
      );
      lowerWash.addColorStop(0, `rgba(${deepRgb}, 0.42)`);
      lowerWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lowerWash;
      ctx.fillRect(0, 0, width, height);

      ctx.globalCompositeOperation = 'lighter';

      const beamY = height * (0.55 + Math.sin(t * 0.45) * 0.015 + pyShift * 0.03);

      // Drifting volumetric nebula cloud puffs
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const xNorm = ((p.x + t * p.speed) % 1.35) - 0.175;
        const cx = xNorm * width + pxShift * 14;
        const cy = p.y * height + Math.sin(t * 0.35 + p.phase) * 14 + pyShift * 8;
        const rad = Math.max(width * p.rx, height * p.ry);
        const pulse = 0.78 + 0.22 * Math.sin(t * 0.65 + p.phase);

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `rgba(${coreRgb}, ${(p.alpha * pulse).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${midRgb}, ${(p.alpha * 0.52 * pulse).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, width * p.rx, height * p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Horizontal glowing energy light-beam band
      const beamHaze = ctx.createLinearGradient(0, beamY - 42, 0, beamY + 42);
      beamHaze.addColorStop(0, 'rgba(0, 0, 0, 0)');
      beamHaze.addColorStop(0.36, `rgba(${midRgb}, 0.14)`);
      beamHaze.addColorStop(0.49, `rgba(${coreRgb}, 0.42)`);
      beamHaze.addColorStop(0.51, `rgba(${flareRgb}, 0.65)`);
      beamHaze.addColorStop(0.53, `rgba(${coreRgb}, 0.38)`);
      beamHaze.addColorStop(0.66, `rgba(${midRgb}, 0.12)`);
      beamHaze.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = beamHaze;
      ctx.fillRect(0, beamY - 42, width, 84);

      // Right-edge radiant optical flare burst (matches reference image flare)
      const flareX = width * (0.98 + pxShift * 0.02);
      const flarePulse = 0.85 + 0.15 * Math.sin(t * 1.4);
      const flare = ctx.createRadialGradient(
        flareX,
        beamY,
        0,
        flareX,
        beamY,
        width * 0.42
      );
      flare.addColorStop(0, `rgba(${flareRgb}, ${(0.75 * flarePulse).toFixed(3)})`);
      flare.addColorStop(0.16, `rgba(${coreRgb}, ${(0.42 * flarePulse).toFixed(3)})`);
      flare.addColorStop(0.5, `rgba(${midRgb}, ${(0.12 * flarePulse).toFixed(3)})`);
      flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = flare;
      ctx.fillRect(0, 0, width, height);

      // Thin crisp razor streak right along the flare horizon
      const streak = ctx.createLinearGradient(0, beamY, width, beamY);
      streak.addColorStop(0, 'rgba(0, 0, 0, 0)');
      streak.addColorStop(0.32, `rgba(${coreRgb}, 0.25)`);
      streak.addColorStop(0.75, `rgba(${coreRgb}, 0.58)`);
      streak.addColorStop(1, `rgba(${flareRgb}, 0.92)`);
      ctx.fillStyle = streak;
      ctx.fillRect(0, beamY - 1, width, 2);

      // 3D depth-layered flowing stardust particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const xNorm = ((p.x + t * p.speed) % 1.08) - 0.04;
        const yNorm = p.y + Math.sin(t * 0.9 + p.phase) * 0.018 + t * p.driftY * 0.04;
        const wrappedY = ((yNorm % 1) + 1) % 1;

        const sx = xNorm * width + pxShift * p.z * 18;
        const sy = wrappedY * height + pyShift * p.z * 12;

        const twinkle = 0.45 + 0.55 * Math.sin(t * (1.8 + p.z * 2.2) + p.phase);
        const beamDist = Math.abs(sy - beamY) / (height * 0.46);
        const proximity = Math.max(0.18, 1 - beamDist * 0.85);
        const alpha = (p.isBright ? 0.92 : 0.65) * p.z * twinkle * proximity;

        if (alpha < 0.04) continue;

        if (p.isBright) {
          const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, p.r * 3.8);
          halo.addColorStop(0, `rgba(${flareRgb}, ${Math.min(1, alpha).toFixed(3)})`);
          halo.addColorStop(0.35, `rgba(${coreRgb}, ${(alpha * 0.55).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sx, sy, p.r * 3.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(${coreRgb}, ${Math.min(0.95, alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle readability scrim behind card copy so text stays crisp
      ctx.globalCompositeOperation = 'source-over';
      const scrim = ctx.createLinearGradient(0, 0, 0, height);
      scrim.addColorStop(0, 'rgba(2, 8, 20, 0.36)');
      scrim.addColorStop(0.55, 'rgba(2, 10, 24, 0.16)');
      scrim.addColorStop(1, 'rgba(2, 8, 20, 0.34)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    };

    const tick = (now: number) => {
      drawFrame((now - startTime) / 1000);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion) {
        drawFrame(2.2);
      }
    });

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
        drawFrame(2.2);
      } else if (!reducedMotion && rafId === null) {
        startTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    resizeObserver.observe(card);
    mediaQuery.addEventListener('change', handleMotionChange);

    if (reducedMotion) {
      drawFrame(2.2);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      mediaQuery.removeEventListener('change', handleMotionChange);
    };
  }, [accent]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const card = cardRef.current;
    if (!card) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rect = card.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1..1
    pointerRef.current = { x: nx, y: ny };

    const rotateY = nx * 5.5;
    const rotateX = -ny * 4.5;
    card.style.transform = `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-2px)`;

    if (sheenRef.current) {
      const gx = ((e.clientX - rect.left) / rect.width) * 100;
      const gy = ((e.clientY - rect.top) / rect.height) * 100;
      sheenRef.current.style.background = `radial-gradient(360px circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(125, 232, 255, 0.16), transparent 65%)`;
      sheenRef.current.style.opacity = '1';
    }
  };

  const handlePointerLeave = () => {
    const card = cardRef.current;
    pointerRef.current = { x: 0, y: 0 };
    if (card) {
      card.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const borderHover =
    accent === 'blue'
      ? 'border-cyan-400/35 hover:border-cyan-300/65 shadow-cyan-950/60'
      : 'border-teal-400/35 hover:border-teal-300/65 shadow-emerald-950/60';

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative overflow-hidden rounded-2xl border shadow-2xl p-8 flex flex-col justify-between transition-[transform,border-color,box-shadow] duration-200 ease-out will-change-transform bg-[#030d1d] ${borderHover}`}
    >
      {/* Live 3D glowing nebula & stardust canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Interactive pointer-reactive glass sheen */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-0 transition-opacity duration-200"
      />

      {/* Crisp foreground content */}
      <div className="relative z-10 flex flex-col justify-between h-full">
        {children}
      </div>
    </div>
  );
};
