export default function MatchTags({ isHot, isBoosted }: { isHot: boolean; isBoosted: boolean }) {
  if (!isHot && !isBoosted) return null
  return (
    <span className="flex shrink-0 items-center">
      {isHot && <span className="-skew-x-12 bg-crash px-1.5 py-0.5 text-[10px] font-black uppercase italic leading-none text-on-media">Hot</span>}
      {isBoosted && <span className="-skew-x-12 bg-up px-1.5 py-0.5 text-[10px] font-black uppercase italic leading-none text-on-media">Best odds</span>}
    </span>
  )
}
