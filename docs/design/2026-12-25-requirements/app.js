const I=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`
const i={back:I('<path d="m15 18-6-6 6-6"/>'),more:I('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>'),pic:I('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m6 19 7-7 7 7"/>'),mic:I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),c:I('<path d="M5 4h14v12H10l-5 4z"/>')}
const isLong=D==="long"||D==="exlong",a=document.getElementById("app"),notes=new Map()
let cur=null
const more=`<button class="ib o" aria-label="More">${i.more}</button>`,place="Mug shop, order pages"
const doc=()=>`<h1>Cancelling an order</h1><p class="lede">How it will behave</p><p class="intro">${D==="exlong"?"This is the whole of it, from the customer’s side and the shop’s.":isLong?"This is the whole of it, from the customer’s side and the shop’s. Read the rules first, then open what you want to check.":"One case is easy to miss: packing can start while the customer still has the page open."}</p><div class="req">${X[D]()}</div><h2>Not part of this</h2><p>Changing the address, and cancelling only some of the items.</p>`
const dock=()=>`<div class="dock"><div class="cmp"><div class="ph">Reply to the agent…</div><div class="tl"><span class="ib">${i.pic}</span><span class="ib">${i.mic}</span><span class="g"></span><button class="btn i" data-send disabled>Send</button></div></div></div>`
const TH=[["Cancelling an order","#f08a6c"],["Gift wrap prices","#9b6cf0"],["Frost alert came late","#4fc3a1"],["Search finds sold-out mugs","#f0a86c"],["Photos load slowly at home","#6cb6f0"]]
const phone=()=>innerWidth<860
function draw(){if(phone()){a.className="phone";a.innerHTML=`<div class="mid"><div class="scroll"><div class="bar"><button class="back" aria-label="Back"><span class="ib">${i.back}</span></button><span class="g m el" style="font-size:15px">${place}</span>${more}</div><div class="doc">${doc()}</div></div>${dock()}</div>`}
 else{a.className="desk";a.innerHTML=`<section class="side"><div class="bar"><span class="orb"></span><b>Threads</b></div><div class="seg"><span>You 5</span><span>Agent 4</span></div>${TH.map(([t,o],k)=>`<div class="ws ${k?"":"on"}"><span class="orb" style="--o:${o}"></span><b class="el">${t}</b></div>`).join("")}</section><section class="mid"><div class="bar"><span class="s m g">${place}</span>${more}</div><div class="scroll"><div class="doc f">${doc()}</div></div>${dock()}</section><section class="ctx"><div class="bar"></div><div class="in"><h3>On this page</h3>${(isLong?parse(LONG).map(r=>r.title):[parse(SHORT)[0].title]).map((t,k)=>`<button class="toc" data-rule="${k}">${t}</button>`).join("")}</div></section>`}
 a.querySelector(".doc").style.position="relative"}
const close=()=>{a.querySelector(".pop")?.remove();cur?.classList.remove("sel");cur=null;const d=a.querySelector(".dock");if(d)d.style.visibility=""}
function open(el,text=notes.get(el)||""){close();cur=el;el.classList.add("sel");const d=a.querySelector(".doc"),p=document.createElement("div");p.className="pop"
 const q=(el.querySelector(".tx")||el).textContent.trim();p.innerHTML=`<p class="qt">${esc(q.length>60?q.slice(0,58)+"…":q)}</p><textarea aria-label="Comment" placeholder="What is wrong or missing?"></textarea><div class="tl"><span class="ib">${i.pic}</span><span class="ib">${i.mic}</span><span class="g"></span><button class="btn q" data-close>Cancel</button><button class="btn i" data-add>Add comment</button></div>`
 d.append(p);p.querySelector("textarea").value=text;const r=el.getBoundingClientRect(),o=d.getBoundingClientRect();p.style.cssText=`top:${r.bottom-o.top+18}px;`+(phone()?"left:8px;right:8px":`left:${Math.min(r.left-o.left-10,o.width-460)}px;width:440px`)
 if(phone())a.querySelector(".dock").style.visibility="hidden"}
function count(){const b=a.querySelector("[data-send]"),n=notes.size;b.disabled=!n;b.textContent=n?`Send ${n} comment${n>1?"s":""}`:"Send"}
function add(el,t){notes.set(el,t);if(!el.querySelector(".cn"))(el.querySelector(".tx")||el.lastElementChild?.matches("p,b,span")&&el.lastElementChild||el).insertAdjacentHTML("beforeend",`<span class="cn p">${i.c}1</span>`);count()}
document.addEventListener("click",e=>{const q=s=>e.target.closest(s)
 if(q("[data-add]")){const t=a.querySelector(".pop textarea").value.trim();if(t)add(cur,t);return close()}
 if(q("[data-close]"))return close()
 if(q(".pop"))return
 if(q("[data-all]")){const ds=[...a.querySelectorAll("details")],o=ds.some(d=>!d.open);ds.forEach(d=>d.open=o);q("[data-all]").textContent=o?"Close all":"Open all";return close()}
 if(q("[data-rule]"))return a.querySelectorAll("h3.pc")[q("[data-rule]").dataset.rule]?.scrollIntoView({behavior:"smooth",block:"center"})
 if(q("[data-send]")){notes.clear();a.querySelectorAll(".cn").forEach(x=>x.remove());return count()}
 if(q("[data-c]")){open(q("[data-c]"));return a.querySelector(".pop textarea").focus({preventScroll:true})}
 close()})
document.addEventListener("keydown",e=>{if(e.key==="Escape")close();if(e.key==="Enter"&&e.target.matches?.("[data-c]")){e.preventDefault();e.target.click()}})
draw()
if(S==="comment"){const el=a.querySelector(".st.but");open(el,"Say when it will arrive too, so she can plan the return.");el.scrollIntoView({block:"center"})}
let W=phone();addEventListener("resize",()=>{if(W!==phone()){W=phone();notes.clear();cur=null;draw()}})
