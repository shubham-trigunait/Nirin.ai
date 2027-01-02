/** How much of today's goal is done. Decoration: the number beside it says the same. */
export function Ring({ done, goal, size, width }: { done: number; goal: number; size: number; width: number }) {
  const r = (size - width) / 2 - .5, round = 2 * Math.PI * r, c = { cx: size / 2, cy: size / 2, r, strokeWidth: width };
  return <svg className="ring" viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle {...c} />{done > 0 && <circle className="on" {...c} strokeDasharray={`${round * Math.min(1, done / goal)} ${round}`} />}</svg>;
}
