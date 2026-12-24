// Quiet days and hours, what happens when they end, and whose clock they follow.
import type { QuietWindow, Settings } from "@threadwrangler/contract"
import { sayDays, sayMinutes, sayWindow, weekLine, zoneName } from "@threadwrangler/core"
import { For, Index, Show } from "solid-js"
import { Button } from "../components/ui.tsx"
import { settings } from "../platform.ts"
import { control, Days, Row, Section } from "./parts.tsx"

const pct = (part: number) => `${part * 100}%`
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

function Week(props: { rules: Settings; now: number }) {
  const week = () => weekLine(props.rules, props.now)
  return (
    <div class="pt-2">
      <div class="relative h-3 text-small" aria-hidden="true">
        <span class="absolute -translate-x-1/2" style={{ left: pct(week().now) }}>
          ▾
        </span>
      </div>
      <div
        role="img"
        aria-label="Your week. Quiet times are dark."
        class="relative h-4 overflow-hidden rounded bg-muted"
      >
        <For each={week().quiet}>
          {([from, to]) => (
            <span
              class="absolute inset-y-0 bg-primary"
              style={{ left: pct(from), width: pct(to - from) }}
            />
          )}
        </For>
        <For each={[1, 2, 3, 4, 5, 6]}>
          {(day) => (
            <span class="absolute inset-y-0 w-px bg-background" style={{ left: pct(day / 7) }} />
          )}
        </For>
      </div>
    </div>
  )
}

export function Quiet(props: { value: Settings; now: number; off: boolean }) {
  const windows = () => props.value.windows
  const change = (index: number, next: Partial<QuietWindow>) =>
    void settings.save({
      windows: windows().map((w, i) => (i === index ? { ...w, ...next } : w)),
    })
  const add = () =>
    void settings.save({
      windows: [...windows(), { days: [0, 1, 2, 3, 4], from: 720, to: 780 }],
    })
  return (
    <Section title="Quiet" note="on all your devices" off={props.off}>
      <Week rules={props.value} now={props.now} />
      <Days
        picked={props.value.quietDays}
        what=", quiet all day"
        change={(quietDays) => void settings.save({ quietDays })}
      />
      <p class="border-b border-border pb-3 text-small text-muted-foreground">
        <b>Quiet days:</b>{" "}
        {props.value.quietDays.length ? sayDays(props.value.quietDays) : "none. Tap a day."} Dark is
        quiet.
      </p>
      <Index each={windows()}>
        {(w, index) => (
          <details class="border-b border-border">
            <summary class="flex min-h-14 cursor-pointer flex-col justify-center">
              <span class="text-ui font-medium text-foreground">{sayWindow(w())}</span>
              <span class="text-small text-muted-foreground">{sayDays(w().days)}</span>
            </summary>
            <div class="pb-3">
              <For each={["from", "to"] as const}>
                {(end) => (
                  <Row
                    label={end === "from" ? "Starts" : "Ends"}
                    note={end === "to" && w().to <= w().from ? "The next day" : undefined}
                  >
                    <input
                      type="time"
                      class={control}
                      aria-label={end === "from" ? "Starts" : "Ends"}
                      value={sayMinutes(w()[end])}
                      onChange={(e) => {
                        const time = e.currentTarget.value
                        if (time) change(index, { [end]: minutes(time) })
                      }}
                    />
                  </Row>
                )}
              </For>
              <Days picked={w().days} what="" change={(days) => change(index, { days })} />
              <Button
                variant="outline"
                onClick={() =>
                  void settings.save({ windows: windows().filter((_, i) => i !== index) })
                }
              >
                Delete these quiet hours
              </Button>
            </div>
          </details>
        )}
      </Index>
      <Show when={windows().length < 10}>
        <Row label="Add quiet hours">
          <Button variant="outline" size="sm" onClick={add}>
            Add
          </Button>
        </Row>
      </Show>
      <Row label="When quiet ends">
        <select
          class={control}
          aria-label="When quiet ends"
          value={props.value.after}
          onChange={(e) =>
            void settings.save({ after: e.currentTarget.value as Settings["after"] })
          }
        >
          <option value="summary">One summary</option>
          <option value="nothing">Nothing</option>
        </select>
      </Row>
      <Row
        label="Time zone"
        note={props.value.zoneMode === "auto" ? "Follows your iPhone or iPad" : "Fixed"}
      >
        <select
          class={control}
          aria-label="Time zone"
          value={props.value.zoneMode}
          onChange={(e) =>
            void settings.save({ zoneMode: e.currentTarget.value as Settings["zoneMode"] })
          }
        >
          <option value="auto">
            {props.value.zoneMode === "auto" ? zoneName(props.value.zone) : "Follow my devices"}
          </option>
          <option value="fixed">Always {zoneName(props.value.zone)}</option>
        </select>
      </Row>
    </Section>
  )
}
