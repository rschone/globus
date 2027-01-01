/**
 * True for phones and tablets, whose canvas and tab memory is small. Decided by what the device can do:
 * an iPad may present itself as a Mac, whatever browser runs on it.
 */
export function isCompact({ coarse, maxTouchPoints = 0, userAgent = '' }) {
  return coarse || (maxTouchPoints > 1 && /Macintosh|iPad|iPhone/.test(userAgent))
}

export const compact = () => isCompact({
  coarse: matchMedia('(pointer: coarse)').matches,
  maxTouchPoints: navigator.maxTouchPoints,
  userAgent: navigator.userAgent,
})

/**
 * Width of the whole-Earth canvas. A compact one must stay under 16 777 216 px (4096 × 4096):
 * older iOS draws nothing on a larger canvas and reports no error.
 */
export const baseWidth = (maxTextureSize, small) => Math.min(small ? 4096 : 8192, maxTextureSize)
