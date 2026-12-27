// How the driver stands on his page. Shared by the site and by the upload page that dresses him (src/scripts/suit.ts).
type Pose = { /** Which picture of the helmet goes on it. */ head: 'left' | 'right' | 'front'; /** How far the head tilts, in degrees. */ tilt: number; /** The middle of the helmet, as shares of the picture's width and height. */ x: number; y: number };
/** New ones go at the end, since a car keeps its suit pictures in this order. */
export const POSES: Record<string, Pose> = {
  hips: { head: 'left', tilt: -3, x: 0.5, y: 0.246 },
  crossed: { head: 'front', tilt: 4, x: 0.5, y: 0.246 },
  one: { head: 'front', tilt: -7, x: 0.5, y: 0.246 },
  relaxed: { head: 'right', tilt: 2, x: 0.5, y: 0.246 },
  thumb: { head: 'left', tilt: 5, x: 0.5, y: 0.246 },
  fist: { head: 'front', tilt: 6, x: 0.5, y: 0.246 },
  gloves: { head: 'left', tilt: 4, x: 0.5, y: 0.246 },
};
/** How tall the helmet is on the picture, as a share of its height. */
export const HELMET_SIZE = 0.4259;
export const POSE_NAMES = Object.keys(POSES);
