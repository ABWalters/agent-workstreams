// The intrinsic size of a stored raster picture, read from its header, as a browser draws it.
import { imageSize } from "image-size"

export function rasterSize(bytes: Uint8Array): { width: number; height: number } | null {
  try {
    const { width, height, orientation = 1 } = imageSize(bytes)
    if (!(width > 0 && height > 0)) return null
    // EXIF orientations 5 to 8 turn the picture a quarter.
    return orientation >= 5 ? { width: height, height: width } : { width, height }
  } catch {
    return null
  }
}
