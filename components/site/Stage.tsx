"use client";

// The landing page's signature: the RangeCard logo becomes a putting green, ten
// balls land on it as you scroll, then the misses light up and the read appears.
// One variable drives it all: the scroll progress of the .bucket section.
//
// The SVG is server-rendered in its final state (all ten balls, the read), which
// is what reduced-motion visitors, crawlers and no-JS visitors see. With motion
// on, the driver takes over and sets every frame from the scroll position.

import { useEffect, useRef } from "react";
import { shots } from "@/lib/site";

const BLOB = "M42 20C22 20 6 36 6 56L6 130C6 172 40 206 82 206C124 206 174 192 188 152C198 124 182 96 156 94C132 92 108 84 94 66C82 50 68 20 42 20Z";
const HOLE = { x: 100, y: 128 };
const TEE = { x: 100, y: 330 };
const CX = 100, CY = 113; // centre of the logo, the zoom origin

// the icon square, in the blob's own units (inverse of the favicon transform)
const ICON = { x: -47.4, y: -36.4, s: 296.9, rx: 65.3 };

// progress windows (0..1 across the section)
const MORPH: [number, number] = [0.02, 0.2];
const BALLS: [number, number] = [0.22, 0.8];
const READ: [number, number] = [0.82, 0.92];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const win = (p: number, [a, b]: [number, number]) => clamp((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(",")})`;

const LOGO_WHITE = [244, 249, 243];
const GRASS = [63, 138, 87];
const MINT = [127, 217, 156];
const HOLE_INK = [15, 19, 33];

const counts = { right: shots.filter((s) => s.side === "right").length, left: shots.filter((s) => s.side === "left").length, on: shots.filter((s) => s.side === "on").length };

export function Stage() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || !document.documentElement.classList.contains("motion")) return;
    let cancelled = false;
    let cleanup = () => {};

    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
      const qa = <T extends Element>(s: string) => [...el.querySelectorAll<T>(s)];
      const zoom = q<SVGGElement>("[data-zoom]");
      const turf = q<SVGRectElement>("[data-turf]");
      const blob = q<SVGPathElement>("[data-blob]");
      const fringe = q<SVGPathElement>("[data-fringe]");
      const stripes = q<SVGGElement>("[data-stripes]");
      const logoBall = q<SVGCircleElement>("[data-logoball]");
      const flag = q<SVGGElement>("[data-flag]");
      const cloth = q<SVGPathElement>("[data-cloth]");
      const aim = q<SVGLineElement>("[data-aim]");
      const balls = qa<SVGGElement>("[data-ball]");
      const labels = qa<SVGTextElement>("[data-label]");
      const counter = q<HTMLSpanElement>("[data-count]");

      let p = 0;
      let lastCount = -1;

      const apply = () => {
        // 1. the logo becomes a green
        const m = inOut(win(p, MORPH));
        const s = lerp(0.62, 1, m);
        zoom.setAttribute("transform", `translate(${CX} ${CY}) scale(${s}) translate(${-CX} ${-CY})`);
        const big = 1600;
        turf.setAttribute("x", String(lerp(ICON.x, -big, m)));
        turf.setAttribute("y", String(lerp(ICON.y, -big, m)));
        turf.setAttribute("width", String(lerp(ICON.s, big * 2 + 200, m)));
        turf.setAttribute("height", String(lerp(ICON.s, big * 2 + 200, m)));
        turf.setAttribute("rx", String(lerp(ICON.rx, 0, m)));
        blob.setAttribute("fill", mix(LOGO_WHITE, GRASS, m));
        fringe.style.opacity = String(m);
        stripes.style.opacity = String(m * 0.5);
        // the logo's ball rolls onto the green and becomes the hole
        const r = outExpo(win(p, [MORPH[0] + 0.04, MORPH[1]]));
        logoBall.setAttribute("cx", String(lerp(168, HOLE.x, r)));
        logoBall.setAttribute("cy", String(lerp(46, HOLE.y, r)));
        logoBall.setAttribute("r", String(lerp(28, 4.2, r)));
        logoBall.setAttribute("fill", mix(MINT, HOLE_INK, r));
        const f = outExpo(win(p, [MORPH[1] - 0.04, MORPH[1] + 0.04]));
        flag.style.opacity = String(f);
        flag.setAttribute("transform", `translate(0 ${(1 - f) * 18})`);
        aim.style.opacity = String(0.4 * f * (1 - win(p, [BALLS[1], READ[0]])));

        // 2. ten balls, each in its own slot
        const slot = (BALLS[1] - BALLS[0]) / shots.length;
        let landed = 0;
        balls.forEach((g, i) => {
          const sh = shots[i];
          const t = clamp((p - BALLS[0] - i * slot) / (slot * 1.6));
          const ball = g.firstElementChild!.nextElementSibling as SVGCircleElement;
          const shadow = g.firstElementChild as SVGEllipseElement;
          const ring = g.lastElementChild as SVGCircleElement;
          if (t <= 0) { g.style.opacity = "0"; return; }
          g.style.opacity = "1";
          const dx = sh.x - TEE.x, dy = sh.y - TEE.y, len = Math.hypot(dx, dy);
          const roll = { x: sh.x + (dx / len) * 7, y: sh.y + (dy / len) * 7 };
          let x: number, y: number, h = 0;
          if (t < 0.8) {
            const u = t / 0.8;
            x = lerp(TEE.x, sh.x, u); y = lerp(TEE.y, sh.y, u);
            h = Math.sin(Math.PI * u);
          } else {
            const u = outExpo((t - 0.8) / 0.2);
            x = lerp(sh.x, roll.x, u); y = lerp(sh.y, roll.y, u);
            landed++;
          }
          shadow.setAttribute("cx", String(x)); shadow.setAttribute("cy", String(y + 1.5));
          shadow.style.opacity = String(0.35 * (1 - h * 0.7));
          ball.setAttribute("cx", String(x)); ball.setAttribute("cy", String(y - h * 34));
          ball.setAttribute("r", String(5 + h * 3.5));
          ring.setAttribute("cx", String(roll.x)); ring.setAttribute("cy", String(roll.y));
          // 3. the read: misses get a ring, staggered
          const rr = sh.side === "on" ? 0 : outExpo(clamp(win(p, READ) * 1.6 - i * 0.06));
          ring.style.opacity = String(rr);
          ring.setAttribute("r", String(lerp(16, 10, rr)));
        });
        const lt = win(p, READ);
        labels.forEach((l, i) => { l.style.opacity = String(clamp(lt * 2 - i * 0.3)); });
        counter.style.opacity = String(f);
        if (landed !== lastCount) { lastCount = landed; counter.textContent = `Ball ${landed} of 10`; }
      };

      // idle: the flag moves in the wind and the aim line follows the pointer
      const pointer = { x: 0, aim: 0 };
      const onMove = (e: PointerEvent) => { pointer.x = e.clientX / innerWidth - 0.5; };
      addEventListener("pointermove", onMove, { passive: true });
      let visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(el);
      const tick = (time: number) => {
        if (!visible) return;
        pointer.aim += (pointer.x - pointer.aim) * 0.06;
        const wave = Math.sin(time * 1.7) * 0.5 + Math.sin(time * 3.1) * 0.25;
        cloth.setAttribute("d", `M100 80 Q${112 + wave * 2} ${83 + wave} 125 ${86 + wave * 1.5} Q${112 - wave} ${91 + wave} 100 93 Z`);
        aim.setAttribute("transform", `rotate(${pointer.aim * 10} ${TEE.x} ${TEE.y})`);
        // at the top, the logo's ball waggles like a golfer settling over a shot
        const w = 1 - win(p, [MORPH[0], MORPH[0] + 0.05]);
        if (w > 0) {
          const r = outExpo(win(p, [MORPH[0] + 0.04, MORPH[1]]));
          logoBall.setAttribute("cx", String(lerp(168, HOLE.x, r) + Math.sin(time * 1.4) * 5 * w));
          logoBall.setAttribute("cy", String(lerp(46, HOLE.y, r) + Math.sin(time * 2.8) * 2 * w));
        }
      };
      gsap.ticker.add(tick);

      const st = ScrollTrigger.create({
        trigger: el.closest(".bucket")!,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => { p = self.progress; apply(); },
        onRefresh: (self) => { p = self.progress; apply(); },
      });
      apply();
      el.classList.add("is-live");

      cleanup = () => {
        st.kill();
        gsap.ticker.remove(tick);
        removeEventListener("pointermove", onMove);
        io.disconnect();
      };
    })();

    return () => { cancelled = true; cleanup(); };
  }, []);

  return (
    <div className="stage" ref={root}>
      <svg
        className="stage-svg"
        viewBox="-78 -20 372 330"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`A putting green with ten balls on it: ${counts.on} on line, ${counts.right} right of the target, ${counts.left} left. You lose it right.`}
      >
        <defs>
          <clipPath id="green-clip"><path d={BLOB} /></clipPath>
          <pattern id="mow" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
            <rect width="12" height="24" fill="rgba(255,255,255,0.16)" />
          </pattern>
        </defs>
        <g data-zoom>
          <rect data-turf className="turf" x="-1600" y="-1600" width="3400" height="3400" rx="0" />
          <path data-fringe className="fringe" d={BLOB} />
          <path data-blob d={BLOB} fill={`rgb(${GRASS.join(",")})`} />
          <g data-stripes clipPath="url(#green-clip)" style={{ opacity: 0.5 }}>
            <rect x="0" y="0" width="210" height="220" fill="url(#mow)" />
          </g>
          <line data-aim className="aim" x1={TEE.x} y1={TEE.y} x2={HOLE.x} y2={HOLE.y} style={{ opacity: 0 }} />
          <circle data-logoball cx={HOLE.x} cy={HOLE.y} r="4.2" fill="rgb(15,19,33)" />
          <g data-flag>
            <line className="pole" x1={HOLE.x} y1={HOLE.y} x2={HOLE.x} y2="78" />
            <path data-cloth className="cloth" d="M100 80 Q112 83 125 86 Q112 91 100 93 Z" />
          </g>
          {shots.map((s, i) => {
            const dx = s.x - TEE.x, dy = s.y - TEE.y, len = Math.hypot(dx, dy);
            const rx = s.x + (dx / len) * 7, ry = s.y + (dy / len) * 7;
            return (
              <g key={i} data-ball className={`ball ball-${s.side}`}>
                <ellipse className="ball-shadow" cx={rx} cy={ry + 1.5} rx="5.4" ry="3.6" />
                <circle className="ball-core" cx={rx} cy={ry} r="5" />
                <circle className="ball-ring" cx={rx} cy={ry} r="10" style={{ opacity: s.side === "on" ? 0 : 1 }} />
              </g>
            );
          })}
          <text data-label className="stage-label" x="210" y="146">{counts.right} right</text>
          <text data-label className="stage-label stage-label-dim" x="-14" y="104" textAnchor="end">{counts.left} left</text>
          <text data-label className="stage-label stage-label-dim" x={HOLE.x} y="238" textAnchor="middle">{counts.on} on line</text>
        </g>
      </svg>
      <span className="stage-count" data-count aria-hidden="true">Ball 10 of 10</span>
    </div>
  );
}
