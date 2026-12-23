// How an agent subscribes to the `answers` event. One text, used by the server instructions, the
// create_workstream result and the help topic, so they cannot drift apart. The steps were checked
// against OpenCode and Claude Code (see README, "Answers as events").
import { ANSWERS } from "@status-hub/mcp"

// The arguments of the subscription: the workstream, and the caller's own session id when the hub
// knows it (OpenCode sends it with every call).
export function listenArguments(workstream: string, session: string | null) {
  return { workstream, ...(session ? { session } : {}) }
}

// The step for each client. `server` is the name the client gave this server in its own config,
// which the hub cannot know.
export const LISTEN_STEPS = `- OpenCode: create an automation with an event trigger that targets this session, for example tools.automation.create({ name: "Threadwrangler <workstream>", trigger: { type: "event", server: "<this server's name>", event: "${ANSWERS}", args: <arguments> }, action: { type: "prompt", prompt: "Threadwrangler: answers are ready on <workstream>. Call get_responses with workstream <workstream>, act on them, then replace the block and call resolve_comments. If the event data has kind nudge, there are no answers: do what its text says." } }). The prompt wakes this session with the event.
- Claude Code (v2.1.345 or later, started with CLAUDE_CODE_EXPERIMENTAL_MCP_EVENTS=1, Code Mode off): call McpEvents with this server, event "${ANSWERS}" and the same arguments. The user approves the subscription once. Claude Code stops waking you after 20 events with no message from the user.`

// What create_workstream returns, so the agent that just made a workstream knows how to hear it.
export function listenHint(workstream: string, session: string | null) {
  return {
    event: ANSWERS,
    arguments: listenArguments(workstream, session),
    why: "The user's answers reach you as this event, with ids only. Read them with get_responses. Without a subscription they wait on the page.",
    how: LISTEN_STEPS.replaceAll("<workstream>", workstream),
  }
}
