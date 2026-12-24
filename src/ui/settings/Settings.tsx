// The browser's Settings: the shared ones. A browser gets no notifications, so there is no switch
// or test for this device.
import { createSignal, onCleanup, Show } from "solid-js"
import { Snackbar } from "../components/Snackbar.tsx"
import { settings } from "../platform.ts"
import { TopBar } from "../Shell.tsx"
import { useStore } from "../useStore.ts"
import { Headline } from "./Headline.tsx"
import { Row, Section, Toggle } from "./parts.tsx"
import { Quiet } from "./Quiet.tsx"
import { Voice } from "./Voice.tsx"

const TICK_MS = 15_000

export function Settings() {
  const state = useStore(settings)
  const [now, setNow] = createSignal(Date.now())
  const timer = setInterval(() => setNow(Date.now()), TICK_MS)
  const disconnect = settings.connect()
  const stop = settings.subscribe(() => setNow(Date.now()))
  onCleanup(() => {
    clearInterval(timer)
    disconnect()
    stop()
  })
  const off = () => state().status === "offline"
  const devices = () => state().data?.devices ?? 0
  return (
    <>
      <TopBar back column />
      <main class="page-single pb-24">
        <div class="page-column">
          <Headline state={state()} now={now()} />
          <Show when={state().data}>
            {(data) => (
              <>
                <Quiet value={data().settings} now={now()} off={off()} />
                <Section title="Notify me when" off={off()}>
                  <Row
                    label="An agent needs you"
                    note="It asks or is blocked. At most one notification every 30 minutes, none while you use the app."
                  >
                    <Toggle
                      label="An agent needs you"
                      on={data().settings.notify.needs}
                      change={(needs) => void settings.save({ notify: { needs } })}
                    />
                  </Row>
                  <Row label="A workstream finishes">
                    <Toggle
                      label="A workstream finishes"
                      on={data().settings.notify.finished}
                      change={(finished) => void settings.save({ notify: { finished } })}
                    />
                  </Row>
                </Section>
                <Show when={devices() > 0}>
                  <Section title="Devices">
                    <Row
                      label={`${devices()} ${devices() === 1 ? "device gets" : "devices get"} notifications`}
                      note="Turn one off in the app on that device"
                    />
                  </Section>
                </Show>
                <Voice data={data()} off={off()} />
                <Section title="Hub">
                  <Row label={location.host} note={off() ? "Not connected" : "Connected"} />
                </Section>
              </>
            )}
          </Show>
        </div>
      </main>
      <Snackbar />
    </>
  )
}
