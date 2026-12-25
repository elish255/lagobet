const KIT_COLORS: [string, string][] = [
  ['#C8102E', '#FFFFFF'],
  ['#003399', '#FFD700'],
  ['#006B3F', '#FFFFFF'],
  ['#1C1C1C', '#FFD700'],
  ['#6CABDD', '#1C2C5B'],
  ['#EF0107', '#1C1C1C'],
  ['#59088E', '#FFD700'],
  ['#E87722', '#1C1C1C'],
  ['#00A550', '#FFD700'],
  ['#004D98', '#A50044'],
  ['#8B0000', '#FFFFFF'],
  ['#005F40', '#D4AF37'],
]

const PATTERNS = ['halves', 'band', 'diagonal', 'stripes', 'hoops', 'plain'] as const
const SHIELD = 'M20 2 L38 9 L38 26 C38 36 20 43 20 43 C20 43 2 36 2 26 L2 9 Z'

function hashName(name: string) {
  let hash = 0
  for (let index = 0; index < name.length; index++) hash = (Math.imul(hash, 31) + name.charCodeAt(index)) | 0
  return Math.abs(hash)
}

// Real club badges are licensed, so each team gets a stable crest derived from its name instead.
export default function TeamCrest({ name, size = 22 }: { name: string; size?: number }) {
  const hash = hashName(name)
  const [primary, secondary] = KIT_COLORS[hash % KIT_COLORS.length]
  const pattern = PATTERNS[(hash >> 4) % PATTERNS.length]
  const clipId = `crest-${hash.toString(36)}`

  return (
    <svg width={size} height={size} viewBox="0 0 40 44" aria-hidden="true" className="shrink-0">
      <defs>
        <clipPath id={clipId}><path d={SHIELD} /></clipPath>
      </defs>
      <path d={SHIELD} fill={primary} />
      <g clipPath={`url(#${clipId})`} fill={secondary}>
        {pattern === 'halves' && <rect x="20" y="0" width="20" height="44" />}
        {pattern === 'band' && <rect x="0" y="15" width="40" height="12" />}
        {pattern === 'diagonal' && <polygon points="44,0 44,44 0,44" />}
        {pattern === 'stripes' && <><rect x="8" y="0" width="7" height="44" /><rect x="25" y="0" width="7" height="44" /></>}
        {pattern === 'hoops' && <><rect x="0" y="10" width="40" height="7" /><rect x="0" y="26" width="40" height="7" /></>}
      </g>
      <path d={SHIELD} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
    </svg>
  )
}
