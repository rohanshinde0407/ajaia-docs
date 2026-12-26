/** Decorative ruler: 8.5 inches with eighth-inch ticks; numbers count from the left margin. */
export function Ruler() {
  return (
    <div aria-hidden className="no-print sticky top-0 z-[5] mx-auto hidden h-6 w-[816px] bg-canvas sm:block">
      <svg width="816" height="24" className="block text-stone-500">
        <rect y="4" width="816" height="15" fill="#dde0ee" /><rect x="96" y="4" width="624" height="15" fill="#fff" />
        {Array.from({ length: 67 }, (_, i) => i).map((i) => {
          const x = (i + 1) * 12;
          if ((i + 1) % 8 === 0) {
            const inch = Math.abs((i + 1) / 8 - 1);
            return inch ? <text key={i} x={x} y="15" fontSize="9" textAnchor="middle" fill="currentColor">{inch}</text> : null;
          }
          const h = (i + 1) % 4 === 0 ? 6 : 3;
          return <line key={i} x1={x} x2={x} y1={11.5 - h / 2} y2={11.5 + h / 2} stroke="currentColor" strokeWidth="0.75" />;
        })}
      </svg>
    </div>
  );
}
