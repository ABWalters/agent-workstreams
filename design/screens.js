// Full screens composed from the shared components.
import * as C from "./components.js"
import { progressRows, today, updates, ws } from "./data.js"

const top = (right = `<span class="live"></span>Live · updated 14:10`) =>
  `<div class="app-top">${C.mark(16)} Hub<span class="right">${right}</span></div>`

export function home() {
  const railHtml = C.updatesRail(today, false, { onBg: true, all: true })
  return `<div class="sh">${top()}
  <div class="layout"><main>
    ${C.brief()}
    ${C.groupLabel("Needs you", 3, true)}
    ${C.row(ws.tiles, { ask: true })}
    ${C.row(ws.hub, { hover: true })}
    ${C.row(ws.maps)}
    ${C.groupLabel("Moving", 5)}
    ${C.row(ws.sync)}${C.row(ws.gpx)}${C.row(ws.beta)}${C.row(ws.notes)}${C.row(ws.server)}
    ${C.groupLabel("Finished this week", 4)}
    ${C.row(ws.smoke, { quiet: true })}${C.row(ws.units, { quiet: true })}
    <div style="padding:10px 0 0 46px"><button class="more">Show 2 more ${C.icon("down")}</button></div>
  </main>
  <aside class="rail"><div class="sticky">${railHtml}</div></aside></div></div>`
}

const SEL = "serif text for what matters and sans for the controls"
function designV2(state) {
  const sel = state === "open" || state === "pending" || state === "reply"
  const li = sel ? `<span class="sel">${SEL}</span>;` : `${SEL};`
  return `<div class="prose"><h2>Design v2 <span class="muted" style="font-size:16px">(in progress)</span></h2>
    <p>Mockups of the v2 look. They cover:</p>
    <ul><li>a calm “brief” home (“3 need you. 5 moving.”);</li><li>scannable workstream rows;</li><li>${li}</li>
      <li>pill-shaped buttons;</li><li>comments placed like GitHub's: a “+” in the gutter, a comment box under the block, pending until you send;</li>
      <li>a free-text reply box at the bottom of every workstream.</li></ul></div>`
}

const P1 = { quote: SEL, text: "Serif only for headings and questions, not body text. Body in serif will feel slow to scan." }
const P2 = { text: "Collapse the done rows by default; show the open ones and a “5 done” line.", time: "14:07" }

export function page(state = "read") {
  const v2Below = {
    read: "", hover: "",
    open: C.commentBox({ quote: SEL, text: "Serif only for headings and questions, not body text" }),
    pending: C.pendingComment(P1), reply: C.pendingComment(P1),
    thread: C.thread([
      { ...P1, time: "14:08" },
      { agent: true, time: "14:09", text: "Agreed. Body stays in Hanken Grotesk; serif is for headlines, questions and decision sentences. Updated the tokens." },
    ]),
  }[state]
  const tableBelow = state === "pending" || state === "reply" ? C.pendingComment(P2)
    : state === "thread" ? C.thread([{ ...P2, time: "14:08" }, { agent: true, time: "14:09", text: "Done: done rows fold into one line." }]) : ""
  const comp = state === "pending" ? C.composer("pending")
    : state === "reply" ? C.composer("expanded-pending")
    : C.composer("collapsed")
  const toast = state === "thread" ? `<div class="toastwrap">${C.toast("comments")}</div>` : ""
  return `<div class="sh">${top()}
  <div class="layout"><main>
    <div class="page-head"><span class="back">${C.icon("back")} All workstreams</span>
      <h1>Status hub</h1>
      <div class="row1">${C.status("waiting")}${C.needs(2)}<span class="muted" style="font:var(--text-small)">Owned by ses_example…</span></div>
      <p class="summary">v1.1 live: progress notes on the page; selected answers now show a filled circle.</p></div>
    <div class="blocks">
      ${C.block(C.overview())}
      ${C.block(designV2(state), { state: state === "hover" ? "hover" : "idle", below: v2Below })}
      ${C.block(C.ask("selected"))}
      ${C.block(C.steps("proposed"))}
      ${C.block(C.action("open"))}
      ${C.block(C.table(progressRows), { below: tableBelow })}
    </div>
  </main>
  <aside class="rail"><div class="sticky">
    <div class="rail-sec">${C.updatesRail(updates, false, { onBg: true })}</div>
    <div class="rail-sec"><h4>Waiting on you</h4>
      <div class="rail-link">${C.mark(14)} Where should pending comments live?<span class="muted">${C.icon("chev")}</span></div>
      <div class="rail-link">${C.mark(14)} Open the v2 mockups and comment<span class="muted">${C.icon("chev")}</span></div></div>
  </div></aside></div>
  <div class="dock"><div style="position:relative">${toast}${comp}</div><div></div></div></div>`
}

export function finishedPage() {
  return `<div class="sh">${top()}
  <div class="layout" style="padding-bottom:120px"><main>
    <div class="page-head"><span class="back">${C.icon("back")} All workstreams</span>
      <h1>Status hub v1 smoke</h1>
      <div class="row1">${C.status("finished")}<span class="muted" style="font:var(--text-small)">Finished 13:01 · 6 minutes</span></div></div>
    <div class="blocks">${C.finished()}
      ${C.block(`<div class="prose"><h2>What ran</h2><table class="table"><thead><tr><th>Step</th><th>State</th></tr></thead><tbody>
        <tr><td>Scaffold</td><td><span class="pill"><span class="dot dot-active"></span>Done</span></td></tr>
        <tr><td>Viewer</td><td><span class="pill"><span class="dot dot-active"></span>Done</span></td></tr></tbody></table></div>`)}
      ${C.block(C.action("done"))}
    </div></main>
  <aside class="rail">${C.updatesRail([
    { time: "13:01", tone: "done", text: "Smoke done. Finished.", meta: "Agent · Active → Finished" },
    { time: "12:58", tone: "you", text: "You marked “Sign in to the test server” done.", meta: "You · woke the session" },
    { time: "12:55", tone: "neutral", text: "Page created with one Ask and one action.", meta: "Agent" },
  ], false, { onBg: true })}</aside></div>
  <div class="dock"><div>${C.composer("collapsed")}</div><div></div></div></div>`
}

export function phone() {
  return `<div class="sh" style="padding:18px 16px 0;min-height:760px;position:relative">
    <div style="display:flex;align-items:center;gap:8px;font:var(--text-ui);color:var(--muted-foreground)">${C.icon("back")} All</div>
    <h1 style="margin:12px 0 0;font:var(--text-title);font-size:28px">Status hub</h1>
    <div style="display:flex;gap:8px;margin-top:10px">${C.status("waiting")}${C.needs(2)}</div>
    <div style="margin-top:18px">${C.updatesLatest(updates, false)}</div>
    <div style="margin-top:22px">${C.block(designV2("pending"), { below: C.pendingComment(P1) })}</div>
    <div style="position:absolute;left:12px;right:12px;bottom:18px">
      ${C.composer("pending", { compact: true })}</div></div>`
}
