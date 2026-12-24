// Shared components for mockups.html and board.html. Each returns an HTML string; both pages
// compose the same functions, so a change here shows in both. Styles: components.css.
import { updates as UPD } from "./data.js"

const P = {
  plus: "M8 3v10M3 8h10",
  up: "M8 13V3M4 7l4-4 4 4",
  check: "M3.5 8.5l3 3 6-7",
  chev: "M6 3.5L10.5 8 6 12.5",
  down: "M3.5 6l4.5 4.5L12.5 6",
  x: "M4 4l8 8M12 4l-8 8",
  clip: "M12.5 7.5l-4.8 4.8a2.8 2.8 0 01-4-4L9 3a1.9 1.9 0 012.7 2.7L6.5 10.9a.9.9 0 01-1.3-1.3L9.8 5",
  mic: "M8 2.5a2 2 0 00-2 2v3.5a2 2 0 004 0V4.5a2 2 0 00-2-2zM4.5 7.5a3.5 3.5 0 007 0M8 11v2.5",
  quote: "M3 5h4v4H5l-1 2M9 5h4v4h-2l-1 2",
  at: "M10.5 8a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0zm0 0v1a1.5 1.5 0 003 0V8a5.5 5.5 0 10-2.2 4.4",
  block: "M3 4h10M3 8h10M3 12h6",
  back: "M10 3.5L5.5 8l4.5 4.5",
  more: "M4 8h.01M8 8h.01M12 8h.01",
  undo: "M5.5 4L3 6.5 5.5 9M3 6.5h6.5a3.5 3.5 0 010 7H7",
  comment: "M3 4.5A1.5 1.5 0 014.5 3h7A1.5 1.5 0 0113 4.5v5a1.5 1.5 0 01-1.5 1.5H7l-3 2.5V11h0A1 1 0 013 10z",
  edit: "M10.5 3l2.5 2.5L6 12.5H3.5V10z",
}
export const icon = (n, cls = "") =>
  `<svg class="ico ${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${P[n]}"/></svg>`

// The hub's agent mark: a tiny node graph (one hub, three spokes).
export const mark = (size = 14) =>
  `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true">
    <g stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
      <path d="M8 8.6V2.6M8 8.6l5.2 3M8 8.6l-5.2 3"/></g>
    <g fill="currentColor"><circle cx="8" cy="8.6" r="2.6"/><circle cx="8" cy="2.6" r="2"/>
      <circle cx="13.2" cy="11.6" r="2"/><circle cx="2.8" cy="11.6" r="2"/></g></svg>`

const STATE = { active: "Active", waiting: "Waiting on you", blocked: "Blocked", finished: "Finished" }
export const status = (s) => `<span class="pill"><span class="dot dot-${s}"></span>${STATE[s]}</span>`
export const needs = (n) => `<span class="pill needs">${mark(12)}${n} need${n === 1 ? "s" : ""} you</span>`

/* ---------- C3 brief headline ---------- */
export function brief({ need = 3, moving = 5, sub } = {}) {
  const first = need === 0 ? "Nothing needs you." : `${need} need${need === 1 ? "s" : ""} you.`
  return `<div class="brief"><h1>${first} <span class="rest">${moving} moving.</span></h1>
    <p class="sub">${sub ?? "<b>2 answers</b>, <b>1 sign-in</b> and <b>1 blocked build</b> wait on you · 2 finished today"}</p></div>`
}

