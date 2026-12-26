// Recordings outlive the views that made them, and a spoken comment waits for its words.
import { expect, test } from "bun:test"
import type { PageCommand } from "@threadwrangler/contract"
import { createReply, createVoice, voiceKeys } from "@threadwrangler/core"

const tick = () => new Promise((done) => setTimeout(done, 0))

function phone() {
  const jobs: { done: (text: string) => void; fail: (error: Error) => void }[] = []
  let again: () => void = () => {}
  const voice = createVoice<string>({
    mic: async () => ({
      level: () => 0,
      stop: async () => ({ audio: "a", mime: "audio/m4a" }),
      discard: () => {},
    }),
    words: { unsupported: "", blocked: "", missing: "" },
    transcribe: () => new Promise((done, fail) => void jobs.push({ done, fail })),
    now: () => 0,
    repeat: (fn) => {
      again = fn
      return () => {}
    },
    online: () => true,
  })
  return { voice, jobs, later: () => again() }
}

// A reply whose app draws the page itself: the box it hears of is in its own drafts.
function app() {
  const { voice, jobs, later } = phone()
  const kept = new Map<string, string>()
  const posted: unknown[] = []
  const reply = createReply({
    thread: "w",
    storage: {
      get: (key) => kept.get(key) ?? null,
      set: (key, value) => void kept.set(key, value),
    },
    transport: {
      postBatch: async (_: string, batch: unknown) => void posted.push(batch),
      undoBatch: async () => {},
      retryBatch: async () => {},
      uploadAsset: async () => ({ name: "p.jpg" }),
    } as never,
    voice,
  })
  reply.attachPage(
    (command: PageCommand) => {
      if (command.type === "take") {
        const { comments } = reply.drafts.getSnapshot()
        reply.receive({
          v: 1,
          id: "p",
          type: "page.result",
          payload: { seq: command.seq, drafts: { comments } },
        })
      } else if ("seq" in command) {
        reply.receive({ v: 1, id: "p", type: "page.result", payload: { seq: command.seq } })
      } else if (command.type === "comment.close") reply.drafts.cancelCompose()
    },
    () => {},
  )
  const openBox = (block: string) => {
    reply.drafts.startCompose(block)
    const key = `${block}|||||`.slice(0, block.length + 4)
    const box = { key, placeholder: "", action: "Add comment", text: "", images: [], arrow: 0.5 }
    reply.card.open(box)
    return reply.card.getSnapshot().box?.key ?? ""
  }
  const speak = async (key: string) => {
    voice.at(key).start()
    await tick()
  }
  return { reply, voice, jobs, later, posted, openBox, speak }
}

test("Add while speaking closes the box, and the words become a pending comment", async () => {
  const { reply, jobs, openBox, speak } = app()
  await speak(voiceKeys.comment("w", openBox("b")))
  expect(reply.addSpoken()).toBe(true)
  await tick()
  expect(reply.card.getSnapshot().box).toBeNull()
  expect(reply.notes.getSnapshot()).toMatchObject({ writing: 1 })

  jobs[0]?.done("Say how long the detour is.")
  await tick()
  expect(reply.notes.getSnapshot().notes).toEqual([])
  expect(reply.drafts.getSnapshot().comments).toMatchObject([
    { block: "b", text: "Say how long the detour is." },
  ])
})

test("a box closed on a recording keeps it as a spoken comment", async () => {
  const { reply, openBox, speak } = app()
  await speak(voiceKeys.comment("w", openBox("b")))
  openBox("other")
  await tick()
  expect(reply.notes.getSnapshot().notes.map((n) => n.place.block)).toEqual(["b"])
})

test("recordings are turned into text one at a time", async () => {
  const { reply, jobs, openBox, speak } = app()
  for (const block of ["a", "b"]) {
    await speak(voiceKeys.comment("w", openBox(block)))
    reply.addSpoken()
    await tick()
  }
  expect(jobs).toHaveLength(1)
  jobs[0]?.done("one")
  await tick()
  expect(jobs).toHaveLength(2)
})

