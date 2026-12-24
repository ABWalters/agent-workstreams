// The address of an open file.
import { isFileId } from "@threadwrangler/contract"

export const fileHash = (id: string) => `#${id.replace(":", "-")}`
export const fileOfHash = (hash: string) => {
  const id = hash.replace(/^#file-/, "file:")
  return isFileId(id) ? id : null
}