/* ---------- C4 thread row ---------- */
function tile(s) {
  if (s === "waiting") return `<div class="ws-tile waiting">${mark(14)}</div>`
  if (s === "blocked")
    return `<div class="ws-tile blocked"><span style="font:700 14px/1 var(--font-sans);color:var(--state-blocked)">!</span></div>`
  if (s === "finished") return `<div class="ws-tile finished">${icon("check")}</div>`
  return `<div class="ws-tile active"><span class="dot dot-active"></span></div>`
}
export function row(w, { hover = false, quiet = false, ask = false } = {}) {
  const note = w.state === "blocked" ? `<span class="state-word">Blocked:</span> ${w.note}` : w.note
  return `<div class="ws-row ${hover ? "hover" : ""} ${quiet ? "quiet" : ""}">
    ${tile(w.state)}
    <div style="min-width:0">
      <div class="ws-head"><span class="ws-title">${w.title}</span>${w.needs ? needs(w.needs) : ""}
        ${w.state === "blocked" ? status(w.state) : ""}</div>
      <p class="ws-summary">${w.summary}</p>
      ${w.note && !quiet ? `<p class="ws-note">${note}</p>` : ""}
      ${ask && w.ask ? inlineAsk(w.ask) : ""}
    </div>
    <span class="ws-time num">${hover ? `Open ${icon("chev")}` : w.time}</span></div>`
}
function inlineAsk(a) {
  return `<div class="ws-inline-ask"><p class="q">${a.q}</p>
    <div class="acts"><button class="btn sm primary">${a.rec}</button>
      <button class="btn sm outline">${a.alt}</button>
      <span class="rec" style="margin-left:4px">${mark(12)} Agent recommends ${a.rec}</span>
      <span style="flex:1"></span><span class="muted" style="font:var(--text-caption)">+1 more on the page ${icon("chev")}</span></div></div>`
}
export const groupLabel = (label, n, withMark = false) =>
  `<div class="group-label">${withMark ? mark(12) : ""}${label} <span class="count num">${n}</span></div>`

/* ---------- C6 Ask decision card ---------- */
export function ask(state = "open") {
  const on = state !== "open"
  const answered = state === "answered"
  const opt = (label, sub, sel, rec) => `<div class="option ${answered && !sel ? "dim" : ""}">
    <span class="radio ${sel ? "on" : ""}"></span>
    <span>${label}<span class="sub">${sub}</span></span>
    ${rec ? `<span class="rec">${mark(12)} Recommended</span>` : "<span></span>"}</div>`
  return `<div class="card ask">
    <div class="card-label">${mark(14)} Question for you <span class="right num">14:04</span></div>
    <p class="q">Where should <b>pending comments</b> live once there's a reply box?</p>
    <p class="ctx">${mark(13)}<span>One Send means one wake: the agent gets your comments and your reply together.</span></p>
    <div class="options">
      ${opt("Inside the reply box", "“2 comments” chip; one Send for comments and reply", on, true)}
      ${opt("A separate floating button", "“Send 2 comments” floats above the reply box", false, false)}
    </div>
    ${answered
      ? `<div class="acts"><span class="answered-line">${icon("check")} You chose <b>Inside the reply box</b> · 14:12 · the agent was woken</span>
         <span style="flex:1"></span><button class="btn sm ghost">Change</button></div>`
      : `<div class="acts"><button class="btn primary" ${on ? "" : "disabled"}>${on ? "Use the reply box" : "Choose an option"}</button>
         <button class="btn outline">Reply in words</button></div>`}
  </div>`
}

/* ---------- C7 proposed steps ---------- */
export function steps(state = "proposed") {
  const s = [
    ["Swap theme.css to the v2 tokens", "Agent", "today", true],
    ["Restyle Ask, ActionRequired and Updates", "Agent", "today", state !== "unticked"],
    ["Confirm the fonts (Newsreader, Hanken Grotesk; both OFL)", "You", "before the build", true],
  ]
  const approved = state === "approved"
  const rows = s.map(([t, who, when, on]) => `<div class="step ${on ? "" : "off"}">
      <span class="check ${on ? (approved ? "done" : "on") : ""}">${on ? icon("check") : ""}</span>
      <div><div class="t">${t}</div><div class="m">${who === "You" ? `<span class="you">You</span>` : who} · ${when}</div></div>
      ${approved && who === "You" ? `<span class="pill needs">Added below</span>` : approved && on ? `<span class="pill">Started</span>` : "<span></span>"}
    </div>`).join("")
  const n = s.filter((x) => x[3]).length
  const agentN = s.filter((x) => x[3] && x[1] === "Agent").length
  return `<div class="card steps">
    <div class="card-label">${mark(14)} Proposed next steps ${approved ? `<span class="right">Approved 14:15</span>` : ""}</div>
    <div class="list">${rows}</div>
    ${approved ? "" : `<div class="acts"><button class="btn primary">Start ${agentN} step${agentN === 1 ? "" : "s"} · 1 for you</button>
      <button class="btn outline">Edit</button>
      ${n < 3 ? `<span class="muted" style="font:var(--text-small)">1 step left out</span>` : ""}</div>`}
  </div>`
}

