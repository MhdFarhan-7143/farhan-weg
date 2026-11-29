interface IslamicPatternProps {
  className?: string;
  opacity?: number;
}

export function IslamicPattern({className = '', opacity = 0.06}: IslamicPatternProps) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{opacity}}
    >
      <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id="khatam-lattice"
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            {/* Subtle 8-pointed Rub el Hizb geometric lattice */}
            <rect
              x="24"
              y="24"
              width="48"
              height="48"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.75"
            />
            <rect
              x="24"
              y="24"
              width="48"
              height="48"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.75"
              transform="rotate(45 48 48)"
            />
            <circle
              cx="48"
              cy="48"
              r="8"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.65"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#khatam-lattice)" />
      </svg>
    </div>
  );
}

export function KhatamMedallion({className = 'w-6 h-6'}: {className?: string}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        x="11"
        y="11"
        width="26"
        height="26"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <rect
        x="11"
        y="11"
        width="26"
        height="26"
        stroke="currentColor"
        strokeWidth="1.4"
        transform="rotate(45 24 24)"
      />
      <circle cx="24" cy="24" r="4" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}
