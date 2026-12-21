import { type PointerEvent, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, Check, Copy, Menu, X } from 'lucide-react'
import { SocialLinks } from './components/Links'
import Cinema from './components/Cinema'
import Glass from './components/Glass'
import ProjectJourney from './components/ProjectJourney'

const email = 'ericluoo12@gmail.com'
function magnet(e: PointerEvent<HTMLAnchorElement>) {
  if (e.pointerType !== 'mouse') return
  const link = e.currentTarget
  const rect = link.getBoundingClientRect()
  link.style.setProperty('--mx', ((e.clientX - rect.left) / rect.width - 0.5) * 10 + 'px')
  link.style.setProperty('--my', ((e.clientY - rect.top) / rect.height - 0.5) * 10 + 'px')
}

function Header() {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <header
      className="header"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false)
          trigger.current?.focus()
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false)
      }}
    >
      <div
        className="wrap header-inner"
        onClick={(e) => {
          if ((e.target as Element).closest('a')) setOpen(false)
        }}
      >
        <a className="monogram" href="#top" aria-label="Eric Luo, back to top">
          <img src="./art/knot.webp" width="42" height="42" alt="" />
        </a>
        <button
          ref={trigger}
          className="menu-trigger round"
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav aria-label="Main" id="menu" className={open ? 'menu shown' : 'menu'}>
          <a href="#work">Projects</a>
          <a href="#experience">Experience</a>
          <a href="#hobbies">Interests</a>
        </nav>
        <a href="#connect" className="contact-link" onPointerMove={magnet}>
          Get in touch <ArrowUpRight />
        </a>
      </div>
    </header>
  )
}

function Experience() {
  return (
    <section id="experience" className="wrap experience">
      <div className="section-head">
        <h2>Experience &amp; education</h2>
      </div>
      <div className="entry">
        <p>Jan 2026 – Present</p>
        <div>
          <h3>Verdanza Tech</h3>
          <p>Web Developer · Enactus Laurier</p>
        </div>
        <p>
          I built the website for a team working to reduce food waste and planned how to host it on
          AWS using S3 and CloudFront.
        </p>
      </div>
      <div className="entry">
        <p>Class of 2027</p>
        <div>
          <h3>Wilfrid Laurier University</h3>
          <p>Waterloo, Ontario</p>
        </div>
        <p>I’m studying computer science with a minor in financial mathematics.</p>
      </div>
    </section>
  )
}

function Contact() {
  const [copied, setCopied] = useState(false)
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
    } catch {
      const range = document.createRange()
      range.selectNodeContents(document.getElementById('address')!)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
    }
  }
  return (
    <footer id="connect">
      <div className="wrap">
        <a href={'mailto:' + email} className="farewell" onPointerMove={magnet}>
          <h2>Get in touch</h2>
          <ArrowUpRight />
        </a>
        <div className="email-row">
          <a href={'mailto:' + email} id="address">
            {email}
          </a>
          <button
            className="round copy"
            onClick={copyEmail}
            onBlur={() => setCopied(false)}
            aria-label="Copy email address"
          >
            {copied ? <Check /> : <Copy />}
          </button>
          <span role="status">{copied && 'Copied'}</span>
        </div>
        <div className="base">
          <span>© {new Date().getFullYear()} Eric Luo</span>
          <SocialLinks />
          <a className="text-link" href="#top">
            Back to top <ArrowUp />
          </a>
        </div>
      </div>
    </footer>
  )
}

export default function App() {
  return (
    <>
      <Glass />
      <a className="skip" href="#work">
        Skip to projects
      </a>
      <Header />
      <main id="top">
        <ProjectJourney />
        <Experience />
        <Cinema />
      </main>
      <Contact />
    </>
  )
}
