// Trigonometry in whole degrees, scaled to an integer, for the draw language.

export function sin_degrees(degrees, scale) {
  return Math.round(scale * Math.sin((degrees * Math.PI) / 180)) + 0;
}

export function cos_degrees(degrees, scale) {
  return Math.round(scale * Math.cos((degrees * Math.PI) / 180)) + 0;
}
