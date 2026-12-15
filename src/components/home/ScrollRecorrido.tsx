"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Recorrido cinematográfico de la home: una secuencia de cuadros de
 * propiedades reales que avanza con el scroll (como un video que el usuario
 * "maneja"), con los textos de cada capítulo entrando en profundidad.
 *
 * Rendimiento:
 * - Cuadros WebP livianos: 1280×720 en escritorio, 720×1280 en celular.
 * - Se cargan de a poco (primero 1 de cada 8, después el resto) y siempre se
 *   dibuja el cuadro cargado más cercano, así nunca se ve en blanco.
 * - Todo se anima con requestAnimationFrame y estilos directos (sin re-render
 *   de React en cada scroll).
 * - Con "reducir movimiento" o ahorro de datos, no se carga la secuencia:
 *   queda la imagen fija y los textos.
 */

export const RECORRIDO_FRAMES = 120;
const BASE = "/recorrido/v1";

export interface Capitulo {
  etiqueta: string;
  titulo: string;
  destacado?: string;
  texto: string;
}

function frameUrl(set: "d" | "m", i: number) {
  return `${BASE}/${set}/${String(i).padStart(3, "0")}.webp`;
}

function clamp(v: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, v));
}

function smooth(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export default function ScrollRecorrido({
  capitulos,
  ctaPrimario,
  ctaSecundario,
}: {
  capitulos: Capitulo[];
  ctaPrimario: { href: string; label: string };
  ctaSecundario: { href: string; label: string };
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const lineRef = useRef<SVGPathElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const total = capitulos.length;

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!section || !canvas || !stage) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const saveData = Boolean(conn?.saveData);
    const animate = !reduceMotion && !saveData;

    const set: "d" | "m" = window.matchMedia("(max-aspect-ratio: 1/1)").matches ? "m" : "d";
    const frames: (HTMLImageElement | null)[] = new Array(RECORRIDO_FRAMES).fill(null);
    const ctx = canvas.getContext("2d");
    let currentFrame = -1;
    let raf = 0;
    let alive = true;

    function resize() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { clientWidth, clientHeight } = canvas;
      canvas.width = Math.round(clientWidth * dpr);
      canvas.height = Math.round(clientHeight * dpr);
      currentFrame = -1;
    }

    function nearestLoaded(i: number) {
      if (frames[i]) return i;
      for (let d = 1; d < RECORRIDO_FRAMES; d++) {
        if (i - d >= 0 && frames[i - d]) return i - d;
        if (i + d < RECORRIDO_FRAMES && frames[i + d]) return i + d;
      }
      return -1;
    }

    function draw(i: number) {
      if (!ctx || !canvas) return;
      const idx = nearestLoaded(i);
      if (idx < 0 || idx === currentFrame) return;
      const img = frames[idx]!;
      const cw = canvas.width;
      const ch = canvas.height;
      const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
      currentFrame = idx;
      canvas.style.opacity = "1";
    }

    function progress() {
      const rect = section!.getBoundingClientRect();
      const scrollable = section!.offsetHeight - window.innerHeight;
      if (scrollable <= 0) return 0;
      return clamp(-rect.top / scrollable);
    }

    function update() {
      raf = 0;
      const p = progress();
      if (animate) draw(Math.round(p * (RECORRIDO_FRAMES - 1)));

      // Capítulos: cada uno ocupa 1/total del recorrido.
      const pos = p * total;
      const active = Math.min(total - 1, Math.floor(pos));
      textRefs.current.forEach((el, i) => {
        if (!el) return;
        const t = pos - i; // 0..1 dentro del capítulo
        const first = i === 0;
        const last = i === total - 1;
        const enter = first ? 1 : smooth((t + 0.08) / 0.3);
        const exit = last ? 0 : smooth((t - 0.72) / 0.22);
        const opacity = enter * (1 - exit);
        el.style.opacity = opacity.toFixed(3);
        el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
        if (animate) {
          // Entra "de abajo y en profundidad", sale hacia arriba y se aleja.
          const y = (1 - enter) * 60 - exit * 50;
          const rx = (1 - enter) * 28 - exit * 16;
          const z = (1 - enter) * -120 - exit * 80;
          el.style.transform = `translate3d(0, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg)`;
        }
      });

      dotRefs.current.forEach((el, i) => {
        if (!el) return;
        el.dataset.active = String(i === active);
      });

      if (barRef.current) barRef.current.style.transform = `scaleX(${p.toFixed(4)})`;

      // Leve "dolly" de cámara dentro de cada capítulo, para dar profundidad.
      if (animate && stage) {
        const local = pos - active;
        stage.style.transform = `scale(${(1.02 + local * 0.05).toFixed(4)})`;
      }

      // Cierre: la línea dorada de los Andes se dibuja y aparecen los botones.
      const fin = smooth((p - 0.8) / 0.15);
      if (lineRef.current) lineRef.current.style.strokeDashoffset = String(1 - fin);
      if (ctaRef.current) {
        ctaRef.current.style.opacity = fin.toFixed(3);
        ctaRef.current.style.transform = `translateY(${((1 - fin) * 20).toFixed(1)}px)`;
        ctaRef.current.style.pointerEvents = fin > 0.5 ? "auto" : "none";
      }
      if (hintRef.current) hintRef.current.style.opacity = String(1 - smooth(p / 0.05));
    }

    function onScroll() {
      if (!raf) raf = requestAnimationFrame(update);
    }

    function onResize() {
      resize();
      onScroll();
    }

    resize();
    update();

    if (animate) {
      // Orden de carga: primer cuadro, luego pasadas cada vez más finas.
      const order: number[] = [];
      const seen = new Set<number>();
      for (const stride of [RECORRIDO_FRAMES, 8, 4, 2, 1]) {
        for (let i = 0; i < RECORRIDO_FRAMES; i += stride) {
          if (!seen.has(i)) {
            seen.add(i);
            order.push(i);
          }
        }
      }
      let cursor = 0;
      const loadNext = () => {
        if (!alive || cursor >= order.length) return;
        const i = order[cursor++];
        const img = new Image();
        img.decoding = "async";
        img.src = frameUrl(set, i);
        img
          .decode()
          .then(() => {
            if (!alive) return;
            frames[i] = img;
            onScroll();
          })
          .catch(() => {})
          .finally(loadNext);
      };
      // 4 descargas en paralelo.
      for (let k = 0; k < 4; k++) loadNext();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [total]);

  return (
    <section
      ref={sectionRef}
      className="recorrido relative bg-navy-dark text-cream"
      style={{ height: `${total * 100 + 60}svh` }}
      aria-label="Recorrido MAIESTATE"
    >
      <div className="sticky top-0 h-svh overflow-hidden">
        {/* Imagen + canvas con leve zoom de cámara */}
        <div ref={stageRef} className="absolute inset-0 will-change-transform" style={{ transform: "scale(1.02)" }}>
          <picture>
            <source media="(max-aspect-ratio: 1/1)" srcSet={frameUrl("m", 0)} />
            <img
              src={frameUrl("d", 0)}
              alt=""
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </picture>
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-300"
            aria-hidden="true"
          />
        </div>

        {/* Velos navy para legibilidad, en la paleta de la marca */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/35 to-navy-dark/10" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-navy-dark/70 via-navy-dark/15 to-transparent" />

        {/* Textos de capítulos */}
        <div className="absolute inset-0 [perspective:900px]">
          {capitulos.map((c, i) => {
            const Heading = i === 0 ? "h1" : "h2";
            return (
              <div
                key={c.titulo}
                ref={(el) => {
                  textRefs.current[i] = el;
                }}
                className="absolute inset-x-0 bottom-[25svh] mx-auto max-w-6xl px-6 will-change-transform [transform-origin:50%_100%] sm:bottom-[27svh]"
                style={{ opacity: i === 0 ? 1 : 0, visibility: i === 0 ? "visible" : "hidden" }}
              >
                <p className="mb-4 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
                  <span className="h-px w-8 bg-gold" aria-hidden="true" />
                  {c.etiqueta}
                </p>
                <Heading className="max-w-3xl font-serif text-4xl font-semibold leading-[1.05] [font-variant-numeric:lining-nums] sm:text-6xl lg:text-7xl">
                  {c.titulo}
                  {c.destacado && (
                    <>
                      {" "}
                      <em className="font-semibold text-gold">{c.destacado}</em>
                    </>
                  )}
                </Heading>
                <p className="mt-5 max-w-xl text-sm text-cream/85 sm:text-base">{c.texto}</p>
              </div>
            );
          })}
        </div>

        {/* Cierre: línea de los Andes + botones */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0">
          <svg
            className="h-14 w-full sm:h-20"
            viewBox="0 0 1200 200"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              ref={lineRef}
              d="M0 150 120 110l100 30 140-70 160 50 130-35 150 45 120-30 140 40 140-25 100 20"
              fill="none"
              stroke="var(--color-gold)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              pathLength={1}
              strokeDasharray="1"
              style={{ strokeDashoffset: 1 }}
            />
          </svg>
        </div>
        <div
          ref={ctaRef}
          className="absolute inset-x-0 bottom-[9svh] mx-auto flex sm:bottom-[14svh] max-w-6xl flex-col gap-3 px-6 sm:flex-row"
          style={{ opacity: 0, pointerEvents: "none" }}
        >
          <Link
            href={ctaPrimario.href}
            className="w-fit rounded-sm bg-gold px-6 py-3 text-sm font-semibold uppercase tracking-wide text-navy-dark transition-colors hover:bg-gold-light"
          >
            {ctaPrimario.label}
          </Link>
          <Link
            href={ctaSecundario.href}
            className="w-fit rounded-sm border border-gold px-6 py-3 text-sm font-semibold uppercase tracking-wide text-cream transition-colors hover:bg-gold hover:text-navy-dark"
          >
            {ctaSecundario.label}
          </Link>
        </div>

        {/* Indicador de capítulos (escritorio) */}
        <ol className="absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col gap-4 text-right lg:flex">
          {capitulos.map((c, i) => (
            <li key={c.titulo}>
              <span
                ref={(el) => {
                  dotRefs.current[i] = el;
                }}
                data-active={i === 0 ? "true" : "false"}
                className="recorrido-dot flex items-center justify-end gap-3 text-[11px] font-semibold uppercase tracking-[0.25em]"
              >
                {String(i + 1).padStart(2, "0")}
                <span className="recorrido-dot-bar h-px bg-gold" aria-hidden="true" />
              </span>
            </li>
          ))}
        </ol>

        {/* Barra de progreso (celular) */}
        <div className="absolute inset-x-6 top-4 h-px bg-cream/20 lg:hidden" aria-hidden="true">
          <div ref={barRef} className="h-px origin-left bg-gold" style={{ transform: "scaleX(0)" }} />
        </div>

        {/* Pista para deslizar */}
        <div
          ref={hintRef}
          className="pointer-events-none absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-cream/70"
          aria-hidden="true"
        >
          Deslizá
          <span className="recorrido-hint h-8 w-px bg-gold" />
        </div>
      </div>
    </section>
  );
}
