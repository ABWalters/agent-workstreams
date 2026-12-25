// Every page on the board: ordinary blocks in order. The fences are exactly what the agent writes.
const RULES=parse2(LONG)
function parse2(src){return src.split(/\n\n(?=Rule:)/)}
const drop=(rule,...names)=>rule.split(/\n\n(?=  Scenario:)/).filter(s=>!names.some(n=>s.includes("Scenario: "+n))).join("\n\n")
const STATE=`stateDiagram-v2
  [*] --> Waiting
  Waiting --> Cancelled: anyone cancels
  Waiting --> Packing: packer starts
  Packing --> Cancelled: staff cancel
  Packing --> Sent: parcel leaves
  Sent --> Returned: customer sends it back`
const SEQ=`sequenceDiagram
  participant B as Browser
  participant S as Shop
  participant E as Email
  B->>S: Sam types an address
  S->>E: Sends a link
  E->>B: Sam opens the link
  B->>S: Uses the link
  S-->>B: Signed in for 30 days`
const G=t=>({gherkin:t}),F=(lang,src,meta="")=>({fence:lang,src,meta})
const PAGES={
 "timeline-req":{title:"Cancelling an order",lede:"How it will behave",place:"Mug shop, order pages",blocks:[
  "One case is easy to miss: packing can start while the customer still has the page open.",
  F("timeline",`        | She confirms in time | She confirms too late
9:38    | Opens her order | Opens her order
9:40    | *Confirms* -> Cancelled. £24 goes back to her |
9:42 -- Packing starts
9:45    | | *Confirms* -> Not cancelled. The page says packing has started`),
  G(drop(RULES[0],"Packing has already started"))]},
 "timeline-else":{title:"Frost alert came late",lede:"What happened on Tuesday night",place:"Greenhouse alerts",blocks:[
  "The alert reached Sam 33 minutes after the frost began. The seedlings survived.",
  F("timeline",`2:10 Greenhouse drops below 2 °C
2:12 The sensor reports it
2:41 *The alert leaves the queue*
2:43 Sam’s phone rings
2:50 The heater is on`),
  "## Why it waited","A backup was running, and alerts stood in the same queue behind it.","## What changes","Alerts get a queue of their own. Nothing else can hold them up."]},
 "chart-req":{title:"Cancelling an order",lede:"What the customer is told",place:"Mug shop, order pages",blocks:[
  "People mostly write to us because the confirmation does not say when the money arrives.",
  F("chart",`*Where is my money?* 38
Did it work? 17
Can I undo it? 6
Will I pay for delivery? 4`,'title="Questions after cancelling, November"'),
  G(RULES[4])]},
 "chart-else":{title:"Photos load slowly at home",lede:"Did the fix work?",place:"Family photo site",blocks:[
  "Yes. The album now opens in about two seconds, and it has stayed there for three days.",
  F("chart",`Mon 6.1
Tue 6.4
Wed 5.9
Thu 6.2
-- Smaller photos
Fri 2.3
Sat 2.1
*Sun 1.9*
goal 3`,'title="Seconds until the album shows"'),
  "## What changed","Each photo is now sent at the size of the screen, not at full size.","## Still slow","Videos. They were not part of this."]},
 "diagram-req":{title:"Cancelling an order",lede:"Who can cancel, and when",place:"Mug shop, order pages",blocks:[
  "Staff can stop an order for longer than a customer can.",F("mermaid",STATE),G(RULES[3])]},
 "diagram-else":{title:"Signing in without a password",lede:"How the email link works",place:"Mug shop, accounts",blocks:[
  "The link works once and for ten minutes. After that Sam asks for a new one.",F("mermaid",SEQ),
  "## What Sam sees","“Check your email” with the address, and a way to correct it."]},
}
// The same four pictures as Mermaid draws them, for comparison.
const M={
 "timeline-req":["gantt",`gantt
  dateFormat HH:mm
  axisFormat %H:%M
  section In time
  Page open :a, 09:38, 2m
  section Too late
  Page open :b, 09:38, 7m
  section Shop
  Packing :crit, c, 09:42, 5m`],
 "timeline-else":["timeline",`timeline
  2.10 : Greenhouse drops below 2 °C
  2.12 : The sensor reports it
  2.41 : The alert leaves the queue
  2.43 : Sam’s phone rings
  2.50 : The heater is on`],
 "chart-req":["xychart",`xychart-beta horizontal
  title "Questions after cancelling, November"
  x-axis ["Where is my money?", "Did it work?", "Can I undo it?", "Will I pay for delivery?"]
  y-axis 0 --> 40
  bar [38, 17, 6, 4]`],
 "chart-else":["xychart",`xychart-beta
  title "Seconds until the album shows"
  x-axis [Mon, Tue, Wed, Thu, Fri, Sat, Sun]
  y-axis 0 --> 8
  line [6.1, 6.4, 5.9, 6.2, 2.3, 2.1, 1.9]`],
}
if(typeof module!=="undefined")module.exports={PAGES,M}
