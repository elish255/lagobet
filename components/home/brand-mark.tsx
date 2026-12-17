import Image from 'next/image'

export default function BrandMark({ size = 30, className = 'text-lg', inverted = false, showIcon = true }: { size?: number; className?: string; inverted?: boolean; showIcon?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {showIcon && <Image src="/icons/icon-192.png" alt="" width={size} height={size} className="object-contain" style={{ width: size, height: size }} />}
      <span className={`font-black leading-none tracking-tight ${inverted ? 'text-on-media' : 'text-foreground'} ${className}`}>LAGO<span className={inverted ? 'text-on-media' : 'text-brand-text'}>BET</span></span>
    </span>
  )
}
