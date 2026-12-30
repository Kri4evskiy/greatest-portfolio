/**
 * Pure Server Component decorative intertwined `SK` monogram for the `/` Hero statement block.
 * Uses semantic CSS variables (`--brand-accent`, `--foreground`) so it automatically adapts
 * across Warm Paper, Graphite, and Sepia palettes in both Light and Dark modes with 0 KB JS.
 */
export function HeroMonogramMark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none hidden sm:block absolute right-0 top-1/2 z-0 -translate-y-1/2"
    >
      <svg
        viewBox="0 0 320 320"
        aria-hidden="true"
        focusable="false"
        className="h-60 w-auto md:h-72 lg:h-78.75 opacity-[0.11] md:opacity-[0.15] lg:opacity-[0.26] dark:opacity-[0.10] dark:md:opacity-[0.14] dark:lg:opacity-[0.22] transition-opacity duration-300"
      >
        <defs>
          <linearGradient id="hero-sk-accent-grad" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="hsl(var(--brand-accent))" stopOpacity={1} />
            <stop offset="58%" stopColor="hsl(var(--brand-accent))" stopOpacity={0.68} />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity={0.32} />
          </linearGradient>

          <linearGradient id="hero-sk-stem-grad" x1="10%" y1="10%" x2="90%" y2="90%">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity={0.72} />
            <stop offset="52%" stopColor="hsl(var(--brand-accent))" stopOpacity={0.58} />
            <stop offset="100%" stopColor="hsl(var(--brand-accent))" stopOpacity={0.22} />
          </linearGradient>

          <mask id="hero-sk-weave-mask">
            <rect width="320" height="320" fill="#ffffff" />
            <text
              x="126"
              y="252"
              textAnchor="middle"
              fontSize="266"
              fill="#000000"
              stroke="#000000"
              strokeWidth="14"
              strokeLinejoin="round"
              style={{ fontFamily: 'var(--font-lora), Georgia, serif', fontStyle: 'italic', fontWeight: 400 }}
            >
              S
            </text>
          </mask>
        </defs>

        {/* Subtle architectural hairline orbit ring */}
        <circle
          cx="164"
          cy="160"
          r="138"
          fill="none"
          stroke="hsl(var(--brand-accent))"
          strokeOpacity={0.22}
          strokeWidth={1}
          strokeDasharray="3 6"
        />

        {/* Intertwined classic serif K masked softly behind the italic S */}
        <g mask="url(#hero-sk-weave-mask)" fill="url(#hero-sk-stem-grad)">
          <path d="M104 62 H160 V68 C148 69 142 73 142 84 V232 C142 243 148 247 160 248 V254 H104 V248 C116 247 122 243 122 232 V84 C122 73 116 69 104 68 Z" />
          <path d="M142 158 L218 74 C222 70 218 68 206 68 V62 H256 V68 C242 69 235 73 227 81 L160 156 Z" />
          <path d="M162 142 L238 236 C244 244 251 247 264 248 V254 H210 V248 C221 247 224 244 218 236 L146 152 Z" />
        </g>

        {/* Sweeping italic S matching the editorial Lora accent word in the Hero headline */}
        <text
          x="126"
          y="252"
          textAnchor="middle"
          fontSize="266"
          fill="url(#hero-sk-accent-grad)"
          style={{ fontFamily: 'var(--font-lora), Georgia, serif', fontStyle: 'italic', fontWeight: 400 }}
        >
          S
        </text>
      </svg>
    </div>
  )
}
