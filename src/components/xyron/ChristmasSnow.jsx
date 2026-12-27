import React, { useEffect, useRef } from "react";
import { getSetting } from "../../lib/settings";

// Festive overlay for the chat: falling snow and a string of coloured lights along the top.
// Purely decorative: it never takes clicks, sits behind the chat UI, and stops when the person
// has asked the system for reduced motion. Turn it off with the "christmasMode" setting.
const LIGHTS = ["#ef4444", "#22c55e", "#facc15", "#60a5fa", "#f472b6"];

export default function ChristmasSnow() {
  const canvasRef = useRef(null);
  const enabled = getSetting("christmasMode", true) !== false;

  useEffect(() => {
    if (!enabled) return undefined;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const canvas = canvasRef.current;
    if (!canvas || reduce) return undefined;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, raf = 0, flakes = [];

    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(120, Math.max(40, Math.floor((w * h) / 14000)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.6,
        vy: 0.4 + Math.random() * 0.9,
        vx: -0.3 + Math.random() * 0.6,
        drift: Math.random() * Math.PI * 2,
      }));
    };

    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (const f of flakes) {
        f.drift += 0.01;
        f.x += f.vx + Math.sin(f.drift) * 0.25;
        f.y += f.vy;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        if (f.x > w + 5) f.x = -5;
        if (f.x < -5) f.x = w + 5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    size();
    tick();
    window.addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1]">
      <canvas ref={canvasRef} className="absolute inset-0" />
      <div className="absolute inset-x-0 top-0 flex h-3 items-center justify-around overflow-hidden">
        {Array.from({ length: 36 }, (_, i) => (
          <span
            key={i}
            className="xyron-xmas-bulb block h-2 w-2 rounded-full"
            style={{
              background: LIGHTS[i % LIGHTS.length],
              boxShadow: `0 0 6px ${LIGHTS[i % LIGHTS.length]}`,
              animationDelay: `${(i % 5) * 0.4}s`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes xyron-xmas-twinkle { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
        .xyron-xmas-bulb { animation: xyron-xmas-twinkle 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .xyron-xmas-bulb { animation: none; } }
      `}</style>
    </div>
  );
}
