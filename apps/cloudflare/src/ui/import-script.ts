// The import page's behaviour: read the export file, ask the hub what it would do, then do it.
// Threads already there are left alone; pictures they lack are still added.
export const IMPORT_SCRIPT = String.raw`
const input = document.getElementById("file")
const button = document.getElementById("go")
const note = document.getElementById("note")
const list = document.getElementById("list")
let threads = []
const say = (text, bad) => { note.textContent = text; note.className = bad ? "msg bad" : "msg" }
const send = async (what, body) => {
  const res = await fetch("/api/import/" + what, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? "HTTP " + res.status)
  return data
}
const line = (title, text) => {
  const item = document.createElement("li")
  item.className = "can"
  item.append(document.createElement("span"), title + ": " + text)
  list.append(item)
}
const run = async (dry) => {
  list.replaceChildren()
  button.disabled = input.disabled = true
  const counts = {}
  let failed = 0
  for (const [i, { record, assets }] of threads.entries()) {
    say((dry ? "Checking " : "Importing ") + (i + 1) + " of " + threads.length)
    try {
      const { outcome } = await send("thread", { record, dry })
      let added = 0
      if (!dry && outcome !== "taken") {
        for (const asset of assets) {
          if ((await send("asset", { thread: record.page.id, ...asset })).added) added++
        }
      }
      counts[outcome] = (counts[outcome] ?? 0) + 1
      const shown = outcome === "taken" ? "left out, another thread has its id" : outcome
      line(record.page.title, shown + (added ? ", " + added + " pictures added" : ""))
    } catch (error) {
      failed++
      line(record.page.title, "failed: " + error.message)
    }
  }
  const total = Object.entries(counts).map(([name, n]) => n + " " + name)
  if (failed) total.push(failed + " failed")
  say((dry ? "Dry run, nothing written: " : "Done: ") + (total.join(", ") || "no threads"), failed > 0)
  input.disabled = false
  button.hidden = !dry || !threads.length
  button.disabled = false
}
input.addEventListener("change", async () => {
  button.hidden = true
  try {
    const file = JSON.parse(await input.files[0].text())
    if (file.format !== "threadwrangler-threads" || file.version !== 1) throw new Error()
    threads = file.threads
  } catch {
    return say("That is not an export file.", true)
  }
  await run(true)
})
button.addEventListener("click", () => run(false))
`
