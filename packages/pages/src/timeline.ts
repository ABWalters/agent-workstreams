// A timeline: a ```timeline fence of timed events, one run or two side by side, stored as tree
// nodes the viewers draw.
import type { TreeNode } from "@threadwrangler/contract"
import { FenceError, inline } from "./marks.ts"

const ROW = /^(\d{1,2}):(\d\d)(?:\s+|$)(.*)$/
const HALF_DAY = 12 * 60
const node = (type: string, text: string): TreeNode => ({ type, children: inline(text) })

// The cells of a row: "what happens -> how it ends".
function cell(text: string, track: number, line: number): TreeNode {
  const [what = "", result, ...more] = text.split("->").map((s) => s.trim())
  if (more.length) throw new FenceError(line, "one -> per event: what happens -> how it ends")
  if (!what || result === "") throw new FenceError(line, "write text on both sides of ->")
  const children = [node("tlWhat", what), ...(result ? [node("tlResult", result)] : [])]
  return { type: "tlCell", track, children }
}

export function parseTimeline(source: string): TreeNode {
  const tracks: TreeNode[] = []
  const rows: TreeNode[] = []
  let last: number | undefined
  for (const [i, raw] of source.split("\n").entries()) {
    const line = raw.trim()
    const no = i + 1
    const fail: (message: string) => never = (message) => {
      throw new FenceError(no, message)
    }
    if (!line) continue
    if (line.startsWith("|")) {
      if (rows.length || tracks.length) fail("the column names go once, on the first line")
      const names = line.replace(/^\||\|$/g, "").split("|")
      if (names.length !== 2 || names.some((n) => !n.trim())) {
        fail("name two columns, as | First | Second, or leave that line out")
      }
      tracks.push(...names.map((n) => node("tlTrack", n.trim())))
      continue
    }
    const match = ROW.exec(line)
    if (!match) fail(`"${line.slice(0, 60)}" must start with a time such as 9:40`)
    const [, hour, minute, rest = ""] = match
    if (Number(hour) > 23 || Number(minute) > 59) fail(`${hour}:${minute} is not a time`)
    let at = Number(hour) * 60 + Number(minute)
    if (last !== undefined) {
      // A much earlier time is after midnight.
      while (last - at > HALF_DAY) at += 2 * HALF_DAY
      if (at < last) fail("times go forwards: put the earlier event first")
    }
    last = at
    const row: TreeNode = { type: "tlRow", children: [node("tlTime", `${hour}:${minute}`)] }
    const text = rest.trim()
    if (text.startsWith("--")) {
      if (!tracks.length) fail("-- is for both columns; without columns write the event alone")
      const both = text.slice(2).trim()
      if (!both) fail("write what happened after --")
      row.children?.push(node("tlAll", both))
    } else if (tracks.length) {
      if (!text.startsWith("|")) fail("with columns, write time | first | second, or time -- both")
      const cells = text.slice(1).replace(/\|$/, "").split("|")
      // "| a |" ends with the second column empty.
      if (cells.length > 2) fail("there are two columns: time | first | second")
      const filled = cells.flatMap((c, k) => (c.trim() ? [cell(c.trim(), k, no)] : []))
      if (!filled.length) fail("write an event in at least one column")
      row.children?.push(...filled)
    } else {
      if (text.startsWith("|")) fail("columns need a first line naming them, as | First | Second")
      if (!text) fail("write what happened after the time")
      row.children?.push(cell(text, 0, no))
    }
    rows.push(row)
  }
  if (!rows.length) throw new FenceError(1, "a timeline needs at least one timed line")
  return { type: "timeline", children: [...tracks, ...rows] }
}
