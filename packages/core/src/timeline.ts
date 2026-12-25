// What a client needs to draw a "timeline" node: its columns and rows, where each line runs, and
// how much room each wait gets.
import type { TreeNode } from "@threadwrangler/contract"
import { duration } from "./finished.ts"

export type Moment = {
  node: TreeNode
  what: TreeNode
  result?: TreeNode
  // The event that matters: its first words are bold.
  key: boolean
}

export type TimelineCell = {
  moment?: Moment
  // This column's line still runs here.
  live: boolean
  first: boolean
  last: boolean
}

export type TimelineRow = {
  node: TreeNode
  time: TreeNode
  // The room above the row: a longer wait gets more.
  room: number
  // One column, and this wait takes most of the time: said in words.
  wait?: string
  // An event both columns share.
  all?: TreeNode
  cells: TimelineCell[]
}

const textOf = (node: TreeNode): string => {
  if (node.type === "del") return ""
  return typeof node.value === "string" ? node.value : (node.children ?? []).map(textOf).join("")
}
const ofType = (node: TreeNode, type: string) =>
  (node.children ?? []).filter((c) => c.type === type)

const minutesOf = (text: string) => {
  const match = /(\d{1,2}):(\d\d)/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined
}

export function timelineOf(tree: TreeNode) {
  const tracks = ofType(tree, "tlTrack")
  const columns = tracks.length || 1
  const rows = ofType(tree, "tlRow")
  let last: number | undefined
  const gaps = rows.map((row) => {
    let at = minutesOf(textOf(ofType(row, "tlTime")[0] ?? row))
    if (at === undefined) return 0
    while (last !== undefined && last - at > 720) at += 1440
    const gap = last === undefined ? 0 : Math.max(0, at - last)
    last = at
    return gap
  })
  const total = gaps.reduce((a, b) => a + b, 0)
  const cellsOf = (row: TreeNode) => ofType(row, "tlCell")
  const ends = Array.from({ length: columns }, (_, k) =>
    rows.reduce((found, row, i) => (cellsOf(row).some((c) => c.track === k) ? i : found), -1),
  )
  const out = rows.map((row, i): TimelineRow => {
    const gap = gaps[i] ?? 0
    const share = total ? gap / total : 0
    const all = ofType(row, "tlAll")[0]
    const cells = ends.map((end, k): TimelineCell => {
      const node = cellsOf(row).find((c) => c.track === k)
      const what = node && ofType(node, "tlWhat")[0]
      const result = node && ofType(node, "tlResult")[0]
      return {
        ...(node && what
          ? {
              moment: {
                node,
                what,
                ...(result ? { result } : {}),
                key: what.children?.[0]?.type === "strong",
              },
            }
          : {}),
        live: all ? i < end : i <= end,
        first: i === 0,
        last: i === end,
      }
    })
    const long = columns === 1 && rows.length > 2 && share > 0.5
    return {
      node: row,
      time: ofType(row, "tlTime")[0] ?? row,
      room: i ? Math.round(Math.min(92, 14 + share * (tracks.length ? 60 : 110))) : 0,
      ...(long ? { wait: duration(gap * 60_000) } : {}),
      ...(all ? { all } : {}),
      cells,
    }
  })
  return { tracks, rows: out }
}
