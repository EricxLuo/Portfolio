import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react'
import { projects } from '../projects'
import { SocialLinks } from './Links'
import { smooth } from './signature'
import { createSculpture, type View } from './Sculpture'
import { ProjectSpread } from './ProjectSpread'

const desktop =
  '(min-width: 960px) and (min-height: 660px) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
const travel = 0.86
const signatureTravel = 1.6
const readingSpace = 0.145
const openingDuration = 3000
const exploreDuration = 2650

// Cross the still reading area promptly. Keep the pen moving at nearly
// constant speed through the initials, then brake as the first project settles.
function explorePosition(from: number, to: number, startOfFold: number, u: number, pinned: boolean) {
  const lead = Math.max(0, startOfFold - from)
  const glide = u + u ** 5 * (1 - u)
  // The mobile page has a longer approach after the knot is fully rewound.
  const travel = pinned ? glide : glide * (0.6 + 0.4 * glide)
  return from + lead * smooth(0, 0.09, u) + (to - from - lead) * travel
}

export default function ProjectJourney() {
  const root = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<ReturnType<typeof createSculpture> | null>(null)
  const initialTarget = useRef(location.hash.slice(1))
  const animated = scene === null ? null : Boolean(scene)
  const lead = animated ? signatureTravel : 1
  const stopAt = (i: number) => (lead + i * travel) * 100 + 'svh'
  const [current, setCurrent] = useState(0)
  const [pinned, setPinned] = useState(() => matchMedia(desktop).matches)
  const [working, setWorking] = useState(false)
  useLayoutEffect(() => {
    const canvas = root.current!.querySelector<HTMLCanvasElement>('canvas.signature')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let scene: ReturnType<typeof createSculpture>
    function start() {
      scene?.release()
      scene = reduced.matches ? undefined : createSculpture(canvas)
      setScene(scene)
    }
    function lost(e: Event) {
      e.preventDefault()
      scene?.release()
      scene = undefined
      setScene(undefined)
    }
    start()
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', start)
    reduced.addEventListener('change', start)
    return () => {
      scene?.release()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', start)
      reduced.removeEventListener('change', start)
    }
  }, [])
  useLayoutEffect(() => {
    if (scene === null) return
    const section = root.current!
    const viewport = section.querySelector<HTMLElement>('.stage')!
    const hero = section.querySelector<HTMLElement>('.hero')!
    const intro = section.querySelector<HTMLElement>('.intro')!
    const explore = intro.querySelector<HTMLAnchorElement>('a[href="#work"]')!
    const showroom = section.querySelector<HTMLElement>('.showroom')!
    const workTitle = showroom.querySelector<HTMLElement>('#work-title')!
    const edge = section.querySelector<HTMLElement>('.hero-edge')!
    const home = document.querySelector<HTMLAnchorElement>('a.monogram')!
    const panels = Array.from(section.querySelectorAll<HTMLElement>('.spread'))
    const wide = matchMedia(desktop)
    const motion = matchMedia('(prefers-reduced-motion: no-preference)')
    const fine = matchMedia('(pointer: fine)')
    let layout: View
    let origin = 0,
      frame = 0,
      last = 0,
      opening = 0
    let trip: { from: number; to: number; start: number } | undefined
    let glide: { position: number; target: number } | undefined
    let panelBounds: { top: number; bottom: number }[] = []
    let previousTrack = -1,
      previousCopy = -1,
      previousEdges = -1,
      previousScroll = -1
    let activeIndex = -1,
      showing = false
    function measure() {
      setPinned(wide.matches)
      const height = hero.offsetHeight
      const link = home.getBoundingClientRect()
      origin = section.getBoundingClientRect().top + window.scrollY
      layout = {
        width: document.documentElement.clientWidth,
        height,
        logoX: link.left + link.width * 0.5,
        logoY: link.top + link.height * 0.5,
        logoSize: link.width + 2,
      }
      panelBounds = panels.map((panel) => {
        const { top, bottom } = panel.getBoundingClientRect()
        return { top: top + window.scrollY - origin, bottom: bottom + window.scrollY - origin }
      })
      if (trip) trip.to = workPosition()
      previousTrack = previousScroll = -1
      schedule()
    }
    function choose(index: number) {
      if (activeIndex !== index) {
        activeIndex = index
        setCurrent(index)
      }
    }
    function projects(distance: number, phase: number) {
      if (wide.matches) {
        const incoming = scene ? smooth(1.37, signatureTravel, phase) : smooth(0.2, 0.9, phase)
        const position = Math.max(0, Math.min(panels.length - 1, (phase - lead) / travel))
        const index = Math.floor(position)
        const track = index + smooth(0.14, 0.86, position - index)
        choose(Math.round(track))
        const inProjects = incoming > 0.3
        if (showing !== inProjects) {
          showing = inProjects
          setWorking(showing)
        }
        if (!scene) section.style.setProperty('--exit', String(smooth(0, 0.72, phase)))
        section.style.setProperty('--enter', String(incoming))
        if (track === previousTrack) return
        previousTrack = track
        panels.forEach((panel, i) => {
          const delta = i - track
          panel.style.setProperty('--offset', String(delta))
          panel.style.setProperty('--away', String(Math.abs(delta)))
          panel.style.visibility = Math.abs(delta) >= 1 ? 'hidden' : 'visible'
        })
      } else {
        const vh = layout.height
        const visible = panelBounds.findIndex((rect) => rect.bottom > distance + vh * 0.34)
        choose(visible < 0 ? panels.length - 1 : visible)
        panels.forEach((panel, i) => {
          panel.style.removeProperty('visibility')
          panel.style.setProperty(
            '--reveal',
            String(motion.matches ? smooth(0, vh * 0.29, distance + vh - panelBounds[i].top) : 1),
          )
        })
      }
    }
    // Use the same clock for the link and the wire. A browser's default
    // anchor scroll can finish before the signature has time to unwind.
    function workPosition() {
      const work = document.getElementById('work')!
      return (
        window.scrollY +
        work.getBoundingClientRect().top -
        (parseFloat(getComputedStyle(work).scrollMarginTop) || 0)
      )
    }
    function goToWork(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        !motion.matches
      )
        return
      e.preventDefault()
      if (location.hash !== '#work') history.pushState(null, '', '#work')
      glide = undefined
      trip = { from: window.scrollY, to: workPosition(), start: performance.now() }
      schedule()
    }
    function cancelTrip() {
      trip = undefined
      glide = undefined
    }
    // Ease the actual scroll position so sticky sections, CSS timelines and
    // the signature stay in sync, even across a long fling.
    function onWheel(e: WheelEvent) {
      trip = undefined
      if (
        !motion.matches ||
        !fine.matches ||
        !e.cancelable ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        document.querySelector('dialog[open]')
      ) {
        glide = undefined
        return
      }
      const unit =
        e.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? innerHeight
          : e.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? 16
            : 1
      const delta = e.deltaY * unit
      const max = document.documentElement.scrollHeight - innerHeight
      // A reversal starts at the visible position, without old momentum.
      if (!glide || (glide.target - glide.position) * delta <= 0)
        glide = { position: window.scrollY, target: window.scrollY }
      glide.target = Math.max(0, Math.min(max, glide.target + delta))
      e.preventDefault()
      schedule()
    }
    function onKey(e: KeyboardEvent) {
      if (
        ['Escape', 'Tab', ' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(
          e.key,
        )
      )
        cancelTrip()
    }
    function tick(now: number) {
      frame = 0
      if (document.hidden) return
      const dt = last ? Math.min(90, Math.max(0, now - last)) : 16
      const { height } = layout
      if (trip) {
        const u = Math.max(0, Math.min(1, (now - trip.start) / exploreDuration))
        const top = explorePosition(trip.from, trip.to, origin + readingSpace * height, u, wide.matches)
        window.scrollTo({ top, behavior: 'instant' })
        if (u === 1) {
          trip = undefined
          workTitle.focus({ preventScroll: true })
        }
      } else if (glide) {
        // Let native jumps (focus, find, history) take over immediately.
        if (Math.abs(window.scrollY - glide.position) > 1) glide = undefined
        else {
          const remaining = (glide.target - glide.position) * Math.exp(-Math.min(dt, 48) / 85)
          const done = Math.abs(remaining) < 0.5
          glide.position = done ? glide.target : glide.target - remaining
          window.scrollTo({ top: glide.position, behavior: 'instant' })
          if (done) glide = undefined
        }
      }
      last = now
      const offset = Math.max(0, window.scrollY - origin)
      const phase = offset / height
      let busy = false
      if (scene) {
        const t = Math.min(1, Math.max(0, (phase - readingSpace) / (wide.matches ? 0.965 : 0.875)))
        const goal = 1 - (0.8 * t + 0.2 * smooth(0, 1, t))
        opening += dt / openingDuration
        if (opening >= goal) opening = 1
        // Allocate more time to pen strokes in both directions.
        const u = Math.min(opening, goal)
        const progress = u + 0.48 * u * (1 - u)
        // Clear the heading before its separator starts to appear.
        const flight = wide.matches ? smooth(1.11, 1.46, phase) : smooth(1.02, 1.49, phase)
        if (home.hasAttribute('data-docked') !== (flight === 1))
          home.toggleAttribute('data-docked', flight === 1)
        const copy = smooth(0.93, 0.997, progress)
        if (copy !== previousCopy) {
          intro.style.setProperty('--copy', String(copy))
          intro.inert = copy < 0.1
          previousCopy = copy
        }
        const edges = smooth(0.72, 1, phase)
        if (previousEdges !== edges) {
          edge.inert = edges > 0.95
          edge.style.opacity = String(1 - edges)
          previousEdges = edges
        }
        busy = scene.draw(now, dt, layout, progress, flight) || opening < 1
      }
      if (offset !== previousScroll) {
        projects(offset, phase)
        previousScroll = offset
      }
      if (busy || trip || glide) schedule()
      else last = 0
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function move(e: PointerEvent) {
      scene?.point(e)
      schedule()
    }
    function reset() {
      scene?.reset()
      schedule()
    }
    function up(e: PointerEvent) {
      if (e.pointerType !== 'mouse') reset()
    }
    if (initialTarget.current) {
      document.getElementById(initialTarget.current)?.scrollIntoView({ behavior: 'instant' })
      initialTarget.current = ''
    }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(hero)
    observer.observe(home)
    panels.forEach((panel) => observer.observe(panel))
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', measure)
    wide.addEventListener('change', measure)
    document.addEventListener('visibilitychange', schedule)
    if (motion.matches) {
      window.addEventListener('wheel', onWheel, { passive: false })
      window.addEventListener('keydown', onKey)
      window.addEventListener('popstate', cancelTrip)
      window.addEventListener('hashchange', cancelTrip)
      window.addEventListener('pointerdown', cancelTrip, { passive: true })
    }
    if (scene) {
      explore.addEventListener('click', goToWork)
      window.addEventListener('pointermove', move, { passive: true })
      window.addEventListener('pointerdown', move, { passive: true })
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', reset)
      document.addEventListener('pointerleave', reset)
      window.addEventListener('blur', reset)
    }
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
      wide.removeEventListener('change', measure)
      document.removeEventListener('visibilitychange', schedule)
      explore.removeEventListener('click', goToWork)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointerdown', cancelTrip)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('popstate', cancelTrip)
      window.removeEventListener('hashchange', cancelTrip)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', reset)
      document.removeEventListener('pointerleave', reset)
      window.removeEventListener('blur', reset)
      edge.style.removeProperty('opacity')
      home.removeAttribute('data-docked')
      edge.inert = intro.inert = false
      intro.style.removeProperty('--copy')
      setWorking(false)
    }
  }, [scene, lead])

  return (
    <div
      className={animated === null ? 'journey pending' : animated ? 'journey writing' : 'journey still'}
      ref={root}
      style={
        { '--journey-height': 'calc(' + stopAt(projects.length - 1) + ' + 116svh)' } as CSSProperties
      }
    >
      {pinned && (
        <div className="stops" aria-hidden="true">
          <div id="work" style={{ top: stopAt(0) }} />
          {projects.map((p, i) => (
            <div key={p.id} id={p.id} style={{ top: stopAt(i) }} />
          ))}
        </div>
      )}
      <canvas className="signature" aria-hidden="true" />
      <div className="stage wrap">
        <div className="hero-track">
          <div className="hero" inert={pinned && working}>
            <h1>
              {animated === false ? (
                <picture>
                  <source
                    media="(max-width: 689px) and (orientation: portrait)"
                    srcSet="./art/signature-stacked.webp"
                  />
                  <img src="./art/signature.webp" alt="Eric Luo." />
                </picture>
              ) : (
                'Eric Luo.'
              )}
            </h1>
            <div className="intro">
              <p className="role">Software developer</p>
              <p className="bio">
                I study computer science at Wilfrid Laurier University and build web apps and AI tools.
              </p>
              <div className="actions">
                <a className="pill" href="#work">
                  Explore projects <ArrowDown />
                </a>
              </div>
            </div>
            <div className="hero-edge">
              <SocialLinks />
              <span>Waterloo, Ontario</span>
            </div>
          </div>
        </div>
        <section
          className="showroom"
          id={pinned ? undefined : 'work'}
          aria-labelledby="work-title"
          inert={pinned && !working}
        >
          <div className="show-header">
            <h2 id="work-title" tabIndex={-1}>
              Selected projects
            </h2>
            <div className="stepper">
              <span className="count">
                0{current + 1} <span>/ 04</span>
              </span>
              <a
                className="round"
                href={current === 0 ? '#top' : '#' + projects[current - 1].id}
                aria-label={current === 0 ? 'Back to introduction' : 'Previous project'}
              >
                <ArrowLeft />
              </a>
              <a
                className="round"
                href={current === projects.length - 1 ? '#experience' : '#' + projects[current + 1].id}
                aria-label={current === projects.length - 1 ? 'Continue to experience' : 'Next project'}
              >
                <ArrowRight />
              </a>
            </div>
          </div>
          <div className="slides">
            {projects.map((project, i) => (
              <article
                className={'spread ' + project.id}
                id={pinned ? undefined : project.id}
                key={project.id}
                inert={pinned && i !== current}
                aria-label={project.title}
              >
                <ProjectSpread project={project} />
              </article>
            ))}
          </div>
          <nav className="index" aria-label="Choose a project">
            {projects.map((project, i) => (
              <a
                key={project.id}
                href={'#' + project.id}
                aria-current={current === i ? 'step' : undefined}
              >
                {project.title}
              </a>
            ))}
          </nav>
        </section>
      </div>
    </div>
  )
}
