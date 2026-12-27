"use client";

// Page-wide motion for the landing page, all on GSAP's one ticker:
//  - Lenis smooth scroll (off under reduced motion), anchor links through it
//  - the header steps aside on scroll down and returns on scroll up
//  - reveals: phones and numbers settle into place as they arrive
//  - primary buttons flood with ink from the side the pointer came in
// Nothing here runs when the visitor prefers reduced motion; the CSS shows
// everything in place and keeps plain hover states.

import { useEffect } from "react";

export function SiteMotion() {
  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains("motion")) return;
    let cancelled = false;
    const offs: (() => void)[] = [];

    (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      // smooth scroll on the shared ticker
      const lenis = new Lenis({ lerp: 0.12, anchors: false });
      const raf = (t: number) => lenis.raf(t * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
      lenis.on("scroll", ScrollTrigger.update);
      offs.push(() => { gsap.ticker.remove(raf); lenis.destroy(); });

      // header steps aside
      let last = 0;
      lenis.on("scroll", ({ scroll }: { scroll: number }) => {
        if (Math.abs(scroll - last) < 4) return;
        html.classList.toggle("hdr-away", scroll > 160 && scroll > last);
        html.classList.toggle("hdr-solid", scroll > 40);
        last = scroll;
      });

      // in-page links glide, and focus lands where the link points
      const onClick = (e: MouseEvent) => {
        const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
        if (!a) return;
        const target = document.querySelector<HTMLElement>(a.getAttribute("href")!);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -24, duration: 1.4, onComplete: () => {
          if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
        } });
        history.replaceState(null, "", a.getAttribute("href"));
      };
      document.addEventListener("click", onClick);
      offs.push(() => document.removeEventListener("click", onClick));

      // hero lines arrive on an arc, then the rest of the hero settles
      const lines = gsap.utils.toArray<HTMLElement>(".ch-hero .line");
      gsap.fromTo(lines, { yPercent: 105, rotate: 2.5 }, { yPercent: 0, rotate: 0, duration: 1.2, ease: "expo.out", stagger: 0.08, delay: 0.05 });
      gsap.fromTo(".ch-hero [data-after]", { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 1, ease: "expo.out", stagger: 0.06, delay: 0.45 });

      // reveals: land and settle
      gsap.set("[data-reveal]", { y: 40, rotate: 1.5 });
      ScrollTrigger.batch("[data-reveal]", {
        start: "top 88%",
        once: true,
        onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, rotate: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, overwrite: true }),
      });

      // scorecard rows ink in one after another as the card arrives
      ScrollTrigger.create({
        trigger: ".card",
        start: "top 80%",
        once: true,
        onEnter: () => gsap.fromTo(".card-row:not(.card-head)", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 1, ease: "expo.out", stagger: 0.09 }),
      });

      // the big numbers count from the earlier figure up to the latest
      const num = document.querySelector<HTMLElement>(".move-num span:last-of-type");
      if (num) {
        const to = Number(num.firstChild?.textContent || 0);
        const from = Number(document.querySelector(".move-num span")?.firstChild?.textContent || 0);
        const o = { v: from };
        ScrollTrigger.create({
          trigger: num, start: "top 85%", once: true,
          onEnter: () => gsap.to(o, { v: to, duration: 1.6, ease: "expo.out", onUpdate: () => { if (num.firstChild) num.firstChild.textContent = String(Math.round(o.v)); } }),
        });
      }

      // primary buttons: ink floods from the pointer's side
      const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
      if (fine) {
        document.querySelectorAll<HTMLElement>("[data-fill]").forEach((btn) => {
          const fill = btn.querySelector<HTMLElement>(".btn-fill");
          if (!fill) return;
          const at = (e: PointerEvent) => { const r = btn.getBoundingClientRect(); return `${e.clientX - r.left}px ${e.clientY - r.top}px`; };
          let closed = true;
          const open = (o: string) => {
            if (closed) gsap.set(fill, { clipPath: `circle(0% at ${o})` });
            closed = false;
            btn.classList.add("is-filled");
            gsap.to(fill, { clipPath: `circle(150% at ${o})`, duration: 0.6, ease: "power3.out", overwrite: true });
          };
          const close = (o: string) => {
            btn.classList.remove("is-filled");
            gsap.to(fill, { clipPath: `circle(0% at ${o})`, duration: 0.5, ease: "power3.out", overwrite: true, onComplete: () => { closed = true; } });
          };
          const enter = (e: PointerEvent) => open(at(e));
          const leave = (e: PointerEvent) => close(at(e));
          const focus = () => btn.matches(":focus-visible") && open("50% 50%");
          const blur = () => close("50% 50%");
          btn.addEventListener("pointerenter", enter);
          btn.addEventListener("pointerleave", leave);
          btn.addEventListener("focus", focus);
          btn.addEventListener("blur", blur);
          offs.push(() => {
            btn.removeEventListener("pointerenter", enter);
            btn.removeEventListener("pointerleave", leave);
            btn.removeEventListener("focus", focus);
            btn.removeEventListener("blur", blur);
          });
        });
      }

      // fonts and images change layout: let the triggers measure again
      document.fonts?.ready.then(() => ScrollTrigger.refresh());
      addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
    })();

    return () => { cancelled = true; offs.forEach((f) => f()); };
  }, []);

  return null;
}
