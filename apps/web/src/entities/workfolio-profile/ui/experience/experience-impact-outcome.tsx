interface ExperienceImpactOutcomeProps {
  label: string
  outcome: string
}

/** Shared Server Component rendering the left-accented 1-line business impact outcome in experience rows. */
export function ExperienceImpactOutcome({ label, outcome }: ExperienceImpactOutcomeProps) {
  return (
    <p className="border-l-2 border-brand-accent/60 pl-3 text-xs leading-relaxed text-foreground/90 sm:text-[13px]">
      <span className="mr-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-accent">
        {label}:
      </span>
      <span>{outcome}</span>
    </p>
  )
}
