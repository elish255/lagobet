export default function Loading() {
  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 px-4 py-6 md:px-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Inapakia ukurasa...</span>
      <div className="h-14 animate-pulse rounded-xl bg-card" />
      <div className="grid gap-4 lg:grid-cols-[210px_minmax(0,1fr)_320px]">
        <div className="hidden h-96 animate-pulse rounded-xl bg-card lg:block" />
        <div className="h-96 animate-pulse rounded-xl bg-card" />
        <div className="hidden h-96 animate-pulse rounded-xl bg-card lg:block" />
      </div>
    </div>
  )
}
