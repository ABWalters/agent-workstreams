// How an agent subscribes to the `answers` event. One text, used by the server instructions, the
// create_thread result and the help topic, so they cannot drift apart. The steps were checked
// against OpenCode and Claude Code (see README, "Answers as events"); the words are in
// packages/guidance/text/hints/listen-steps.md.
import { guide } from "@threadwrangler/guidance"
import { ANSWERS } from "./events.ts"

// The arguments of the subscription: the thread, and the caller's own session id when the hub
// knows it (OpenCode sends it with every call).
export function listenArguments(thread: string, session: string | null) {
  return { thread, ...(session ? { session } : {}) }
}

// The steps for each client, with <thread> left for the caller to fill in.
export const LISTEN_STEPS = guide("hints/listen-steps").section("Text", { event: ANSWERS })

const WHY = guide("hints/listen-steps").section("Why")

// What create_thread returns, so the agent that just made a thread knows how to hear it.
export function listenHint(thread: string, session: string | null) {
  return {
    event: ANSWERS,
    arguments: listenArguments(thread, session),
    why: WHY,
    how: LISTEN_STEPS.replaceAll("<thread>", thread),
  }
}
