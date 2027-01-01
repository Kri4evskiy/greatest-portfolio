const MONO_FONT_FAMILY = 'var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, Menlo, monospace'

const S_GEOMETRY_PATH =
  'M 146 128 L 146 122 L 134 110 L 98 110 L 86 122 L 86 148 L 98 160 L 134 160 L 146 172 L 146 198 L 134 210 L 98 210 L 86 198 L 86 192'
const K_STEM_PATH = 'M 176 110 L 176 210'
const K_CHEVRON_PATH = 'M 234 110 L 186 160 L 234 210'

/**
 * Pure Server Component circular code-orbit + geometric monospace `SK` monogram for the `/` Hero statement block.
 * Uses semantic CSS variables (`--brand-accent`, `--foreground`) so it adapts across all themes
 * and Light/Dark modes with 0 KB client JS.
 */
export function HeroMonogramCodeOrbit() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none hidden sm:block absolute right-0 min-[930px]:right-6 top-1/2 z-0 -translate-y-1/2"
    >
      <svg
        viewBox="0 0 320 320"
        aria-hidden="true"
        focusable="false"
        className="h-60 w-auto md:h-72 lg:h-78.75 opacity-[0.45] min-[831px]:opacity-100 transition-opacity duration-300"
        style={{ fontFamily: MONO_FONT_FAMILY }}
      >
        <defs>
          <path id="hero-sk-code-orbit-path" d="M 160,26 A 134,134 0 1,1 160,294 A 134,134 0 1,1 160,26" />
        </defs>

        {/* Outer dashed ring and inner solid architectural ring */}
        <circle
          cx={160}
          cy={160}
          r={150}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeOpacity={0.1}
          strokeWidth={1}
          strokeDasharray="2 6"
        />
        <circle
          cx={160}
          cy={160}
          r={116}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeOpacity={0.11}
          strokeWidth={1}
        />

        {/* Cardinal registration ticks and diagonal coral pins on inner ring */}
        <g stroke="hsl(var(--foreground))" strokeOpacity={0.22} strokeWidth={1}>
          <line x1={160} y1={40} x2={160} y2={48} />
          <line x1={160} y1={272} x2={160} y2={280} />
          <line x1={40} y1={160} x2={48} y2={160} />
          <line x1={272} y1={160} x2={280} y2={160} />
        </g>
        <circle cx={242} cy={78} r={2} fill="hsl(var(--brand-accent))" fillOpacity={0.75} />
        <circle cx={78} cy={242} r={2} fill="hsl(var(--brand-accent))" fillOpacity={0.75} />

        {/* Circular code signature */}
        <text fontSize={10} letterSpacing="2.4px" fill="hsl(var(--foreground))" fillOpacity={0.3}>
          <textPath href="#hero-sk-code-orbit-path" startOffset="0%">
            <tspan fill="hsl(var(--brand-accent))" fillOpacity={0.78}>
              export const
            </tspan>
            {' build = (intent) '}
            <tspan fill="hsl(var(--brand-accent))" fillOpacity={0.78}>
              {'=>'}
            </tspan>
            {' resilient(web) // react · next.js · node · python · '}
            <tspan fill="hsl(var(--brand-accent))" fillOpacity={0.78}>
              return
            </tspan>
            {' sk · '}
          </textPath>
        </text>

        {/* Horizontal typographic guide hairlines */}
        <g stroke="hsl(var(--foreground))" strokeOpacity={0.07} strokeWidth={1} strokeDasharray="2 4">
          <line x1={76} y1={110} x2={244} y2={110} />
          <line x1={76} y1={160} x2={244} y2={160} />
          <line x1={76} y1={210} x2={244} y2={210} />
        </g>

        {/* Geometric monospace SK under-stroke body */}
        <g
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeOpacity={0.1}
          strokeWidth={12}
          strokeLinecap="square"
          strokeLinejoin="miter"
        >
          <path d={S_GEOMETRY_PATH} />
          <path d={K_STEM_PATH} />
          <path d={K_CHEVRON_PATH} />
        </g>

        {/* Geometric monospace SK precision line */}
        <g
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeOpacity={0.38}
          strokeWidth={2}
          strokeLinecap="square"
          strokeLinejoin="miter"
        >
          <path d={S_GEOMETRY_PATH} />
          <path d={K_STEM_PATH} />
          <path d={K_CHEVRON_PATH} />
        </g>

        {/* Surgical brand-accent highlights */}
        <path
          d="M 102 160 L 130 160"
          fill="none"
          stroke="hsl(var(--brand-accent))"
          strokeOpacity={0.78}
          strokeWidth={2}
          strokeLinecap="square"
        />
        <path
          d="M 200 146 L 186 160 L 200 174"
          fill="none"
          stroke="hsl(var(--brand-accent))"
          strokeOpacity={0.82}
          strokeWidth={2.2}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <circle cx={146} cy={128} r={2.5} fill="hsl(var(--brand-accent))" fillOpacity={0.85} />
        <circle cx={86} cy={192} r={2.5} fill="hsl(var(--brand-accent))" fillOpacity={0.85} />
        <circle cx={176} cy={110} r={2.5} fill="hsl(var(--brand-accent))" fillOpacity={0.85} />

        {/* Micro bottom caption */}
        <text
          x={160}
          y={244}
          textAnchor="middle"
          fontSize={8.5}
          letterSpacing="0.2em"
          fill="hsl(var(--foreground))"
          fillOpacity={0.28}
        >
          {'// SK · 01'}
        </text>
      </svg>
    </div>
  )
}
