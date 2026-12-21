'use client'

import { useEffect, useRef } from 'react'

export default function LoadMore({ remaining, onLoadMore }: { remaining: number; onLoadMore: () => void }) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const onLoadMoreRef = useRef(onLoadMore)

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore
  }, [onLoadMore])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onLoadMoreRef.current()
    }, { rootMargin: '600px 0px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [remaining])

  return (
    <div ref={sentinelRef} className="flex justify-center py-2">
      <button type="button" onClick={onLoadMore} className="min-h-11 rounded-xl border border-border bg-card px-5 text-sm font-bold text-foreground transition hover:border-primary">
        {`Onyesha mechi zaidi (${remaining})`}
      </button>
    </div>
  )
}