test("Send waits for a comment being written, then takes it", async () => {
  const { reply, jobs, posted, openBox, speak } = app()
  await speak(voiceKeys.comment("w", openBox("b")))
  reply.addSpoken()
  await tick()
  const sent = reply.send()
  await tick()
  expect(reply.getSnapshot().waiting).toBe(true)
  expect(posted).toEqual([])

  jobs[0]?.done("words")
  await sent
  expect(JSON.stringify(posted)).toContain("words")
})

test("nothing is sent when a comment waited for cannot be written, and it is kept", async () => {
  const { reply, jobs, posted, openBox, speak } = app()
  await speak(voiceKeys.comment("w", openBox("b")))
  reply.addSpoken()
  await tick()
  const sent = reply.send()
  jobs[0]?.fail(new Error("no"))
  await sent
  expect(posted).toEqual([])
  const [note] = reply.notes.getSnapshot().notes
  expect(note?.recording.hasClip()).toBe(true)
})

test("a kept recording is not recorded over, and is tried again once back online", async () => {
  const { voice, jobs, later, speak } = app()
  const recording = voice.at("reply:w")
  const heard: string[] = []
  recording.listen((text) => heard.push(text))
  await speak("reply:w")
  recording.stop()
  await tick()
  jobs[0]?.fail(new TypeError("Network request failed"))
  await tick()
  expect(recording.getSnapshot().phase).toBe("offline")
  recording.start()
  expect(recording.hasClip()).toBe(true)

  later()
  await tick()
  expect(recording.getSnapshot().phase).toBe("offline")
  jobs[1]?.done("back")
  await tick()
  expect(heard).toEqual(["back"])
})

test("starting a recording stops the one under way, which is kept", async () => {
  const { voice, jobs, speak } = app()
  await speak("reply:w")
  await speak("start")
  expect(voice.at("reply:w").getSnapshot().phase).toBe("transcribing")
  expect(voice.at("start").getSnapshot().phase).toBe("recording")
  expect(jobs).toHaveLength(1)
})

test("a view that still renders cannot take a spoken comment's words back", async () => {
  const { reply, voice, jobs, openBox, speak } = app()
  const view = voiceKeys.comment("w", openBox("b"))
  await speak(view)
  const shown = voice.at(view)
  reply.addSpoken()
  await tick()
  shown.listen(() => {})
  jobs[0]?.done("kept")
  await tick()
  expect(reply.drafts.getSnapshot().comments).toMatchObject([{ text: "kept" }])
})

test("stopped before the microphone is ready, it never records", async () => {
  const { voice } = app()
  const recording = voice.at("start")
  recording.start()
  recording.stop()
  await tick()
  expect(recording.getSnapshot().phase).toBe("idle")
})

// A web page's box: the app's own drafts do not hold it.
const webBox = (reply: ReturnType<typeof app>["reply"], key: string) =>
  reply.card.open({
    key,
    placeholder: "",
    action: "Add comment",
    text: "",
    images: [],
    arrow: 0.5,
  })

test("a closed web box's words never go into another box, and return to their own", async () => {
  const { reply, voice, jobs, speak } = app()
  webBox(reply, "a")
  await speak(voiceKeys.comment("w", "a"))
  const shown = voice.at(voiceKeys.comment("w", "a"))
  shown.listen((words) => void reply.card.insert(words, null))
  expect(reply.addSpoken()).toBe(false)
  webBox(reply, "b")
  await tick()
  jobs[0]?.done("for a")
  await tick()
  expect(reply.card.getSnapshot().text).toBe("")
  expect(reply.held.getSnapshot().held).toMatchObject([{ words: "for a" }])

  webBox(reply, "a")
  expect(reply.card.getSnapshot().text).toBe("for a")
  expect(reply.held.getSnapshot().held).toEqual([])
})

test("words for an answer that was left are held, not applied", async () => {
  const { reply, jobs, speak } = app()
  const applied: string[] = []
  const close = reply.openAnswer("q", (words) => applied.push(words))
  await speak(voiceKeys.answer("w", "q"))
  // Skip or an option was chosen: the field goes.
  close()
  await tick()
  jobs[0]?.done("late")
  await tick()
  expect(applied).toEqual([])
  expect(reply.held.getSnapshot().held).toMatchObject([{ words: "late" }])

  reply.openAnswer("q", (words) => applied.push(words))
  expect(applied).toEqual(["late"])
})
