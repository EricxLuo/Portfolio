import useVisibleVideo from './useVisibleVideo'
import { Pause, Play } from 'lucide-react'
import '../cinema.css'

export default function Cinema() {
  const { playing, togglePlayback, videoProps } = useVisibleVideo()

  return (
    <section id="hobbies" aria-labelledby="interests-title">
      <div className="film-track">
        <div className="film-stage">
          <div className="film-window">
            <video
              {...videoProps}
              src="./videos/editing-collage.mp4"
              poster="./art/reel.webp"
              aria-label="Eric Luo’s editing reel"
            />
          </div>
          <div className="film-caption wrap">
            <div>
              <h2 id="interests-title">Outside of code</h2>
              <p>Video editing</p>
            </div>
            <button
              className="film-button"
              type="button"
              aria-label={playing ? 'Pause editing reel' : 'Play editing reel'}
              onClick={togglePlayback}
            >
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
      <div id="gym" className="film-training wrap">
        <h3>In the gym</h3>
        <p>
          Training is where I reset. I like showing up, tracking my progress, and getting a little
          stronger each session.
        </p>
      </div>
    </section>
  )
}