/* ---------- C8 ActionRequired ---------- */
export function action(state = "open") {
  const done = state === "done"
  return `<div class="action ${done ? "done" : ""}">
    <span class="check ${done ? "done" : ""}">${done ? icon("check") : ""}</span>
    <div><div class="t">Open the v2 mockups on your Mac and leave comments</div>
      <div class="m">${done ? "Done · 14:31 · the agent was woken" : `<span style="color:var(--agent-ink);font-weight:600">You</span> · today · http://localhost:8791/`}</div></div>
    ${done ? `<button class="btn sm ghost">Undo</button>` : `<button class="btn sm primary">Mark done</button>`}
  </div>`
}

/* ---------- C9 Finished ---------- */
export function finished() {
  return `<div class="card finished">
    <div class="card-label" style="color:var(--foreground)">${status("finished")}<span class="right num">13:01</span></div>
    <h3 style="margin-top:12px">Finished. <span class="rest">Smoke done in 6 minutes.</span></h3>
    <p class="meta">Page, Ask, ActionRequired and chat cards render; answers wake the session. Reply below to reopen it.</p>
  </div>`
}

/* ---------- C10 prose + table ---------- */
export function overview() {
  return `<div class="prose"><p><b>Goal:</b> a lightweight MCP server that agents call to keep threads up to date. Pages are made of MDX blocks, chat cards arrive through MCP UI, and your answers go back to the agent that owns the thread.</p>
    <p class="muted" style="font-size:14px">Code: this repository. Runs as a user service on the host.</p></div>`
}
const TS = { done: "finished", waiting: "waiting", active: "active" }
export function table(rows) {
  return `<div class="prose"><h2>Progress</h2></div><table class="table"><thead><tr><th>Step</th><th>State</th></tr></thead><tbody>
    ${rows.map(([a, s, b]) => `<tr><td>${a}</td><td><span class="pill"><span class="dot dot-${s === "done" ? "active" : TS[s]}"></span>${b}</span></td></tr>`).join("")}
  </tbody></table>`
}

/* ---------- C11–C13 comments ---------- */
export const gutterPlus = () => `<span class="gutter">${icon("plus")}</span>`
export function commentBox({ quote, text } = {}) {
  return `<div class="cbox">${quote ? `<div class="quote">${quote}</div>` : ""}
    <div class="ta">${text ? `${text}<span class="caret"></span>` : `<span class="caret"></span><span class="ph">Comment on this block…</span>`}</div>
    <div class="bar"><span class="hint">Held until you send · ⌘↵ to add</span><span class="sp"></span>
      <button class="btn sm ghost">Cancel</button><button class="btn sm outline">Send now</button>
      <button class="btn sm primary">Add comment</button></div></div>`
}
export function pendingComment({ text, quote, time = "14:06" }) {
  return `<div class="cmt pending"><span class="av">ME</span><div>
    <div class="who">You <span class="pill pending">Pending</span><span class="when num">${time}</span>
      <span class="acts2">${icon("edit")}${icon("x")}</span></div>
    ${quote ? `<div class="quote">${quote}</div>` : ""}<p class="body">${text}</p></div></div>`
}
export function thread(items, { woke = true } = {}) {
  return `<div class="thread">${items.map((c) => `<div class="cmt">
      <span class="av ${c.agent ? "agent" : ""}">${c.agent ? mark(13) : "ME"}</span><div>
      <div class="who">${c.agent ? "Agent" : "You"}<span class="when num">${c.time}</span></div>
      ${c.quote ? `<div class="quote">${c.quote}</div>` : ""}<p class="body">${c.text}</p></div></div>`).join("")}
    <div class="foot">${woke ? `<span class="woke"><span class="dot"></span>Delivered · session woken</span>` : "Saved · the session could not be woken"}
      <span class="sp"></span><button class="btn sm ghost">${icon("comment")} Reply</button></div></div>`
}
// A block wrapped with its comment layer. state: idle | hover | open | pending | thread
export function block(content, { state = "idle", below = "" } = {}) {
  return `<div class="block ${state === "hover" ? "hover" : ""}">${gutterPlus()}
    <div class="content">${content}</div>${below ? `<div class="comments">${below}</div>` : ""}</div>`
}

/* ---------- C14 composer ---------- */
export function composer(state = "collapsed", { pending = 2, text, compact = false } = {}) {
  if (state === "expanded" || state === "expanded-pending") {
    const withPend = state === "expanded-pending"
    return `<div class="composer-x">
      <div class="head">${icon("comment")} Reply to the agent<span class="right">To the threadwrangler session</span></div>
      <div class="ta">${text ?? "Looks right. Use the reply box for pending comments"}<span class="caret"></span></div>
      ${withPend ? `<div class="pend-list"><div class="r"><span class="where">On “Design v2”</span><span>Serif only for headings and questions, not body.</span></div>
        <div class="r"><span class="where">On “Progress”</span><span>Collapse the done rows by default.</span></div></div>` : ""}
      <div class="tools"><button class="icon-btn" title="Attach">${icon("clip")}</button>
        <button class="icon-btn" title="Refer to a block">${icon("at")}</button>
        <button class="icon-btn" title="Quote selection">${icon("quote")}</button>
        <button class="icon-btn" title="Dictate">${icon("mic")}</button><span class="sp"></span>
        <button class="btn agent">${withPend ? `Send reply + ${pending} comments` : "Send"} ${icon("up")}</button></div></div>`
  }
  const hasPend = state === "pending" || state === "pending-text"
  const input = state === "pending-text"
    ? `<span class="input filled">Looks right. Use the reply box for pending comments</span>`
    : `<span class="input">Reply to the agent…</span>`
  const send = hasPend
    ? `<button class="btn agent">Send ${compact ? pending : `${state === "pending-text" ? "reply + " : ""}${pending} comments`} ${icon("up")}</button>`
    : `<button class="icon-btn round-ink" title="Send">${icon("up")}</button>`
  return `<div class="composer"><button class="icon-btn" title="Attach">${icon("plus")}</button>
    ${hasPend ? `<span class="pend">${icon("comment")}${pending}${compact ? "" : " pending"}</span>` : ""}${input}
    ${compact ? "" : `<button class="icon-btn" title="Dictate">${icon("mic")}</button>`}${send}</div>`
}

/* ---------- C15 agent draft ---------- */
export function draft(state = "shown") {
  const body = state === "editing"
    ? `<p>Level 14 is fine, but download one region first and stop so I can check the size<span class="caret"></span></p>`
    : `<p>Go with level 14.</p><p>Download one region first, then the rest, and post the size after each.</p>`
  return `<div class="draft ${state === "editing" ? "editing" : ""}">
    <div class="card-label">${mark(14)} Agent's draft <span class="right">To Offline map tiles</span></div>
    <div class="body">${body}</div>
    <div class="acts"><button class="icon-btn">${icon("clip")}</button><button class="icon-btn">${icon("mic")}</button>
      <span style="flex:1"></span>${state === "editing" ? `<span class="muted" style="font:var(--text-caption)">Edited</span>` : `<button class="btn ghost">Discard</button>`}
      <button class="btn agent">Send ${icon("up")}</button></div></div>`
}

/* ---------- C16 toast ---------- */
export function toast(kind = "sent") {
  if (kind === "failed")
    return `<div class="toast">${icon("x")} Saved, not delivered <span class="sub">session is offline</span><span class="undo">Retry</span></div>`
  if (kind === "approved")
    return `<div class="toast">${icon("check")} 2 steps started <span class="sub">1 added for you</span><span class="undo">Undo</span></div>`
  return `<div class="toast">${icon("check")} Sent to the agent <span class="sub">${kind === "comments" ? "reply + 2 comments" : "session woken"}</span><span class="undo">Undo</span></div>`
}

/* ---------- C17 chat cards ---------- */
export function chatAsk() {
  return `<div class="chat sh"><div class="from">${mark(13)}<b>Offline map tiles</b> · Threadwrangler<span class="right num">14:10</span></div>
    <p class="q">Which zoom level by default?</p>
    <div class="acts"><button class="btn sm primary">Level 14</button><button class="btn sm outline">Level 17</button>
      <span class="rec">${mark(12)} Recommended: 14</span></div>
    <span class="open">Open the page to comment ${icon("chev")}</span></div>`
}
export function chatNote() {
  return `<div class="chat sh"><div class="from">${mark(13)}<b>Threadwrangler</b> · update<span class="right num">13:58</span></div>
    <p style="margin-top:6px;font:var(--text-ui);font-weight:500;font-size:15px">v1.1 is live: Updates feed on this page, latest note on Home, filled circles on chosen answers.</p>
    <span class="open">${status("active")}&nbsp; Open page ${icon("chev")}</span></div>`
}

/* ---------- Updates variants (U0–U4) ---------- */
const SHOWN = 3
const slice = (items, expanded) => (expanded ? items : items.slice(0, SHOWN))
const foldLabel = (items, expanded) =>
  expanded ? `Show fewer ${icon("down", "flip")}` : `Show ${items.length - SHOWN} earlier ${icon("down")}`
const metaHtml = (u) => u.meta.replace(/^You/, `<span class="you">You</span>`)

export function updatesBaseline(items = UPD, expanded = false) {
  const stamp = { "14:03": "Dec 21, 02:03 PM", "13:58": "Dec 21, 01:58 PM", "13:56": "Dec 21, 01:56 PM", "13:55": "Dec 21, 01:55 PM" }
  const notes = items.filter((u) => u.tone !== "you" && !u.kind)
  return `<div class="u0"><h4>Updates</h4><ol>${notes.map((u) => `<li><time>${stamp[u.time]}</time><span>${u.text}</span></li>`).join("")}</ol></div>`
}
export function updatesRail(items = UPD, expanded = false, { onBg = false, head = true, all = false } = {}) {
  const list = all ? items : slice(items, expanded)
  const fold = !all && items.length > SHOWN
    ? `<li class="fold"><span></span><span class="nd ring"></span><span><button class="more">${foldLabel(items, expanded)}</button></span></li>` : ""
  return `<div class="u1 ${onBg ? "on-bg" : ""}">
    ${head ? `<div class="upd-head"><h3>Today</h3><span class="date">Monday, 21 December</span></div>` : ""}
    <ol>${list.map((u) => `<li><span class="u-time">${u.time}</span><span class="nd ${u.tone}"></span>
      <div><p class="u-text">${u.text}</p><p class="u-meta">${u.ws ? `<span class="u-ws">${u.ws}</span> · ` : ""}${metaHtml(u)}</p></div></li>`).join("")}${fold}</ol></div>`
}
export function updatesCards(items = UPD, expanded = false) {
  const list = slice(items, expanded)
  return `<div class="u2"><div class="upd-head"><h3>Today</h3><span class="date">Monday, 21 December</span></div>
    <ol>${list.map((u) => `<li><span class="u-time">${u.time}</span><div class="tc ${u.tone}">
      <p class="u-text">${u.text}</p><p class="u-meta">${metaHtml(u)}</p></div></li>`).join("")}</ol>
    ${items.length > SHOWN ? `<div style="margin:10px 0 0 56px"><button class="more">${foldLabel(items, expanded)}</button></div>` : ""}
    <div class="earlier"><span class="d serif" style="font-size:18px">Sunday</span><span class="muted" style="font:var(--text-small)">20 December · 0 updates</span>
      <span style="flex:1"></span><span class="muted">${icon("chev")}</span></div></div>`
}
export function updatesCompact(items = UPD, expanded = false) {
  const list = slice(items, expanded)
  const unread = items.filter((u) => u.unread).length
  return `<div class="u3 ${expanded ? "expanded" : ""}"><div class="hd">Updates <span class="new">${unread} new</span>
      <span class="right muted" style="font:var(--text-caption)">Mark read</span></div>
    <ol>${list.map((u) => `<li class="${u.unread ? "unread" : ""}"><span class="nw ${u.unread ? "" : "read"}"></span>
      <span class="u-text">${u.text}</span><span class="u-time">${u.ago}</span></li>`).join("")}</ol>
    ${items.length > SHOWN ? `<div style="margin-top:6px;padding-left:20px"><button class="more">${foldLabel(items, expanded)}</button></div>` : ""}</div>`
}
export function updatesLatest(items = UPD, expanded = false) {
  const [first] = items
  return `<div class="u4"><div class="line">${mark(14)}<span class="u-text">${first.text}</span>
      <span class="u-time">${first.ago}</span>
      <button class="more">${expanded ? `Hide ${icon("down")}` : `${items.length - 1} more ${icon("down")}`}</button></div>
    ${expanded ? `<div class="panel"><ol>${items.slice(1).map((u) => `<li><span class="u-time">${u.time}</span>
      <div><p class="u-text">${u.text}</p><p class="u-meta">${metaHtml(u)}</p></div></li>`).join("")}</ol></div>` : ""}</div>`
}
