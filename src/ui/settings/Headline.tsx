// What happens now, and the one action for it.
import { clock, pauseTimes, quietHeadline, type SettingsState } from "@threadwrangler/core"
import { For, Show } from "solid-js"
import { Button } from "../components/ui.tsx"
import { settings } from "../platform.ts"
import { control } from "./parts.tsx"

export function Headline(props: { state: SettingsState; now: number }) {
  const line = () => {
    const { data, status, readAt } = props.state
    if (status === "offline") {
      return {
        title: "Can’t reach your server.",
        sub: readAt ? `Settings as they were at ${clock(new Date(readAt).toISOString())}.` : "",
        note: "If the server is running, it still follows its rules.",
        actions: [],
      }
    }
    if (!data) return { title: "Loading…", sub: "", note: "", actions: [] }
    if (data.devices === 0) {
      return {
        title: "No device is set up.",
        sub: "Rules wait here until one is.",
        note: "Open the Threadwrangler app on an iPhone or iPad and turn on notifications.",
        actions: [],
      }
    }
    return quietHeadline(data.settings, props.now, data.held)
  }
  const pause = (value: string) => {
    const time = pauseTimes(new Date()).find((t) => t.label === value)
    if (time) void settings.save({ pauseUntil: time.at.toISOString() })
  }
  return (
    <div class="pt-2">
      <div role="status">
        <h1 class="font-serif text-display font-semibold tracking-tight text-foreground">
          {line().title} <span class="font-medium text-muted-foreground">{line().sub}</span>
        </h1>
      </div>
      <Show when={line().note}>
        <p class="mt-2 text-small text-muted-foreground">{line().note}</p>
      </Show>
      <div class="mt-3 flex flex-wrap gap-2">
        <Show when={props.state.status === "offline"}>
          <Button onClick={() => void settings.load()}>Try again</Button>
        </Show>
        <For each={line().actions}>
          {(action) => (
            <Show
              when={action.id !== "pause" && action.id !== "change"}
              fallback={
                <select
                  class={control}
                  aria-label={action.label}
                  value=""
                  onChange={(e) => pause(e.currentTarget.value)}
                >
                  <option value="" disabled>
                    {action.label}
                  </option>
                  <For each={pauseTimes(new Date())}>
                    {(t) => <option value={t.label}>{t.label}</option>}
                  </For>
                </select>
              }
            >
              <Button
                variant={"primary" in action && action.primary ? "primary" : "outline"}
                onClick={() =>
                  void settings.save(
                    action.id === "resume" ? { pauseUntil: null } : { skip: action.id === "skip" },
                  )
                }
              >
                {action.label}
              </Button>
            </Show>
          )}
        </For>
      </div>
    </div>
  )
}
