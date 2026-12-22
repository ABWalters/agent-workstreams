import { expect, test } from "bun:test"
import { shelfChoices } from "@status-hub/core"

test("a workstream's menu offers what the web's does, in each state", () => {
  expect(shelfChoices({})).toMatchObject({ snooze: "Snooze…", archive: true, end: false })
  expect(shelfChoices({ snoozed: {} })).toMatchObject({ end: true, archive: true, restore: false })
  expect(shelfChoices({ archived: {} })).toMatchObject({ restore: true, archive: false })
})
