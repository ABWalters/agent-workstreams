// Where the hub serves an attached file's own bytes: pictures and PDFs in the reader.
export const rawUrl = (thread: string, file: string, version: number) =>
  `/api/threads/${encodeURIComponent(thread)}/files/${encodeURIComponent(file)}/raw?v=${version}`
