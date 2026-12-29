interface LogoProps {
  className?: string
  color?: string
  accent?: string
  compact?: boolean
}

/** Original two-line serif wordmark "Kuah Kuwi" (SVG). */
export function Logo({ className = 'h-14 w-auto', color = '#85101F', accent = '#85101F', compact = false }: LogoProps) {
  return (
    <svg viewBox="0 0 140 72" className={className} role="img" aria-label="Kuah Kuwi">
      {!compact && (
        <g fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" opacity=".85">
          <path d="M118 16 c-3 -4 3 -6 0 -10" />
          <path d="M124 16 c-3 -4 3 -6 0 -10" />
        </g>
      )}
      <text x="70" y="32" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="34" letterSpacing="-1" fill={color}>Kuah</text>
      <text x="70" y="64" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="34" letterSpacing="-1" fill={accent}>Kuwi</text>
    </svg>
  )
}

export function LogoInline({ className = 'h-9 w-auto', color = '#85101F' }: { className?: string; color?: string }) {
  return <Logo className={className} color={color} accent={color} compact />
}
