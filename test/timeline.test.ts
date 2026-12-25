import { describe, expect, test } from "bun:test"
import { partsOf, timelineOf, treeDiff } from "@threadwrangler/core"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"
import { checkBlock } from "@threadwrangler/pages/write"

const fence = (body: string) => `\`\`\`timeline\n${body}\n\`\`\``
const read = (body: string) => {
  const tree = describeBlock("t", fence(body)).tree
  return tree.children?.find((n) => n.type === "timeline") ?? tree
}
const TWO = `| In time | Too late
9:38 | Opens | Opens
9:40 | *Confirms* -> Cancelled |
9:42 -- Packing starts
9:45 | | *Confirms* -> Kept`

describe("a timeline fence", () => {
  test("two columns: each line runs to its column's last event", () => {
    const { tracks, rows } = timelineOf(read(TWO))
    expect(tracks).toHaveLength(2)
    expect(rows.map((r) => r.cells.map((c) => c.live))).toEqual([
      [true, true],
      [true, true],
      [false, true],
      [false, true],
    ])
    expect(rows[1]?.cells[0]).toMatchObject({ last: true, moment: { key: true } })
    expect(rows[1]?.cells[0]?.moment?.result).toBeDefined()
    expect(rows[2]?.all).toBeDefined()
  })

  test("one column names the wait that takes most of the time, across midnight too", () => {
    const { rows } = timelineOf(read("23:50 Cold\n23:52 Sensor reports\n0:21 Alert leaves"))
    expect(rows.map((r) => r.wait)).toEqual([undefined, undefined, "29 min"])
    expect(rows[2]!.room).toBeGreaterThan(rows[1]!.room)
  })

  test("each event and how it ends take comments, named by their time", () => {
    const parts = [...partsOf(describeBlock("t", fence(TWO)).tree).values()]
    expect(parts.map((p) => p.anchor)).toContain("part:outcome:1:9:40")
    expect(parts.find((p) => p.anchor === "part:event:4:9:42")?.lead).toBe("9:42 Packing starts")
  })

  test("an event moved to the other column is marked", () => {
    const diff = treeDiff(
      read(TWO),
      read(TWO.replace("9:40 | *Confirms* -> Cancelled |", "9:40 | | *Confirms* -> Cancelled")),
    )
    const moved = timelineOf(diff?.tree as never).rows[1]
    expect(moved?.cells.map((c) => !!c.moment)).toEqual([true, true])
  })

  test("a reworded event keeps its old and new text in the one place", () => {
    const rows = (what: string, time: string) =>
      read(`9:00 Cold\n${time} ${what} -> Same end\n9:20 Later\n9:30 Warm`)
    const diff = treeDiff(rows("Old event", "9:05"), rows("New action", "9:06"))
    const row = timelineOf(diff?.tree as never).rows[1]
    for (const word of ["Old", "New"]) {
      expect(JSON.stringify(row?.cells[0]?.moment?.what)).toContain(word)
    }
    expect(JSON.stringify(row?.time)).toContain("9:06")
  })

  test("a write that does not parse is refused with the line", () => {
    const refused = (body: string) => {
      try {
        checkBlock("t", fence(body))
      } catch (error) {
        expect(error).toBeInstanceOf(BlockError)
        return (error as Error).message
      }
      return "accepted"
    }
    expect(refused("9:00 a\nlater b")).toContain(
      'line 3: timeline "later b" must start with a time',
    )
    expect(refused("9:00 a\n8:00 b")).toContain("times go forwards")
    expect(refused("25:00 a")).toContain("is not a time")
    expect(refused("9:00 -- a")).toContain("-- is for both columns")
    expect(refused("9:00 | a")).toContain("columns need a first line")
    expect(refused("| A | B | C\n9:00 | a")).toContain("name two columns")
    expect(refused("| A | B\n9:00 a")).toContain("time | first | second")
    expect(refused("| A | B\n9:00 | a | b | c")).toContain("there are two columns")
    expect(refused("9:00 a -> ")).toContain("both sides")
  })

  test("a stored fence that does not parse stays code", () => {
    expect(describeBlock("t", fence("soon")).tree.children?.[0]?.type).toBe("codeBlock")
  })
})
