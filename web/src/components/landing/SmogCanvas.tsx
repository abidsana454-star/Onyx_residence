/**
 * Drifting smog for the home hero (bottom-left + bottom-right), centre kept clear for the title.
 *
 * Soft cloud sprites (public/renders/smog-*.webp, ~15 KB each) moved only with CSS transform + opacity,
 * so the browser animates them on the GPU — no JavaScript runs per frame (fast pages, good Lighthouse score).
 * People who ask their device to reduce motion see still smog.
 */
type Puff = { side: "l" | "r"; x: number; y: number; size: number; dur: number; delay: number; sprite: number; dx: number; dy: number; rot: number; o: number };

// x / y = start offset from the corner in % of the hero; size in vh; dx/dy = drift (vw / vh) per half cycle
const PUFFS: Puff[] = [
  { side: "l", x: -14, y: -12, size: 62, dur: 26, delay: -3, sprite: 1, dx: 4, dy: -3, rot: 18, o: 0.95 },
  { side: "l", x: -4, y: -18, size: 48, dur: 21, delay: -11, sprite: 2, dx: 5, dy: -4, rot: -22, o: 0.8 },
  { side: "l", x: -20, y: 4, size: 56, dur: 30, delay: -17, sprite: 3, dx: 3, dy: -5, rot: 26, o: 0.85 },
  { side: "l", x: 4, y: -8, size: 38, dur: 18, delay: -6, sprite: 4, dx: 4, dy: -3, rot: -14, o: 0.7 },
  { side: "l", x: -10, y: -26, size: 44, dur: 24, delay: -20, sprite: 2, dx: 3, dy: -4, rot: 20, o: 0.65 },
  { side: "r", x: -14, y: -12, size: 60, dur: 27, delay: -8, sprite: 3, dx: 4, dy: -3, rot: -18, o: 0.95 },
  { side: "r", x: -4, y: -20, size: 46, dur: 22, delay: -2, sprite: 1, dx: 5, dy: -4, rot: 24, o: 0.8 },
  { side: "r", x: -20, y: 2, size: 58, dur: 31, delay: -14, sprite: 4, dx: 3, dy: -5, rot: -26, o: 0.85 },
  { side: "r", x: 3, y: -6, size: 36, dur: 19, delay: -12, sprite: 2, dx: 4, dy: -3, rot: 16, o: 0.7 },
  { side: "r", x: -9, y: -27, size: 42, dur: 25, delay: -5, sprite: 3, dx: 3, dy: -4, rot: -20, o: 0.65 },
];

const CSS = `
[data-smog]{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
[data-smog] [data-puff]{position:absolute;width:min(var(--s),36vw);aspect-ratio:1;background-size:contain;background-repeat:no-repeat;
  opacity:0;will-change:transform,opacity;animation:smogDrift var(--d) ease-in-out var(--delay) infinite}
@keyframes smogDrift{
  0%{opacity:0;transform:translate3d(0,0,0) scale(.85) rotate(0deg)}
  18%{opacity:var(--o)}
  50%{transform:translate3d(var(--dx),var(--dy),0) scale(1.02) rotate(calc(var(--r) * .5))}
  82%{opacity:calc(var(--o) * .8)}
  100%{opacity:0;transform:translate3d(calc(var(--dx) * 2),calc(var(--dy) * 2),0) scale(1.15) rotate(var(--r))}
}
@media (max-width:640px){[data-smog] [data-puff]{width:min(calc(var(--s) * .5),30vw)}[data-smog] [data-inner]{display:none}}
@media (prefers-reduced-motion:reduce){[data-smog] [data-puff]{animation:none;opacity:calc(var(--o) * .6)}}
`;

export function SmogCanvas() {
  return (
    <div aria-hidden data-smog>
      <style>{CSS}</style>
      {PUFFS.map((p, i) => {
        const inward = p.side === "l" ? 1 : -1;
        return (
          <span
            key={i}
            data-puff={p.side}
            data-inner={p.x > 0 ? "" : undefined}
            style={{
              [p.side === "l" ? "left" : "right"]: `${p.x}%`,
              bottom: `${p.y}%`,
              backgroundImage: `url(/renders/smog-${p.sprite}.webp)`,
              "--s": `${p.size}vh`,
              "--d": `${p.dur}s`,
              "--delay": `${p.delay}s`,
              "--dx": `${inward * p.dx}vw`,
              "--dy": `${p.dy}vh`,
              "--r": `${p.rot}deg`,
              "--o": p.o,
            } as React.CSSProperties}
          />
        );
      })}
    </div>
  );
}
