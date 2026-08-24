export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id="cp-logo-grad" x1="0" y1="0" x2="24" y2="24">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" stroke="url(#cp-logo-grad)" strokeWidth="2" />
      <path
        d="M9 8.5L5.5 12L9 15.5M15 8.5L18.5 12L15 15.5"
        stroke="url(#cp-logo-grad)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}


