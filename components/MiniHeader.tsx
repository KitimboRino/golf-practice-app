"use client";

// The compact title bar. Screen headers (.hdr) carry a big display title and
// scroll away with the page; once the title has gone under the top edge this
// bar slides in with the back button and the title in small, so the screen
// keeps its name and its way out without a quarter of the phone pinned to a
// header. One instance for the whole app: it reads whichever .hdr is on
// screen, so no screen has to opt in.
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

type Bar = { title: string; back: HTMLButtonElement | null } | null;

export function MiniHeader() {
  const [bar, setBar] = useState<Bar>(null);

  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const hdr = document.querySelector<HTMLElement>("main .hdr");
      const title = hdr?.querySelector<HTMLElement>(".hdr-title");
      if (!hdr || !title) { setBar(null); return; }
      // shown once the big title is fully under the bar's own height
      const gone = title.getBoundingClientRect().bottom < 56;
      if (!gone) { setBar(null); return; }
      const back = hdr.querySelector<HTMLButtonElement>('.hdr-row > .icon-btn:first-child[aria-label="Back"]');
      const text = title.textContent?.trim() ?? "";
      setBar((b) => (b && b.title === text && b.back === back ? b : { title: text, back }));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    window.addEventListener("scroll", onScroll, { passive: true });
    // screens swap without a scroll (More's sub-screens, tabs): re-check then too
    // (main is re-keyed per tab, so watch above it)
    const mo = new MutationObserver(onScroll);
    mo.observe(document.body, { childList: true, subtree: true });
    check();
    return () => { window.removeEventListener("scroll", onScroll); mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className={"mini-hdr" + (bar ? " on" : "")} aria-hidden={!bar}>
      {bar?.back && (
        <button className="mini-hdr-back" onClick={() => bar.back?.click()} aria-label="Back" tabIndex={bar ? 0 : -1}>
          <Icon name="arrow_back" size={20} />
        </button>
      )}
      <span className="mini-hdr-t">{bar?.title}</span>
      <button className="mini-hdr-top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Back to top" tabIndex={bar ? 0 : -1}>
        <Icon name="arrow_upward" size={18} />
      </button>
    </div>
  );
}
