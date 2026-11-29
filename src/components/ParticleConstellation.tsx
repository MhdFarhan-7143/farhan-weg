import {useEffect, useRef} from 'react';
import {useReducedMotion} from 'motion/react';
import {getLiveThemeRgb} from '../data/siteContent';

interface ConstellationPulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export function ParticleConstellation() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = Math.min(68, Math.max(30, Math.floor((width * height) / 24000)));
    const nodes = Array.from({length: count}, () => {
      const vx = (Math.random() - 0.5) * 0.28;
      const vy = (Math.random() - 0.5) * 0.28;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx,
        vy,
        baseVx: vx,
        baseVy: vy,
        r: Math.random() * 1.45 + 0.8,
        gold: Math.random() < 0.26,
      };
    });

    const pointer = {x: -9999, y: -9999};
    const smoothPointer = {x: -9999, y: -9999};
    const pulses: ConstellationPulse[] = [];

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (smoothPointer.x < -500) {
        smoothPointer.x = e.clientX;
        smoothPointer.y = e.clientY;
      }
    };

    const onPointerLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      pulses.push({
        x: e.clientX,
        y: e.clientY,
        radius: 10,
        maxRadius: 290,
        alpha: 0.42,
      });
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('pointerdown', onPointerDown, {passive: true});
    document.addEventListener('mouseleave', onPointerLeave);

    const drawFrame = () => {
      const {accentRgb} = getLiveThemeRgb();
      ctx.clearRect(0, 0, width, height);

      if (pointer.x > -500) {
        smoothPointer.x += (pointer.x - smoothPointer.x) * 0.14;
        smoothPointer.y += (pointer.y - smoothPointer.y) * 0.14;
      } else {
        smoothPointer.x = -9999;
        smoothPointer.y = -9999;
      }

      // Cursor radial ambient spotlight
      if (smoothPointer.x > -500 && !prefersReducedMotion) {
        const spot = ctx.createRadialGradient(
          smoothPointer.x,
          smoothPointer.y,
          0,
          smoothPointer.x,
          smoothPointer.y,
          290,
        );
        spot.addColorStop(0, `rgba(${accentRgb}, 0.075)`);
        spot.addColorStop(0.5, 'rgba(255, 255, 255, 0.022)');
        spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = spot;
        ctx.fillRect(smoothPointer.x - 290, smoothPointer.y - 290, 580, 580);
      }

      // Click starlight shockwave rings
      for (let pIdx = pulses.length - 1; pIdx >= 0; pIdx--) {
        const pulse = pulses[pIdx];
        pulse.radius += 5.8;
        pulse.alpha *= 0.94;
        if (pulse.radius > pulse.maxRadius || pulse.alpha < 0.02) {
          pulses.splice(pIdx, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${pulse.alpha * 0.45})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReducedMotion) {
          // Magnetic orbital interaction around smoothPointer
          if (smoothPointer.x > -500) {
            const dx = smoothPointer.x - n.x;
            const dy = smoothPointer.y - n.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 220 && dist > 1) {
              const nx = dx / dist;
              const ny = dy / dist;
              if (dist < 68) {
                // Soft inner halo repulsion so stars frame the pointer
                const repel = ((68 - dist) / 68) * 0.22;
                n.vx -= nx * repel;
                n.vy -= ny * repel;
              } else {
                // Gentle attraction + subtle tangential swirl
                const pull = ((220 - dist) / 220) * 0.032;
                n.vx += nx * pull - ny * pull * 0.65;
                n.vy += ny * pull + nx * pull * 0.65;
              }
            }
          }

          // Ripple push from background clicks
          for (let pIdx = 0; pIdx < pulses.length; pIdx++) {
            const pulse = pulses[pIdx];
            const rdx = n.x - pulse.x;
            const rdy = n.y - pulse.y;
            const rdist = Math.hypot(rdx, rdy) || 1;
            if (Math.abs(rdist - pulse.radius) < 26) {
              const force = 0.28 * pulse.alpha;
              n.vx += (rdx / rdist) * force;
              n.vy += (rdy / rdist) * force;
            }
          }

          // Ease velocities back toward natural star drift
          n.vx += (n.baseVx - n.vx) * 0.02;
          n.vy += (n.baseVy - n.vy) * 0.02;

          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > width) {
            n.vx *= -1;
            n.baseVx *= -1;
            n.x = Math.max(0, Math.min(width, n.x));
          }
          if (n.y < 0 || n.y > height) {
            n.vy *= -1;
            n.baseVy *= -1;
            n.y = Math.max(0, Math.min(height, n.y));
          }
        }

        // Constellation lines between stars
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 160) {
            const alpha = (1 - dist / 160) * 0.15;
            ctx.strokeStyle =
              n.gold || m.gold
                ? `rgba(${accentRgb}, ${alpha * 1.2})`
                : `rgba(255, 255, 255, ${alpha})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }

        // Interactive pointer constellation tether
        const pdx = n.x - smoothPointer.x;
        const pdy = n.y - smoothPointer.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist < 195) {
          const alpha = (1 - pdist / 195) * 0.34;
          ctx.strokeStyle = `rgba(${accentRgb}, ${alpha})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(smoothPointer.x, smoothPointer.y);
          ctx.stroke();
        }

        ctx.fillStyle = n.gold ? `rgba(${accentRgb}, 0.64)` : 'rgba(255, 255, 255, 0.38)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-90"
    />
  );
}
