// A carved oval frame drawn in pen: the one ornamental object on the page.
export default function Frame({ children, size = "md" }: { children: React.ReactNode; size?: "md" | "lg" }) {
  return (
    <div className={`frame frame-${size}`}>
      <svg viewBox="0 0 240 300" className="frame-art" aria-hidden="true">
        <defs>
          <clipPath id="oval-window">
            <ellipse cx="120" cy="150" rx="92" ry="122" />
          </clipPath>
        </defs>
        <rect x="4" y="4" width="232" height="292" fill="none" stroke="var(--ink)" strokeWidth="2.2" />
        <rect x="11" y="11" width="218" height="278" fill="none" stroke="var(--ink)" strokeWidth="0.7" />
        <ellipse cx="120" cy="150" rx="104" ry="134" fill="none" stroke="var(--ink)" strokeWidth="1.6" />
        <ellipse cx="120" cy="150" rx="98" ry="128" fill="none" stroke="var(--gilt)" strokeWidth="3" />
        <ellipse cx="120" cy="150" rx="92" ry="122" fill="none" stroke="var(--ink)" strokeWidth="1.2" />
        {/* bead moulding */}
        {Array.from({ length: 48 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2;
          return <circle key={i} cx={(120 + Math.cos(a) * 104).toFixed(2)} cy={(150 + Math.sin(a) * 134).toFixed(2)} r="1.6" fill="var(--ink)" />;
        })}
        {/* corner spandrel hatching */}
        {[
          [11, 11],
          [229, 11],
          [11, 289],
          [229, 289],
        ].map(([x, y], k) => (
          <g key={k}>
            {Array.from({ length: 9 }, (_, i) => (
              <line
                key={i}
                x1={x}
                y1={y + (y < 150 ? i * 7 : -i * 7)}
                x2={x + (x < 120 ? i * 7 : -i * 7)}
                y2={y}
                stroke="var(--ink)"
                strokeWidth="0.5"
              />
            ))}
          </g>
        ))}
        {/* cartouche at the crown */}
        <path d="M96 16 Q120 2 144 16 Q132 26 120 22 Q108 26 96 16Z" fill="var(--vellum)" stroke="var(--ink)" strokeWidth="1" />
      </svg>
      <div className="frame-window">{children}</div>
    </div>
  );
}
