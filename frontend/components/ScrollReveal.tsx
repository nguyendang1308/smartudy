"use client";

import { useEffect } from "react";

// Mirrors the original scroll-reveal script: observe every `.reveal` element and
// add `.in` once it scrolls into view. Rendered once near the end of the page.
// (prefers-reduced-motion is handled in globals.css, which forces .reveal visible.)
export function ScrollReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.14 },
    );

    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return null;
}
