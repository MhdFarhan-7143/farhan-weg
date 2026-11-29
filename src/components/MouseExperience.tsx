import {useEffect, useRef} from 'react';
import {useReducedMotion} from 'motion/react';
import {getLiveThemeRgb} from '../data/siteContent';

interface TrailSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  gold: boolean;
}

interface ClickPulse {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

type CursorMode = 'default' | 'interactive' | 'media' | 'text';

export function MouseExperience() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion) return;
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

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
    resize();

    let rawX = -999;
    let rawY = -999;
    let lastSpawnX = -999;
    let lastSpawnY = -999;
    let ringX = -999;
    let ringY = -999;
    let currentRadius = 15;
    let targetRadius = 15;
    let currentOpacity = 0;
    let targetOpacity = 0;
    let angle = 0;
    let cursorMode: CursorMode = 'default';
    let isPressed = false;
    let activeSurface: HTMLElement | null = null;
    let activeMagnetic: HTMLElement | null = null;

    const sparks: TrailSpark[] = [];
    const pulses: ClickPulse[] = [];
    const ribbon: {x: number; y: number; alpha: number}[] = [];

    const clearActiveSurface = () => {
      if (activeSurface) {
        activeSurface.style.removeProperty('--mx');
        activeSurface.style.removeProperty('--my');
        activeSurface = null;
      }
    };

    const clearMagnetic = () => {
      if (activeMagnetic) {
        activeMagnetic.style.removeProperty('--mag-x');
        activeMagnetic.style.removeProperty('--mag-y');
        activeMagnetic = null;
      }
    };

    const detectMode = (target: EventTarget | null): CursorMode => {
      if (!(target instanceof Element)) return 'default';
      if (target.closest('input, textarea, select, [contenteditable="true"]')) {
        return 'text';
      }
      if (target.closest('[data-cursor="media"]')) {
        return 'media';
      }
      if (target.closest('a, button, [role="button"], label[for]')) {
        return 'interactive';
      }
      return 'default';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;

      rawX = e.clientX;
      rawY = e.clientY;

      if (ringX < -500) {
        ringX = rawX;
        ringY = rawY;
        lastSpawnX = rawX;
        lastSpawnY = rawY;
      }

      cursorMode = detectMode(e.target);
      targetOpacity = cursorMode === 'text' ? 0.12 : 1;
      targetRadius =
        cursorMode === 'interactive'
          ? 24
          : cursorMode === 'media'
            ? 28
            : cursorMode === 'text'
              ? 10
              : 16;

      // Update specular spotlight coordinates on .luxury-surface card under cursor
      const targetEl = e.target instanceof Element ? e.target : null;
      const surface = targetEl?.closest('.luxury-surface') as HTMLElement | null;
      if (surface) {
        if (activeSurface && activeSurface !== surface) {
          clearActiveSurface();
        }
        activeSurface = surface;
        const rect = surface.getBoundingClientRect();
        surface.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        surface.style.setProperty('--my', `${e.clientY - rect.top}px`);
      } else {
        clearActiveSurface();
      }

      // Subtle magnetic pull on primary gold CTA buttons
      const magEl = targetEl?.closest('.gold-button') as HTMLElement | null;
      if (magEl && !(magEl as HTMLButtonElement).disabled) {
        if (activeMagnetic && activeMagnetic !== magEl) {
          clearMagnetic();
        }
        activeMagnetic = magEl;
        const rect = magEl.getBoundingClientRect();
        const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        magEl.style.setProperty('--mag-x', `${(relX * 4.5).toFixed(2)}px`);
        magEl.style.setProperty('--mag-y', `${(relY * 3.5).toFixed(2)}px`);
      } else {
        clearMagnetic();
      }

      // Spawn gold stardust trail along velocity path
      const distMoved = Math.hypot(rawX - lastSpawnX, rawY - lastSpawnY);
      if (distMoved > 6 && cursorMode !== 'text') {
        ribbon.push({x: rawX, y: rawY, alpha: 0.42});
        if (ribbon.length > 18) ribbon.shift();

        const spawnCount = Math.min(3, Math.floor(distMoved / 14) + 1);
        for (let i = 0; i < spawnCount; i++) {
          if (sparks.length > 90) sparks.shift();
          const spreadAngle = Math.random() * Math.PI * 2;
          const speed = 0.25 + Math.random() * 0.7;
          sparks.push({
            x: rawX + (Math.random() - 0.5) * 6,
            y: rawY + (Math.random() - 0.5) * 6,
            vx: Math.cos(spreadAngle) * speed,
            vy: Math.sin(spreadAngle) * speed - 0.15,
            life: 0,
            maxLife: 24 + Math.random() * 18,
            size: Math.random() < 0.35 ? 2.1 : 1.35,
            gold: Math.random() < 0.72,
          });
        }
        lastSpawnX = rawX;
        lastSpawnY = rawY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      isPressed = true;
      rawX = e.clientX;
      rawY = e.clientY;

      pulses.push({
        x: rawX,
        y: rawY,
        radius: 6,
        maxRadius: cursorMode === 'interactive' ? 48 : 38,
        alpha: 0.7,
      });

      for (let i = 0; i < 12; i++) {
        if (sparks.length > 105) sparks.shift();
        const a = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.25;
        const spd = 1.2 + Math.random() * 1.9;
        sparks.push({
          x: rawX,
          y: rawY,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 26 + Math.random() * 14,
          size: Math.random() < 0.5 ? 2.2 : 1.5,
          gold: i % 3 !== 0,
        });
      }
    };

    const onPointerUp = () => {
      isPressed = false;
    };

    const onPointerLeave = () => {
      targetOpacity = 0;
      clearActiveSurface();
      clearMagnetic();
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, {passive: true});
    window.addEventListener('pointerdown', onPointerDown, {passive: true});
    window.addEventListener('pointerup', onPointerUp, {passive: true});
    document.addEventListener('mouseleave', onPointerLeave);

    let rafId = 0;
    const render = () => {
      const {accentRgb} = getLiveThemeRgb();
      ctx.clearRect(0, 0, width, height);

      // Spring interpolation for silky orbital reticle
      ringX += (rawX - ringX) * 0.22;
      ringY += (rawY - ringY) * 0.22;
      const desiredR = isPressed ? targetRadius * 0.78 : targetRadius;
      currentRadius += (desiredR - currentRadius) * 0.22;
      currentOpacity += (targetOpacity - currentOpacity) * 0.16;
      angle += cursorMode === 'interactive' ? 0.032 : 0.015;

      // 1. Hairline metallic cursor ribbon trail
      for (let i = ribbon.length - 1; i >= 0; i--) {
        ribbon[i].alpha *= 0.87;
        if (ribbon[i].alpha < 0.02) {
          ribbon.splice(i, 1);
        }
      }
      if (ribbon.length > 1) {
        for (let i = 1; i < ribbon.length; i++) {
          const prev = ribbon[i - 1];
          const curr = ribbon[i];
          const progress = i / ribbon.length;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.strokeStyle = `rgba(${accentRgb}, ${curr.alpha * progress * 0.55})`;
          ctx.lineWidth = 1.25 * progress;
          ctx.stroke();
        }
      }

      // 2. Stardust motes & click burst sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy *= 0.96;
        s.life += 1;

        const progress = s.life / s.maxLife;
        if (progress >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const alpha = (1 - progress) * 0.85;
        ctx.fillStyle = s.gold
          ? `rgba(${accentRgb}, ${alpha})`
          : `rgba(245, 242, 234, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - progress * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Expanding click shockwave ripples
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.radius += (p.maxRadius - p.radius) * 0.16 + 1.1;
        p.alpha *= 0.9;
        if (p.alpha < 0.03) {
          pulses.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${p.alpha})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 4. Precision Orbital Reticle around pointer
      if (currentOpacity > 0.02 && ringX > -200) {
        ctx.save();
        ctx.translate(ringX, ringY);
        ctx.globalAlpha = currentOpacity;

        // Subtle warm glow aura behind ring when hovering interactive controls
        if (cursorMode === 'interactive' || cursorMode === 'media') {
          const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, currentRadius * 1.4);
          glow.addColorStop(0, `rgba(${accentRgb}, 0.16)`);
          glow.addColorStop(1, `rgba(${accentRgb}, 0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, currentRadius * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Base delicate hairline ring
        ctx.beginPath();
        ctx.arc(0, 0, currentRadius, 0, Math.PI * 2);
        ctx.strokeStyle =
          cursorMode === 'interactive' || cursorMode === 'media'
            ? `rgba(${accentRgb}, 0.68)`
            : 'rgba(245, 242, 234, 0.24)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Rotating segmented orbital arcs
        ctx.rotate(angle);
        ctx.strokeStyle = `rgba(${accentRgb}, 0.92)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, currentRadius + 3.5, -0.45, 0.45);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, currentRadius + 3.5, Math.PI - 0.45, Math.PI + 0.45);
        ctx.stroke();

        // Twin orbiting micro diamond dots
        ctx.fillStyle = `rgb(${accentRgb})`;
        ctx.beginPath();
        ctx.arc(currentRadius + 3.5, 0, 1.4, 0, Math.PI * 2);
        ctx.arc(-(currentRadius + 3.5), 0, 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
      clearActiveSurface();
      clearMagnetic();
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
