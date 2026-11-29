import {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowRight, Sparkles} from 'lucide-react';
import {motion, useReducedMotion} from 'motion/react';
import {SITE_INFO, getLiveThemeRgb} from '../data/siteContent';

interface StartupIntroProps {
  publicName?: string;
  onComplete: () => void;
}

interface IntroStar {
  angle: number;
  startDist: number;
  targetDist: number;
  dist: number;
  angularSpeed: number;
  size: number;
  alpha: number;
  twinklePhase: number;
  gold: boolean;
}

const AUTO_EXIT_MS = 5200;

export function StartupIntro({publicName, onComplete}: StartupIntroProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exiting, setExiting] = useState(false);
  const exitingRef = useRef(false);
  const completedRef = useRef(false);
  const pointerOffsetRef = useRef({x: 0, y: 0});

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    window.setTimeout(finishIntro, 560);
  }, [finishIntro]);

  useEffect(() => {
    const autoDelay = prefersReducedMotion ? 2200 : AUTO_EXIT_MS;
    const exitTimer = window.setTimeout(triggerExit, autoDelay);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(exitTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [prefersReducedMotion, triggerExit]);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(1, width) - 0.5;
      const ny = e.clientY / Math.max(1, height) - 0.5;
      pointerOffsetRef.current = {x: nx * 18, y: ny * 14};
    };

    const maxExtent = Math.hypot(width, height) * 0.58;
    const stars: IntroStar[] = Array.from({length: 150}, () => {
      const startDist = 200 + Math.random() * maxExtent;
      return {
        angle: Math.random() * Math.PI * 2,
        startDist,
        targetDist: 105 + Math.random() * 195,
        dist: startDist,
        angularSpeed: (0.003 + Math.random() * 0.0065) * (Math.random() < 0.5 ? 1 : -1),
        size: Math.random() < 0.28 ? 2.25 : 1.35,
        alpha: 0.35 + Math.random() * 0.65,
        twinklePhase: Math.random() * Math.PI * 2,
        gold: Math.random() < 0.68,
      };
    });

    const startTime = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const {accentRgb} = getLiveThemeRgb();
      const elapsed = now - startTime;
      const convergeProgress = Math.min(1, elapsed / 1700);
      const easedConverge = 1 - Math.pow(1 - convergeProgress, 3);

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2 + pointerOffsetRef.current.x;
      const cy = height / 2 + pointerOffsetRef.current.y;

      // Ambient breathing nebula behind medallion
      const breathe = Math.sin(elapsed * 0.0022) * 18;
      const glowRadius = exitingRef.current ? 460 : 140 + easedConverge * 210 + breathe;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
      glow.addColorStop(0, `rgba(${accentRgb}, 0.18)`);
      glow.addColorStop(0.45, `rgba(${accentRgb}, 0.06)`);
      glow.addColorStop(1, 'rgba(5, 5, 5, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      const coords: Array<{x: number; y: number; gold: boolean}> = [];

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.angle += s.angularSpeed * (exitingRef.current ? 2.8 : 1);

        if (exitingRef.current) {
          s.dist += 11 + i * 0.09;
        } else {
          const desired = s.startDist + (s.targetDist - s.startDist) * easedConverge;
          s.dist += (desired - s.dist) * 0.11;
        }

        const x = cx + Math.cos(s.angle) * s.dist;
        const y = cy + Math.sin(s.angle) * s.dist;
        coords.push({x, y, gold: s.gold});

        const twinkle = 0.68 + 0.32 * Math.sin(elapsed * 0.004 + s.twinklePhase);
        const alpha = Math.min(1, s.alpha * twinkle);

        ctx.fillStyle = s.gold
          ? `rgba(${accentRgb}, ${alpha})`
          : `rgba(245, 242, 234, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();

        // Stardust trails during inward swirl or outward exit burst
        if ((!exitingRef.current && convergeProgress < 0.94) || exitingRef.current) {
          const tailOffset = exitingRef.current ? -18 : 14;
          const tailX = cx + Math.cos(s.angle - s.angularSpeed * 5) * (s.dist + tailOffset);
          const tailY = cy + Math.sin(s.angle - s.angularSpeed * 5) * (s.dist + tailOffset);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(tailX, tailY);
          ctx.strokeStyle = s.gold
            ? `rgba(${accentRgb}, ${alpha * 0.34})`
            : `rgba(245, 242, 234, ${alpha * 0.2})`;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      }

      // Delicate constellation links among inner orbiting accent stars once settled
      if (!exitingRef.current && convergeProgress > 0.65) {
        const linkOpacity = Math.min(1, (convergeProgress - 0.65) / 0.35) * 0.14;
        ctx.lineWidth = 0.65;
        for (let i = 0; i < 42; i++) {
          const a = coords[i];
          const b = coords[(i + 7) % 42];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            ctx.strokeStyle = `rgba(${accentRgb}, ${linkOpacity * (1 - d / 130)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, {passive: true});

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [prefersReducedMotion]);

  const displayName = (publicName || SITE_INFO.publicName).toUpperCase();

  return (
    <motion.div
      aria-label="Opening welcome animation"
      initial={{opacity: 1}}
      animate={exiting ? {opacity: 0, scale: prefersReducedMotion ? 1 : 1.03} : {opacity: 1, scale: 1}}
      transition={{duration: 0.55, ease: [0.16, 1, 0.3, 1]}}
      className="fixed inset-0 z-[60] bg-[#050505] flex flex-col items-center justify-center overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      />

      {/* Framing Architectural Corner Brackets */}
      {!prefersReducedMotion && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-5 sm:inset-8">
          <motion.span
            initial={{opacity: 0, scale: 0.85}}
            animate={{opacity: 0.55, scale: 1}}
            transition={{duration: 0.8, delay: 0.15}}
            className="absolute top-0 left-0 w-7 h-7 border-t border-l border-accent/60"
          />
          <motion.span
            initial={{opacity: 0, scale: 0.85}}
            animate={{opacity: 0.55, scale: 1}}
            transition={{duration: 0.8, delay: 0.25}}
            className="absolute top-0 right-0 w-7 h-7 border-t border-r border-accent/60"
          />
          <motion.span
            initial={{opacity: 0, scale: 0.85}}
            animate={{opacity: 0.55, scale: 1}}
            transition={{duration: 0.8, delay: 0.35}}
            className="absolute bottom-0 left-0 w-7 h-7 border-b border-l border-accent/60"
          />
          <motion.span
            initial={{opacity: 0, scale: 0.85}}
            animate={{opacity: 0.55, scale: 1}}
            transition={{duration: 0.8, delay: 0.45}}
            className="absolute bottom-0 right-0 w-7 h-7 border-b border-r border-accent/60"
          />
        </div>
      )}

      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-3xl">
        {/* Sacred Geometric Astrolabe & Khatam Medallion */}
        <motion.div
          initial={prefersReducedMotion ? false : {scale: 0.65, opacity: 0}}
          animate={{scale: 1, opacity: 1}}
          transition={{duration: 0.9, ease: [0.16, 1, 0.3, 1]}}
          className="relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center"
        >
          {/* Expanding Aura Wave */}
          {!prefersReducedMotion && (
            <motion.span
              aria-hidden="true"
              initial={{scale: 0.7, opacity: 0.6}}
              animate={{scale: 1.75, opacity: 0}}
              transition={{duration: 2.2, delay: 0.75, repeat: Infinity, repeatDelay: 0.8, ease: 'easeOut'}}
              className="absolute inset-2 rounded-full border border-accent/45"
            />
          )}

          {/* Outer Celestial Ring (Clockwise) */}
          <motion.svg
            viewBox="0 0 120 120"
            className="absolute inset-0 w-full h-full"
            animate={prefersReducedMotion ? undefined : {rotate: 360}}
            transition={{duration: 24, repeat: Infinity, ease: 'linear'}}
          >
            <circle
              cx="60"
              cy="60"
              r="57"
              fill="none"
              stroke="rgba(var(--accent-rgb), 0.32)"
              strokeWidth="0.9"
              strokeDasharray="6 6"
            />
          </motion.svg>

          {/* Inner Astrolabe Ring (Counter-clockwise) */}
          <motion.svg
            viewBox="0 0 120 120"
            className="absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)]"
            animate={prefersReducedMotion ? undefined : {rotate: -360}}
            transition={{duration: 18, repeat: Infinity, ease: 'linear'}}
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="rgba(var(--accent-light-rgb), 0.22)"
              strokeWidth="0.8"
              strokeDasharray="2 9"
            />
          </motion.svg>

          {/* Drawing Khatam 8-Point Star */}
          <svg
            viewBox="0 0 100 100"
            className="w-22 h-22 sm:w-24 sm:h-24 drop-shadow-[0_0_26px_rgba(var(--accent-rgb),0.5)]"
          >
            <motion.circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.2"
              initial={prefersReducedMotion ? false : {pathLength: 0, opacity: 0.3}}
              animate={{pathLength: 1, opacity: 0.95}}
              transition={{duration: 1.0, ease: [0.16, 1, 0.3, 1]}}
            />
            <motion.rect
              x="24"
              y="24"
              width="52"
              height="52"
              rx="2"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.4"
              initial={prefersReducedMotion ? false : {pathLength: 0}}
              animate={{pathLength: 1}}
              transition={{duration: 0.95, delay: 0.2, ease: [0.16, 1, 0.3, 1]}}
            />
            <motion.rect
              x="24"
              y="24"
              width="52"
              height="52"
              rx="2"
              transform="rotate(45 50 50)"
              fill="none"
              stroke="var(--accent-light)"
              strokeWidth="1.4"
              initial={prefersReducedMotion ? false : {pathLength: 0}}
              animate={{pathLength: 1}}
              transition={{duration: 0.95, delay: 0.38, ease: [0.16, 1, 0.3, 1]}}
            />
            <motion.circle
              cx="50"
              cy="50"
              r="7.5"
              fill="var(--accent)"
              initial={prefersReducedMotion ? false : {scale: 0, opacity: 0}}
              animate={{scale: 1, opacity: 1}}
              transition={{duration: 0.45, delay: 0.78, ease: [0.16, 1, 0.3, 1]}}
            />
          </svg>
        </motion.div>

        {/* Greeting */}
        <motion.div
          initial={prefersReducedMotion ? false : {opacity: 0, y: 12, letterSpacing: '0.42em'}}
          animate={{opacity: 1, y: 0, letterSpacing: '0.26em'}}
          transition={{duration: 0.7, delay: 0.65, ease: [0.16, 1, 0.3, 1]}}
          className="mt-7 inline-flex items-center gap-2 font-mono text-[11px] sm:text-xs uppercase text-accent"
        >
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>ASSALAMU ALAIKUM</span>
        </motion.div>

        {/* Hero Name Reveal with Luminous Sweep */}
        <div className="relative overflow-hidden mt-3 px-2 py-1">
          <motion.h1
            initial={prefersReducedMotion ? false : {opacity: 0, y: 18, scale: 0.96}}
            animate={{opacity: 1, y: 0, scale: 1}}
            transition={{duration: 0.75, delay: 0.9, ease: [0.16, 1, 0.3, 1]}}
            className="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-[0.06em] gold-gradient-text [text-wrap:balance]"
          >
            {displayName}
          </motion.h1>

          {!prefersReducedMotion && (
            <motion.span
              aria-hidden="true"
              initial={{x: '-120%'}}
              animate={{x: '220%'}}
              transition={{duration: 1.25, delay: 1.55, ease: [0.16, 1, 0.3, 1]}}
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
            />
          )}
        </div>

        {/* Symmetrical Hairline Divider */}
        <motion.div
          initial={prefersReducedMotion ? false : {scaleX: 0, opacity: 0}}
          animate={{scaleX: 1, opacity: 1}}
          transition={{duration: 0.65, delay: 1.15, ease: [0.16, 1, 0.3, 1]}}
          className="mt-4 h-px w-52 sm:w-72 bg-gradient-to-r from-transparent via-accent/85 to-transparent"
        />

        {/* Subtle Craft Tagline */}
        <motion.p
          initial={prefersReducedMotion ? false : {opacity: 0, y: 8}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.55, delay: 1.32, ease: [0.16, 1, 0.3, 1]}}
          className="mt-4 font-mono text-[10px] sm:text-xs uppercase tracking-[0.22em] text-zinc-400"
        >
          QUR&apos;AN · HADITH · CALLIGRAPHY · CREATIVE ART
        </motion.p>

        {/* Primary Enter Button + Smooth Auto-Proceed Progress Bar */}
        <motion.div
          initial={prefersReducedMotion ? false : {opacity: 0, y: 12}}
          animate={{opacity: 1, y: 0}}
          transition={{duration: 0.55, delay: 1.45, ease: [0.16, 1, 0.3, 1]}}
          className="mt-9 flex flex-col items-center gap-3"
        >
          <button
            type="button"
            onClick={triggerExit}
            className="inline-flex items-center gap-2.5 px-6 py-3 text-xs sm:text-sm font-semibold rounded-full gold-button cursor-pointer"
          >
            <span>Enter &amp; Select Language</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="w-44 h-[2px] bg-white/10 rounded-full overflow-hidden">
            <motion.div
              initial={{scaleX: 0}}
              animate={{scaleX: 1}}
              transition={{
                duration: (prefersReducedMotion ? 2200 : AUTO_EXIT_MS) / 1000,
                ease: 'linear',
              }}
              style={{transformOrigin: 'left'}}
              className="h-full w-full bg-gradient-to-r from-accent via-accent-light to-accent"
            />
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
