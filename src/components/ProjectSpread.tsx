import useVisibleVideo from './useVisibleVideo'
import { useRef, useState } from 'react'
import { ArrowUpRight, Pause, Play, X } from 'lucide-react'
import { projects } from '../projects'
import ReadingMorphCard from './ui/ReadingMorphCard'

type Project = (typeof projects)[number]

function Preview({ covered }: { covered: boolean }) {
  const { playing, togglePlayback, videoProps } = useVisibleVideo(covered)
  return (
    <>
      <video
        className="editor"
        {...videoProps}
        aria-label="CutPilot editor playing a processed video"
        src="./videos/cutpilot-preview.mp4"
        poster="./art/cutpilot.jpg"
      />
      <button
        className="preview-toggle round"
        aria-label={playing ? 'Pause preview' : 'Play preview'}
        onClick={togglePlayback}
      >
        {playing ? <Pause /> : <Play />}
      </button>
    </>
  )
}

export function ProjectSpread({ project }: { project: Project }) {
  const { title, href, description, demo, status, scenes, tags, category } = project
  const dialog = useRef<HTMLDialogElement>(null)
  const [playingDemo, setPlayingDemo] = useState(false)
  function openProject() {
    if (demo) {
      setPlayingDemo(true)
      dialog.current?.showModal()
      dialog.current?.scrollTo(0, 0)
    } else {
      window.open(href, '_blank', 'noopener,noreferrer')
    }
  }
  const projectLinks = (
    <>
      <a className="text-link" target="_blank" rel="noreferrer" href={href}>
        {project.action || 'GitHub'} <ArrowUpRight />
      </a>
      {project.devpost && (
        <a className="text-link" target="_blank" rel="noreferrer" href={project.devpost}>
          Devpost <ArrowUpRight />
        </a>
      )}
    </>
  )
  return (
    <>
      <div className="project-text">
        <div className="project-heading">
          <h3>{title}</h3>
          {status && <span className="status">{status}</span>}
        </div>
        <p className="summary">{project.tagline}.</p>
        <p className="stack">{tags.join('  ·  ')}</p>
        {demo && <div className="actions">{projectLinks}</div>}
      </div>
      <div className="project-media">
        <ReadingMorphCard
          title={category}
          author=""
          synopsis={description}
          stats={[]}
          scenes={scenes.map(([src, alt]) => ({ src: './art/' + src, alt }))}
          height="var(--card-height)"
          width="100%"
          actionLabel={demo ? 'Play demo' : project.action || 'Source'}
          onAction={openProject}
        >
          {project.id === 'cutpilot' && <Preview covered={playingDemo} />}
        </ReadingMorphCard>
      </div>
      {demo && (
        <dialog
          ref={dialog}
          onClose={() => setPlayingDemo(false)}
          aria-label={title + ' demo'}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close()
          }}
        >
          <div className="dialog-body">
            <div className="dialog-top">
              <h3>{title}</h3>
              <button aria-label="Close" className="round" onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </div>
            {playingDemo && (
              <iframe
                src={'https://www.youtube.com/embed/' + demo + '?autoplay=1&playsinline=1'}
                title={title + ' demo'}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            )}
            <div className="actions">
              {projectLinks}
              <a
                href={'https://www.youtube.com/watch?v=' + demo}
                target="_blank"
                rel="noreferrer"
                className="text-link"
              >
                YouTube <ArrowUpRight />
              </a>
            </div>
          </div>
        </dialog>
      )}
    </>
  )
}
