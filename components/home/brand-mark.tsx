import Image from 'next/image'

export default function BrandMark({ size = 30, className = 'text-lg' }: { size?: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Image src="/icons/icon-192.png" alt="" width={size} height={size} className="object-contain" style={{ width: size, height: size }} />
      <span className={`font-black leading-none tracking-tight text-foreground ${className}`}>LAGO<span className="text-brand-text">BET</span></span>
    </span>
  )
}
