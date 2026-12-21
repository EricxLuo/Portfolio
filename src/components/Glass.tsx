import { Fragment, useEffect } from 'react'
import { glass, maps } from '../glass-settings.mjs'

const controls = 'button:not(.rmc-dot), a.round, .pill, .contact-link, .text-link, .social a'

// Preserve each channel's refracted sample, plus the source alpha.
const channels = {
  red: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  offset: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  blue: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
}

// Approximate the spread of LiquidGlass's six blur passes in one SVG pass.
const sigma = glass.blurAmount * 2.5 * Math.sqrt(6 * 2.85)

export default function Glass() {
  useEffect(() => {
    // Measure the stationary hit area. Only the glass behind the label flexes.
    function follow(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
      const button = event.target.closest<HTMLElement>(controls)
      if (!button) return
      const box = button.getBoundingClientRect()
      if (!box.width || !box.height) return
      button.style.setProperty('--glass-x', String((2 * (event.clientX - box.left)) / box.width - 1))
      button.style.setProperty('--glass-y', String((2 * (event.clientY - box.top)) / box.height - 1))
    }
    document.addEventListener('pointermove', follow, { passive: true })
    return () => document.removeEventListener('pointermove', follow)
  }, [])

  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <filter id="gel-refraction" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency=".009 .016" numOctaves="2" seed="8" result="surface" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="surface"
            scale="19"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        {/* Normalized coordinates keep the backdrop map aligned during resize and wobble. */}
        {Object.entries(maps).map(([shape, { width, height, range }]) => (
          <filter
            key={shape}
            id={'glass-' + shape}
            x="0"
            y="0"
            width="100%"
            height="100%"
            primitiveUnits="objectBoundingBox"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation={`${sigma / width} ${sigma / height}`} result="backdrop" />
            {Object.entries(channels).map(([channel, matrix]) => (
              <Fragment key={channel}>
                <feImage
                  href={'./art/glass/' + shape + '-' + channel + '.png'}
                  width="1"
                  height="1"
                  preserveAspectRatio="none"
                  result="field"
                />
                <feDisplacementMap
                  in="backdrop"
                  in2="field"
                  scale={range / width}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
                <feColorMatrix type="matrix" values={matrix} result={channel} />
              </Fragment>
            ))}
            <feComposite in="red" in2="offset" operator="arithmetic" k2="1" k3="1" result="rg" />
            <feComposite in="rg" in2="blue" operator="arithmetic" k2="1" k3="1" />
          </filter>
        ))}
      </defs>
    </svg>
  )
}
