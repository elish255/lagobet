export function AviatorRays() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -inset-1/2 animate-[spin_90s_linear_infinite] bg-[repeating-conic-gradient(from_0deg_at_50%_50%,var(--border)_0deg_3deg,transparent_3deg_15deg)] opacity-60 motion-reduce:animate-none [-webkit-mask-image:radial-gradient(circle_at_50%_50%,black_0%,transparent_70%)] [mask-image:radial-gradient(circle_at_50%_50%,black_0%,transparent_70%)]" />
    </div>
  )
}
