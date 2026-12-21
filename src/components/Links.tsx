import { Github, Linkedin } from 'lucide-react'

export function SocialLinks() {
  return (
    <div className="social">
      <a href="https://github.com/EricxLuo" aria-label="GitHub">
        <Github />
      </a>
      <a href="https://www.linkedin.com/in/eric-luo-a56859276/" aria-label="LinkedIn">
        <Linkedin />
      </a>
    </div>
  )
}
