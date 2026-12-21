import './reading-morph.css'

import * as React from 'react'

/** Project artwork and metadata share a spring between two measured layouts. */

export interface ReadingStat {
  value: string
  label: string
  /** Shown only on the dark face (the light face keeps three stats beside the button). */
  restOnly?: boolean
}

export interface ReadingScene {
  src: string
  alt: string
}

export interface ReadingMorphCardProps {
  title: string
  author: string
  synopsis: string
  stats: ReadingStat[]
  /** The first scene is the cover painting; the rest join it in the carousel. */
  scenes: ReadingScene[]
  actionLabel?: string
  onAction?: () => void
  /** Force a face: true = light, false = dark. Leave undefined for hover/focus/tap. */
  open?: boolean
  /** Card width; it never grows past its container. */
  width?: string
  /** Card height. Must be a definite length. */
  height?: string
  /** Google Fonts stylesheet, or null to bring your own. */
  fontHref?: string | null
  children?: React.ReactNode
  className?: string
}

// #region motion
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Progress of x through [a, b], eased in and out. */
export function seg(x: number, a: number, b: number) {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** One exact step of a critically damped spring: no overshoot, reversible mid-flight. */
export function springStep(x: number, v: number, target: number, omega: number, dt: number) {
  const d = x - target
  const c = v + omega * d
  const e = Math.exp(-omega * dt)
  return [target + (d + c * dt) * e, (c - omega * (d + c * dt)) * e]
}
/** Offset, in slide widths, of slide j from the carousel position s on a ring of n slides. */
export function ringOffset(j: number, s: number, n: number) {
  const k = j + n * Math.round((s - j) / n)
  return k - s
}
/** Leading curve: reaches its end before p does (power 2 or 3). */
export const lead = (p: number, k: number) => 1 - Math.pow(1 - clamp01(p), k)
/** Clip insets for a box (top y, height h) split at the frame edge fb: [light ink bottom inset, dark ink top inset]. */
export function inkCut(y: number, h: number, fb: number) {
  const cut = Math.min(Math.max(fb - y, 0), h)
  return [h - cut, cut]
}
// #endregion motion

type Box = { x: number; y: number; w: number; h: number }
type Geo = {
  frame: [Box, Box]
  title: [Box, Box]
  author: [Box, Box]
  btn: [Box, Box]
  stats: [Box, Box][]
  dividers: Box[]
  synopsis: Box
}

const R_OUT = 22
const INSET = 7
const R_IN = R_OUT - INSET

const OMEGA = 11

type Live = {
  frame: HTMLDivElement | null
  scrim: HTMLDivElement | null
  ctl: HTMLDivElement | null
  title: HTMLDivElement | null
  author: HTMLDivElement | null
  btn: HTMLButtonElement | null
  syn: HTMLParagraphElement | null
  slides: (HTMLImageElement | null)[]
  stats: (HTMLDivElement | null)[]
  dividers: (HTMLDivElement | null)[]
}

export default function ReadingMorphCard({
  title,
  author,
  synopsis,
  stats,
  scenes,
  actionLabel = 'Visit project',
  onAction,
  open,
  width = '460px',
  height = '544px',
  fontHref = null,
  children,
  className,
}: ReadingMorphCardProps) {
  const cardRef = React.useRef<HTMLDivElement>(null)
  const ghostA = React.useRef<HTMLDivElement>(null)
  const ghostB = React.useRef<HTMLDivElement>(null)
  const live = React.useRef<Live>({
    frame: null,
    scrim: null,
    ctl: null,
    title: null,
    author: null,
    btn: null,
    syn: null,
    slides: [],
    stats: [],
    dividers: [],
  })
  const geo = React.useRef<Geo | null>(null)
  const anim = React.useRef({ m: 0, mv: 0, s: 0, sv: 0, raf: 0, last: 0, reduced: false })
  const target = React.useRef({ m: 0, s: 0 })

  const [hovered, setHovered] = React.useState(false)
  const [focusOpen, setFocusOpen] = React.useState(false)
  const [tapped, setTapped] = React.useState(false)
  const [index, setIndex] = React.useState(0)
  const isOpen = open ?? (hovered || focusOpen || tapped)
  const n = Math.max(scenes.length, 1)
  const shownStats = stats.filter((s) => !s.restOnly)

  // ---- draw one frame from the current spring values ----------------------
  const draw = React.useCallback(() => {
    const g = geo.current
    const L = live.current
    const card = cardRef.current
    if (!g || !card) return
    const { s } = anim.current
    // The spring is shaped through a smoothstep, so both ends land without a long tail.
    // The frame leads a little, text more and the button most, so everything is
    // clear of the frame's edge before the synopsis and controls arrive.
    const m = seg(anim.current.m, 0, 1)
    const mf = lead(m, 1.5)
    const mt = lead(m, 2.4)
    const mb = lead(m, 3)
    const at = (p: [Box, Box], k: number) => ({
      x: lerp(p[0].x, p[1].x, k),
      y: lerp(p[0].y, p[1].y, k),
      w: lerp(p[0].w, p[1].w, k),
      h: lerp(p[0].h, p[1].h, k),
    })
    const place = (el: HTMLElement, b: Box) => {
      el.style.transform = 'translate3d(' + b.x + 'px,' + b.y + 'px,0)'
    }
    const ink = (el: HTMLElement, b: Box, fb: number) => {
      const c = inkCut(b.y, b.h, fb)
      const l = el.children[0] as HTMLElement
      const d = el.children[1] as HTMLElement
      if (l) l.style.clipPath = 'inset(0 -40px ' + c[0] + 'px -40px)'
      if (d) d.style.clipPath = 'inset(' + c[1] + 'px -40px 0 -40px)'
    }

    const f = at(g.frame, mf)
    const fb = f.y + f.h
    if (L.frame) {
      place(L.frame, f)
      L.frame.style.width = f.w + 'px'
      L.frame.style.height = f.h + 'px'
      L.frame.style.borderRadius = lerp(R_OUT + 1, R_IN, mf) + 'px'
    }
    if (L.scrim) L.scrim.style.opacity = String(1 - seg(m, 0, 0.5))
    const ctl = seg(m, 0.9, 1)
    if (L.ctl) {
      L.ctl.style.opacity = String(ctl)
      L.ctl.style.pointerEvents = ctl > 0.6 ? 'auto' : 'none'
    }
    L.slides.forEach((img, j) => {
      if (!img) return
      const o = ringOffset(j, s, n)
      const near = Math.abs(o) < 0.999
      img.style.transform = 'translate3d(' + (near ? o * f.w : 2 * f.w) + 'px,0,0)'
      img.style.visibility = near ? 'visible' : 'hidden'
    })

    const t = at(g.title, mt)
    if (L.title) {
      place(L.title, t)
      L.title.style.width = t.w + 1 + 'px'
      L.title.style.fontSize = lerp(25, 29, mt) + 'px'
      ink(L.title, t, fb)
    }
    const a = at(g.author, mt)
    if (L.author) {
      place(L.author, a)
      L.author.style.width = a.w + 1 + 'px'
      ink(L.author, a, fb)
    }
    const b = at(g.btn, mb)
    if (L.btn) {
      place(L.btn, b)
      L.btn.style.width = b.w + 'px'
      L.btn.style.height = b.h + 'px'
    }
    g.stats.forEach((p, i) => {
      const el = L.stats[i]
      if (!el) return
      const r = at(p, m)
      place(el, r)
      el.style.opacity = String(stats[i] && stats[i].restOnly ? 1 - seg(m, 0, 0.25) : 1)
      ink(el, r, fb)
    })
    g.dividers.forEach((d, i) => {
      const el = L.dividers[i]
      if (!el) return
      place(el, d)
      el.style.height = d.h + 'px'
      el.style.opacity = String(1 - seg(m, 0, 0.2))
    })
    const syn = seg(m, 0.84, 1)
    if (L.syn) {
      L.syn.style.transform =
        'translate3d(' + g.synopsis.x + 'px,' + (g.synopsis.y + (1 - syn) * 8) + 'px,0)'
      L.syn.style.width = g.synopsis.w + 'px'
      L.syn.style.opacity = String(syn)
    }
  }, [n, stats])

  // ---- measure both ghost faces ---------------------------------------------
  const measure = React.useCallback(() => {
    const card = cardRef.current
    const A = ghostA.current
    const B = ghostB.current
    if (!card || !A || !B) return
    const cr = card.getBoundingClientRect()
    const r = (el: Element | null): Box => {
      if (!el) return { x: 0, y: 0, w: 0, h: 0 }
      const q = el.getBoundingClientRect()
      return { x: q.left - cr.left, y: q.top - cr.top, w: q.width, h: q.height }
    }
    const q = (root: HTMLElement, sel: string) => root.querySelector(sel)
    const qa = (root: HTMLElement, sel: string) =>
      Array.prototype.slice.call(root.querySelectorAll(sel)) as Element[]
    const statsA = qa(A, '.rmc-gs').map(r)
    const statsBEls = qa(B, '.rmc-gs').map(r)
    let bi = 0
    const pairs: [Box, Box][] = statsA.map((sa, i) => {
      if (stats[i] && stats[i].restOnly) {
        const prev = statsBEls[Math.max(bi - 1, 0)] || sa
        const prevA = statsA[Math.max(i - 1, 0)]
        return [sa, { x: prev.x + (sa.x - prevA.x), y: prev.y, w: sa.w, h: sa.h }]
      }
      const sb = statsBEls[bi++] || sa
      return [sa, sb]
    })
    const dividers = qa(A, '.rmc-gdiv').map(r)
    geo.current = {
      // At rest the frame overhangs the card by 1px, so no card colour shows at its rounded edge.
      frame: [{ x: -1, y: -1, w: cr.width + 2, h: cr.height + 2 }, r(q(B, '.rmc-gframe'))],
      title: [r(q(A, '.rmc-t')), r(q(B, '.rmc-t'))],
      author: [r(q(A, '.rmc-a')), r(q(B, '.rmc-a'))],
      btn: [r(q(A, '.rmc-gbtn')), r(q(B, '.rmc-gbtn'))],
      stats: pairs,
      dividers,
      synopsis: r(q(B, '.rmc-syn')),
    }
    draw()
  }, [draw, stats])

  // ---- spring loop ------------------------------------------------------------
  const kick = React.useCallback(() => {
    const st = anim.current
    if (st.raf) return
    st.last = 0
    const step = (now: number) => {
      const dt = st.last ? Math.min((now - st.last) / 1000, 1 / 30) : 1 / 60
      st.last = now
      const tg = target.current
      if (st.reduced) {
        st.m = tg.m
        st.mv = 0
        st.s = tg.s
        st.sv = 0
      } else {
        const mm = springStep(st.m, st.mv, tg.m, OMEGA, dt)
        st.m = mm[0]
        st.mv = mm[1]
        const ss = springStep(st.s, st.sv, tg.s, 7.5, dt)
        st.s = ss[0]
        st.sv = ss[1]
      }
      const settled =
        Math.abs(st.m - tg.m) < 5e-4 &&
        Math.abs(st.mv) < 5e-3 &&
        Math.abs(st.s - tg.s) < 5e-4 &&
        Math.abs(st.sv) < 5e-3
      if (settled) {
        st.m = tg.m
        st.mv = 0
        st.s = tg.s
        st.sv = 0
      }
      draw()
      st.raf = settled ? 0 : requestAnimationFrame(step)
    }
    st.raf = requestAnimationFrame(step)
  }, [draw])

  React.useEffect(() => {
    target.current.m = isOpen ? 1 : 0
    kick()
  }, [isOpen, kick])

  React.useEffect(() => {
    target.current.s = index
    kick()
  }, [index, kick])

  React.useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMq = () => {
      anim.current.reduced = mq.matches
    }
    onMq()
    mq.addEventListener('change', onMq)
    // An initial face that is already open starts there, without a morph.
    if (open) {
      anim.current.m = 1
      target.current.m = 1
    }
    measure()
    // Re-measure whenever the card or any ghost box changes size: a resize, or the webfont arriving.
    const ro = new ResizeObserver(() => measure())
    if (cardRef.current) ro.observe(cardRef.current)
    for (const gh of [ghostA.current, ghostB.current]) {
      if (gh)
        gh.querySelectorAll('.rmc-t,.rmc-a,.rmc-gbtn,.rmc-gs,.rmc-syn,.rmc-gframe').forEach((el) =>
          ro.observe(el),
        )
    }
    let alive = true
    const onFonts = () => {
      if (alive) measure()
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(onFonts)
    if (document.fonts) document.fonts.addEventListener('loadingdone', onFonts)
    const st = anim.current
    return () => {
      alive = false
      ro.disconnect()
      if (document.fonts) document.fonts.removeEventListener('loadingdone', onFonts)
      mq.removeEventListener('change', onMq)
      if (st.raf) cancelAnimationFrame(st.raf)
      st.raf = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure])

  // A tap outside closes a tapped-open card.
  React.useEffect(() => {
    if (!tapped) return
    const onDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) setTapped(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [tapped])

  const go = (d: number) => setIndex((i) => i + d)
  const goTo = (j: number) =>
    setIndex((i) => {
      const cur = ((i % n) + n) % n
      let d = j - cur
      if (d > n / 2) d -= n
      if (d < -n / 2) d += n
      return i + d
    })
  const current = ((index % n) + n) % n

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  const L = live.current
  const statBlock = (s: ReadingStat) => (
    <>
      <span className="rmc-sv">{s.value}</span>
      <span className="rmc-sl">{s.label}</span>
    </>
  )

  return (
    <div
      ref={cardRef}
      className={'rmc-card' + (className ? ' ' + className : '')}
      style={{ width, height }}
      tabIndex={0}
      role="group"
      aria-roledescription="project card"
      aria-label={author ? title + ', ' + author : title}
      data-open={isOpen ? 'true' : 'false'}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && !cardRef.current?.closest('[inert]')) setHovered(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHovered(false)
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || anim.current.reduced) return
        const card = e.currentTarget
        const rect = card.getBoundingClientRect()
        card.style.setProperty('--lens-x', ((e.clientX - rect.left) / rect.width) * 100 + '%')
        card.style.setProperty('--lens-y', ((e.clientY - rect.top) / rect.height) * 100 + '%')
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'mouse') return
        if ((e.target as Element).closest('button')) return
        setTapped((v) => !v)
      }}
      onFocus={(e) => {
        let visible = false
        try {
          visible = (e.target as Element).matches(':focus-visible')
        } catch {
          visible = true
        }
        if (visible) setFocusOpen(true)
      }}
      onBlur={(e) => {
        if (!cardRef.current || !cardRef.current.contains(e.relatedTarget as Node)) setFocusOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          cardRef.current?.focus({ preventScroll: true })
          setFocusOpen(false)
          setTapped(false)
          setHovered(false)
          return
        }
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          setFocusOpen(!isOpen)
          setTapped(false)
          setHovered(false)
          return
        }
        if (!isOpen || n < 2) return
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          go(1)
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          go(-1)
        }
      }}
    >
      {fontHref ? <link rel="stylesheet" href={fontHref} /> : null}

      {/* Ghost faces: laid out for real, never shown, measured for the morph. */}
      <div ref={ghostA} className="rmc-ghost rmc-ghost-a" aria-hidden="true">
        <div className="rmc-head">
          <div className="rmc-headtxt">
            <span className="rmc-t" style={{ fontSize: 25 }}>
              {title}
            </span>
            <span className="rmc-a">{author}</span>
          </div>
          <span className="rmc-gbtn">{actionLabel}</span>
        </div>
        <div className="rmc-gstats">
          {stats.map((s, i) => (
            <div key={i} style={{ position: 'relative' }}>
              {i > 0 ? (
                <span
                  className="rmc-gdiv"
                  style={{ position: 'absolute', left: 0, top: 2, bottom: 2, width: 1 }}
                />
              ) : null}
              <div className="rmc-gstat">
                <span className="rmc-gs">{statBlock(s)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div ref={ghostB} className="rmc-ghost rmc-ghost-b" aria-hidden="true">
        <div className="rmc-gframe" />
        <div className="rmc-body">
          <span className="rmc-t" style={{ fontSize: 29 }}>
            {title}
          </span>
          <span className="rmc-a">{author}</span>
          <p className="rmc-syn">{synopsis}</p>
          <div className="rmc-foot">
            <div className="rmc-gstats">
              {shownStats.map((s, i) => (
                <div key={i} className="rmc-gstat">
                  <span className="rmc-gs">{statBlock(s)}</span>
                </div>
              ))}
            </div>
            <span className="rmc-gbtn">{actionLabel}</span>
          </div>
        </div>
      </div>

      {/* Live layers. */}
      <div
        className="gel-ground"
        aria-hidden="true"
        style={{ backgroundImage: 'url(' + scenes[current].src + ')' }}
      />
      <div
        className="gel-lens"
        aria-hidden="true"
        style={{ backgroundImage: 'url(' + scenes[current].src + ')' }}
      />
      <div className="gel-shade" aria-hidden="true" />
      <div
        className="rmc-frame"
        ref={(el) => {
          L.frame = el
        }}
      >
        {scenes.map((sc, j) => (
          <img
            key={sc.src + j}
            ref={(el) => {
              L.slides[j] = el
            }}
            className="rmc-slide"
            src={sc.src}
            alt={j === current ? sc.alt : ''}
            aria-hidden={j === current ? undefined : true}
            width={1536}
            height={1024}
            loading="lazy"
            decoding="async"
            draggable={false}
            style={{ maxWidth: 'none', width: '100%', height: '100%' }}
          />
        ))}
        {children}
        <div
          className="rmc-scrim"
          ref={(el) => {
            L.scrim = el
          }}
        />
        <div
          className="rmc-ctl"
          ref={(el) => {
            L.ctl = el
          }}
          style={{ opacity: 0 }}
          hidden={n < 2}
          inert={!isOpen}
        >
          <button
            type="button"
            className="rmc-arrow"
            style={{ left: 10 }}
            aria-label="Previous scene"
            onClick={() => go(-1)}
            onPointerUp={stop}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 3.5 5.5 8l4.5 4.5" />
            </svg>
          </button>
          <button
            type="button"
            className="rmc-arrow"
            style={{ right: 10 }}
            aria-label="Next scene"
            onClick={() => go(1)}
            onPointerUp={stop}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 3.5 10.5 8 6 12.5" />
            </svg>
          </button>
          <div className="rmc-dots">
            {scenes.map((_, j) => (
              <button
                key={j}
                type="button"
                className="rmc-dot"
                aria-label={'Show scene ' + (j + 1) + ' of ' + n}
                aria-current={j === current ? 'true' : 'false'}
                onClick={() => goTo(j)}
                onPointerUp={stop}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        className="rmc-live rmc-ink"
        ref={(el) => {
          L.title = el
        }}
        style={{ zIndex: 2 }}
      >
        <span className="rmc-inkl">
          <span className="rmc-t" style={{ fontSize: 'inherit' }}>
            {title}
          </span>
        </span>
        <span className="rmc-inkd" aria-hidden="true">
          <span className="rmc-t" style={{ fontSize: 'inherit' }}>
            {title}
          </span>
        </span>
      </div>
      <div
        className="rmc-live rmc-ink"
        ref={(el) => {
          L.author = el
        }}
        style={{ zIndex: 2 }}
      >
        <span className="rmc-inkl">
          <span className="rmc-a" style={{ marginTop: 0 }}>
            {author}
          </span>
        </span>
        <span className="rmc-inkd" aria-hidden="true">
          <span className="rmc-a" style={{ marginTop: 0 }}>
            {author}
          </span>
        </span>
      </div>
      <p
        className="rmc-live rmc-syn"
        ref={(el) => {
          L.syn = el
        }}
        style={{ margin: 0, opacity: 0, zIndex: 1 }}
      >
        {synopsis}
      </p>
      {stats.map((s, i) => (
        <div
          key={i}
          className="rmc-live rmc-ink"
          ref={(el) => {
            L.stats[i] = el
          }}
          style={{ zIndex: 2 }}
        >
          <span className="rmc-inkl">{statBlock(s)}</span>
          <span className="rmc-inkd" aria-hidden="true">
            {statBlock(s)}
          </span>
        </div>
      ))}
      {stats.slice(1).map((_, i) => (
        <div
          key={i}
          className="rmc-live rmc-div"
          ref={(el) => {
            L.dividers[i] = el
          }}
          style={{ width: 1, zIndex: 2 }}
          aria-hidden="true"
        />
      ))}
      <button
        type="button"
        className="rmc-btn"
        ref={(el) => {
          L.btn = el
        }}
        onClick={() => {
          if (onAction) onAction()
        }}
        onPointerUp={stop}
      >
        {actionLabel}
      </button>
    </div>
  )
}
