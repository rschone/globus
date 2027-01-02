// How the Earth stands in a frame where the Sun does not move: pure, so that Node can test it.
import { Quaternion, Vector3 } from 'three'

const RAD = Math.PI / 180

/** The direction of the Sun in the day scene. */
export const SUNWARD = Object.freeze([1, 0, 0])

/** Turns the globe (y north) so that the point under the Sun faces `SUNWARD`, with the axis leaning by the declination. */
export function earthTurn({ lat, lon }) {
  const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -lon * RAD)
  const lean = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -lat * RAD)
  return lean.multiply(spin)
}
