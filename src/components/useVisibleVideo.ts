import { useEffect, useRef, useState } from 'react'

/** Only start after a visitor has stayed on the video, so anchor jumps skip the download. */
export default function useVisibleVideo(covered = false) {
  const ref = useRef<HTMLVideoElement>(null)
  const pausedByViewer = useRef(false)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const video = ref.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let inView = false
    let pending: number | undefined
    function sync() {
      clearTimeout(pending)
      if (!inView || document.hidden || reduced.matches || covered || pausedByViewer.current) {
        video.pause()
        return
      }
      const start = window.scrollY
      pending = window.setTimeout(() => {
        if (Math.abs(window.scrollY - start) > innerHeight * 0.18) {
          sync()
          return
        }
        if (!pausedByViewer.current && video.paused) void video.play().catch(() => setPlaying(false))
      }, 200)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.5
        sync()
      },
      { threshold: 0.5 },
    )
    observer.observe(video)
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    return () => {
      clearTimeout(pending)
      video.pause()
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
    }
  }, [covered])

  function togglePlayback() {
    const video = ref.current!
    pausedByViewer.current = !video.paused
    if (video.paused) void video.play().catch(() => setPlaying(false))
    else video.pause()
  }

  return {
    playing,
    togglePlayback,
    videoProps: {
      ref,
      muted: true,
      loop: true,
      playsInline: true,
      preload: 'none' as const,
      onPlaying: () => setPlaying(true),
      onPause: () => setPlaying(false),
    },
  }
}
