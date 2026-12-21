// LiquidGlass controls. Rebuild the maps after changing the optical settings.
export const glass = {
  blurAmount: 0.03,
  refraction: 0.31,
  chromAberration: 0.085,
  edgeHighlight: 0,
  specular: 0,
  fresnel: 2,
  distortion: 0,
  cornerRadius: 61,
  zRadius: 41,
  opacity: 1,
  saturation: 0,
  brightness: 0,
  shadowOpacity: 0,
  shadowSpread: 0,
  bevelMode: 1,
}

// Map range in pixels. The shader and SVG filter use the same encoding.
export const maps = {
  round: { width: 112, height: 112, range: 16 },
  pill: { width: 300, height: 96, range: 36 },
}
