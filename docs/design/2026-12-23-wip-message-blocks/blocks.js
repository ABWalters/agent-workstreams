const P={mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',chat:'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',check:'<path d="M20 6 9 17l-5-5"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',edit:'<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',copy:'<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',out:'<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',tri:'<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3M12 9v4M12 17h.01"/>',bot:'<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',up:'<path d="m5 12 7-7 7 7M12 19V5"/>',back:'<path d="m12 19-7-7 7-7M19 12H5"/>',img:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3-3a2 2 0 0 0-3 0L6 21"/>',mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',down:'<path d="m6 9 6 6 6-6"/>',undo:'<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',minus:'<path d="M5 12h14"/>'}
const I=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`
const esc=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
const B=(t,c,go,ic='')=>`<button class="b ${c}" ${go?`data-go="${go}"`:''}>${ic?I(ic):''}${t}</button>`
// ---- sample data (invented) ----
const E0={name:'Mara Lindqvist',addr:'mara@northfield-tents.example',subject:'Marquee for Saturday 9 May: can you hold it?',body:`Hi Mara,

Thank you for the quote. We would like the 6 x 12 m marquee for our open day on Saturday 9 May, at £340 with setup.

Could you hold the date until Friday? We will pay the £80 deposit once the committee has signed off.

The gate on Orchard Lane is 2.4 m wide. Is that enough for your van?

Best wishes,
Fernhill Community Garden`}
const EDIT={...E0,body:E0.body.replace('until Friday','until Monday').replace('Best wishes','Many thanks')}
const NEW={...E0,addr:'bookings@northfield-tents.example',name:'Northfield bookings',body:E0.body.replace('£80','£120')}
const LONG={name:'Open day helpers',addr:'helpers@fernhill-garden.example · 23 people',subject:'Open day on 9 May: your slot and what to bring',body:`Hello everyone,

Thank you for offering to help at the open day on Saturday 9 May. We expect about 60 visitors between 11:00 and 16:00. Here is the plan.

Before we open
- 08:30  The marquee arrives. Four people to guide the van in from Orchard Lane.
- 09:30  Tables, signs and the seed swap stand.
- 10:30  Everyone meets at the shed for ten minutes.

While we are open
- Welcome table: two people, one hour each.
- Seed swap: one person who knows the labels.
- Children's planting corner: two people at all times.
- Tea and cake: three people. Please wash your hands often.

After we close
- 16:00  Pack the stalls.
- 17:00  The marquee is collected. Four people again, please.

What to bring
- Gloves and shoes you do not mind getting muddy.
- A cup, so that we use fewer paper ones.
- A cake, if you like to bake. Please list the ingredients.

If it rains, we move the planting corner into the marquee and carry on. If there is a wind warning, we will write to you by 18:00 on Friday.

Reply to this email if you cannot make your slot, and we will find someone to swap.

