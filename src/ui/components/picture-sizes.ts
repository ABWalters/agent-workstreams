// The sizes the server sent with the page, for the pictures drawn under it.
import type { PictureSizes } from "@threadwrangler/contract"
import { createContext, useContext } from "solid-js"

export const PictureSizesContext = createContext<() => PictureSizes | undefined>(() => undefined)

export const usePictureSize = () => {
  const sizes = useContext(PictureSizesContext)
  return (name: string | undefined) => (name ? sizes()?.[name] : undefined)
}