See you there,
Fernhill Community Garden`}
const C0={name:'Jonas Weir',app:'Slack',body:`Hi Jonas, could you bring the two folding tables on Saturday 9 May? We need them at the shed by 09:30. If your car is full, I can collect them on Friday evening.`}
let mine={...EDIT}
// ---- word diff ----
function diff(a,b){a=a.split(/(\s+)/);b=b.split(/(\s+)/);const L=a.map(()=>[]).concat([[]]);for(let i=a.length;i>=0;i--)for(let j=b.length;j>=0;j--)(L[i]??=[])[j]=i==a.length||j==b.length?0:a[i]==b[j]?1+L[i+1][j+1]:Math.max(L[i+1][j],L[i][j+1]);let i=0,j=0,o='';while(i<a.length||j<b.length){if(i<a.length&&j<b.length&&a[i]==b[j]){o+=esc(a[i]);i++;j++}else if(i<a.length&&(j>=b.length||L[i+1][j]>=L[i][j+1])){o+=`<del>${esc(a[i++])}</del>`}else o+=`<ins>${esc(b[j++])}</ins>`}return o.replace(/<\/del><ins>/g,'</del> <ins>')}
// ---- WorkInProgress ----
const W=[['Comparing marquee hire quotes','Three quotes are in. I will name the cheapest that fits 60 people.','12 min','of about 30'],['Building the helper sign-up page','Adding the time slots, then I will try it on a phone.','4 min','of about 20'],['Checking the public insurance','Reading the policy for events with a marquee.','1 min','']]
const arc='<svg class="arc" viewBox="0 0 18 18" aria-hidden="true"><circle class="t" cx="9" cy="9" r="7"/><circle class="h" cx="9" cy="9" r="7"/></svg>'
function wip(n,st='run',from=0){const stop=st!='run',s=n>1
 const head=!stop?`<header>In progress${s?` <span class="num">· ${n}</span>`:''}<span class="r">Nothing for you to do</span></header>`:
 `<div class="halt" role="status">${I('tri')}<div><strong>May have stopped</strong>${st=='ended'?'The session ended at 16:05.':'No word from the agent since 15:31.'}</div>${st=='quiet'?B('Nudge','o','wip-nudged'):st=='nudged'?'<button class="b o" disabled>Nudged 16:42</button>':B('Hand to a session','o')}</div>`
 return `<section class="wip ${stop?'stop':''}" aria-label="In progress">${head}<ul>${W.slice(from,from+n).map(([t,l,d,e],i)=>`<li>${arc}<div><b>${t}</b><p>${l}</p></div><time class="num">${stop?`<small>started</small>${['15:19','15:27','15:30'][i]}`:`${d}${e?`<small>${e}</small>`:''}`}</time></li>`).join('')}</ul></section>`}
const result=`<section class="res"><div class="m"><span class="badge">Updated</span>16:42 · Show changes</div><h2>Marquee: Northfield is the best fit</h2><p>It is the cheapest that holds 60 people, and setup is included.</p><table><tr><td>Northfield, 6 x 12 m</td><td class="num">£340</td></tr><tr><td>Bright Canvas, 6 x 12 m</td><td class="num">£410</td></tr><tr><td>Hill &amp; Dale, 6 x 9 m</td><td class="num">£325, holds 45</td></tr></table></section>`
// ---- Message ----
const to=(m,chat,old)=>`<div class="to"><span>To</span><div>${old&&old.addr!=m.addr?`<del>${old.name} ${old.addr}</del><br><ins>${m.name} ${m.addr}</ins>`:`<strong>${m.name}</strong> <em>${chat?'on '+m.app:m.addr}</em>`}</div></div>`
const subj=(m,old)=>`<div class="to"><span>Subject</span><div class="subj">${old?diff(old.subject,m.subject):esc(m.subject)}</div></div>`
const whoA=c=>`<p class="who">${I('bot')}<span>If you approve, the agent sends exactly this ${c?'message':'email'}, to this ${c?'person':'address'}.</span></p>`
const whoY=c=>`<p class="who">${I('user')}<span>The agent cannot send this. You send it from ${c?'Slack':'your mail app'}.</span></p>`
const four=(e,p='Approve',go='approved')=>`<div class="acts four">${B('Skip','g',e+'-skipped')}<span class="sp"></span>${B('Reject','o',e+'-reject')}${B('Edit','o',e+'-editing')}${B(p,'p',e+'-'+go)}</div>`
const card=(chat,label,inner,right='')=>`<section class="msg"><div class="kind">${I(chat?'chat':'mail')}${label}${right?`<span class="r">${right}</span>`:''}</div>${inner}</section>`
const mailBody=(m,old,clip)=>`<div class="body ${clip?'clip':''}">${old?diff(old.body,m.body):esc(m.body)}</div>`
const email=(m,o={})=>to(m,0,o.old)+subj(m,o.old)+mailBody(m,o.old,o.clip)
const chat=m=>to(m,1)+`<div class="bub">${esc(m.body)}</div>`
const staged=(e,a,b,yes=1)=>`<div class="stg"><span class="chk ${yes?'':'no'}">${I(yes?'check':'x')}</span><div><strong>${a}</strong><span class="mut">${b}</span></div>${B('Undo','o',e+'-waiting')}</div>`
const row=(c,ic,a,b,act='Show')=>`<section class="row"><span class="chk ${c}">${I(ic)}</span><div><strong>${a}</strong><p>${b}</p></div>${act?`<button class="lk">${act}</button>`:''}</section>`
const sentCard=(h,line,chat)=>`<section class="sent"><div class="h">${h?`<span class="hold num"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="14" stroke-opacity=".2"/><circle cx="18" cy="18" r="14" stroke-linecap="round" stroke-dasharray="88" stroke-dashoffset="${88*(1-h/5)}"/></svg>${h}</span><h3>Sending… <span class="mut">Undo for ${h} s.</span></h3>`:`<span class="glyph">${I('up')}</span><h3>Sent. <span class="mut">With the agent.</span></h3>`}</div><dl><dt>${chat?'Chat':'Email'}</dt><dd>${line}</dd></dl><div class="f">${h?`<span>1 approval. Nothing goes to the agent until the ring runs out.</span>${B('Undo','o',edited?'email-approved-edited':'email-approved','undo')}`:'<span>Delivered to the session at 16:42 · no reply yet</span>'}</div></section>`
const dock=(k,snack='')=>`<div class="dock">${snack}<div class="cmp"><p>Reply to the agent…</p><div class="tools">${I('img')}${I('mic')}<span class="sp"></span>${k=='answer'?`<button class="b a">Answer <span class="cnt">1</span>${I('down')}</button>`:k=='next'?B('Next: Path repairs','a'):`<button class="b p" data-go="${k.go||''}">${k.t}${I('up')}</button>`}</div></div></div>`
const sendA=dock({t:'Send 1 approval',go:'email-sending'})
const yours=(c,opened)=>opened?`<div class="stg"><div><strong>Did you send it?</strong><span class="mut">The agent waits for this before it goes on.</span></div></div><div class="acts two">${B(c?'Open again':'Open again','o','','out')}${B('Copy','o','','copy')}<span class="sp"></span>${B('Mark as sent','p','email-marked')}</div>`:
 whoY(c)+`<div class="acts four">${B('Skip','g')}<span class="sp"></span>${B('Reject','o')}${B('Edit','o')}${B(c?'Copy and open Slack':'Open in Mail','p',c?'chat-opened':'email-opened','out')}</div><div class="rest" style="margin-top:14px"><button class="lk" style="font-size:14px;font-weight:500">Copy the text</button></div>`
const head=(st,c)=>`<div class="top">${I('back')}Workstreams<span class="dot30"></span></div><div><h1>Garden open day</h1><span class="pill" style="--c:${c||'var(--agent)'}">${st}</span><p class="lede">Marquee chosen. The booking email is ready.</p></div>`
const note=`<div class="note"><label class="sr" for="n">What should change?</label><textarea id="n" placeholder="What should change? (optional)">Ask for the smaller one too, 6 x 9 m.</textarea><div class="tools">${I('mic')}<span class="sp"></span>${B('Cancel','g','email-waiting')}${B('Reject with note','p','email-rejected')}</div></div>`
const S={
'page':()=>head('Waiting on you')+wip(2,'run',1)+`<div><h2>Marquee</h2><p>Northfield is the cheapest that holds 60 people. This asks them to hold the date.</p></div>`+card(0,'Email to approve',email(E0)+whoA()+four('email'))+dock('answer'),
'wip-one':()=>wip(1),'wip-many':()=>wip(3),'wip-quiet':()=>wip(2,'quiet'),'wip-nudged':()=>wip(2,'nudged'),'wip-ended':()=>wip(2,'ended'),'wip-result':()=>result+wip(1,'run',1).replace('4 min','9 min'),
'email-waiting':()=>card(0,'Email to approve',email(E0)+whoA()+four('email'))+dock('answer'),
'email-editing':()=>card(0,'Editing the email',`<div class="ed"><label for="t">To</label><input class="fld" id="t" data-k="addr" value="${esc(mine.addr)}"><label for="s">Subject</label><textarea class="fld" id="s" data-k="subject" rows="1">${esc(mine.subject)}</textarea></div><textarea class="fld" aria-label="Email text" data-k="body" rows="12">${esc(mine.body)}</textarea><div class="acts two"><button class="b g" data-reset data-go="email-waiting">Discard edits</button><span class="sp"></span>${B('Done','o','email-edited')}${B('Approve with edits','p','email-approved-edited')}</div>`)+dock('answer'),
'email-edited':()=>card(0,'Email to approve',email(mine,{old:E0})+whoA()+four('email','Approve with edits','approved-edited'),'<span class="tag">Edited by you</span>')+dock('answer'),
'email-approved':()=>card(0,'Email approved',email(E0)+staged('email','Approved as written','Press Send to tell the agent.'))+sendA,
'email-approved-edited':()=>card(0,'Email approved',email(mine)+staged('email','Approved with your edits','Press Send to tell the agent.').replace('email-waiting','email-edited'),'<span class="tag">Edited by you</span>')+sendA,
'email-sending':()=>sentCard(hold,`Approved${edited?' with your edits':''}, to ${(edited?mine:E0).addr}: ${esc((edited?mine:E0).subject)}`)+dock('next'),
'email-agent':()=>sentCard(0,`Approved${edited?' with your edits':''}, to ${(edited?mine:E0).addr}: ${esc((edited?mine:E0).subject)}`)+dock('next'),
'email-sent':()=>row('ok','check','Email sent to Mara Lindqvist',`${E0.subject}<br>You approved it at 16:42. The agent sent it at 16:43.`),
'email-marked':()=>row('ok','check','You sent this email',`To Mara Lindqvist: ${E0.subject}<br>Marked as sent at 16:44.`),
'email-reject':()=>card(0,'Email to approve',email(E0)+note)+dock('answer'),
'email-rejected':()=>card(0,'Email rejected',email(E0)+staged('email','Rejected. It will not be sent.','“Ask for the smaller one too, 6 x 9 m.”',0))+dock({t:'Send 1 rejection'}),
'email-skipped':()=>card(0,'Email skipped',email(E0)+staged('email','Skipped. It will not be sent.','No new draft either.',0).replace(P.x,P.minus))+dock({t:'Send 1 skip'}),
'email-changed':()=>card(0,'Email to approve again',`<div class="warn">${I('tri')}<div><strong>The agent changed this after you approved it</strong>Your 16:42 approval no longer counts. Changes are marked.</div></div>`+email(NEW,{old:E0})+whoA()+four('email','Approve new version')+`<div class="rest" style="margin-top:14px"><button class="lk" style="font-size:14px;font-weight:500" data-go="email-approved">Use the version I approved</button></div>`)+dock('answer'),
'email-long':()=>card(0,'Email to approve',email(LONG,{clip:1})+whoA()+four('email','Read it all','long').replace('email-long','email-long-open')),
'email-long-open':()=>card(0,'Email to approve',email(LONG)+whoA()+four('email')),
'email-yours':()=>card(0,'Email for you to send',email(E0)+yours(0)),
'email-opened':()=>card(0,'Email for you to send',email(E0)+yours(0,1)),
'chat-waiting':()=>card(1,'Slack message to approve',chat(C0)+whoA(1)+four('chat')),
'chat-approved':()=>card(1,'Slack message approved',chat(C0)+staged('chat','Approved as written','Press Send to tell the agent.'))+sendA,
'chat-yours':()=>card(1,'Slack message for you to send',chat(C0)+yours(1)),
'chat-opened':()=>card(1,'Slack message for you to send',chat(C0)+yours(1,1)),
'settled':()=>row('ok','check','Slack message sent to Jonas Weir','You approved it at 16:42. The agent sent it at 16:43.')+row('no','x','Email to Mara Lindqvist rejected','“Ask for the smaller one too, 6 x 9 m.”')+row('no','minus','Email to Open day helpers skipped','Not sent.'),
'b-hold':()=>row('','check','Email to Mara Lindqvist approved',`${E0.subject}<br>Goes to the agent when the time runs out.`)+dock('next',`<div class="snack">${I('check')}Approved. Undo for 4 s ${B('Undo','','email-waiting')}</div>`)}
let hold=4,cur,timer,edited=false
function go(s){if(!S[s])return;cur=s;if(s=='email-approved-edited')edited=true;if(s=='email-approved'||s=='email-waiting')edited=false;clearInterval(timer);const c=document.querySelector('.col');c.innerHTML=S[s]();if(demo&&s=='email-sending'){hold=5;c.innerHTML=S[s]();timer=setInterval(()=>{hold--;hold?c.innerHTML=S[s]():go('email-agent')},1000)}if(demo&&s=='email-agent')timer=setTimeout(()=>go('email-sent'),2500)}
const q=new URLSearchParams(location.search),demo=q.has('demo')
addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;if('reset' in b.dataset)mine={...E0};go(b.dataset.go)})
addEventListener('input',e=>{const k=e.target.dataset.k;if(k)mine[k]=e.target.value})
if(demo)mine={...E0};go(q.get('s')||'page')
