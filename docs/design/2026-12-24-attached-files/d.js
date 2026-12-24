// Direction D: file rows in the page, and a reader over everything. Shares icons and content with app.js.
const big=I('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>')
const $=(q,r=document)=>r.querySelector(q),esc=(t)=>t.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[c])
const page=$("#page"),full=$("#full"),over=$("#over"),app=$("#app")
const D={
 plan:{...F[0],md:1,un:1,sub:"Plan, 1 change since you read it"},
 format:{...F[1],md:1,gone:1,sub:"Deleted 14:20, last copy kept"},
 battery:{...F[2],md:1,sub:"Finding, yesterday"},
 code:{...F[3],sub:"Code, 11:20"},
 csv:{id:"csv",k:"other",t:"region-list.csv",p:"data/region-list.csv",w:"Tuesday",sub:"Text, Tuesday"},
 shot:{id:"shot",k:"other",t:"download-screen.png",p:"docs/images/download-screen.png",w:"13:10",sub:"Picture, 13:10"}}
const ORDER=Object.keys(D)
bodies.csv=()=>`<div class="code">${["region,walks,size_mb","North Ridge,42,48","Elder Valley,57,61","Coast Path,31,39"].map((l,n)=>`<div><i>${n+1}</i><span>${l}</span></div>`).join("")}</div>`
bodies.shot=()=>`<svg class="pic" viewBox="0 0 340 420" style="stroke:none" role="img" aria-label="Download screen with three regions"><rect width="340" height="420" fill="#fff"/><g fill="#1b1b1d" font-family="Hanken Grotesk"><text x="24" y="52" font-size="24" font-weight="600">Save for offline</text>${["North Ridge","Elder Valley","Coast Path"].map((t,n)=>`<text x="24" y="${110+n*74}" font-size="17">${t}</text><text x="24" y="${132+n*74}" font-size="13" fill="#6b6e76">${[48,61,39][n]} MB</text><rect x="236" y="${96+n*74}" width="80" height="34" rx="17" fill="${n?"#f4f4f5":"#dfeee6"}"/><text x="276" y="${118+n*74}" font-size="14" text-anchor="middle">${n?"Save":"Saved"}</text><path d="M24 ${150+n*74}h292" stroke="#e4e4e7"/>`).join("")}</g></svg>`

let id=null,diff=false,box=null,opener=null,resolved=false,sheet=false,snack=null,timer
let C=[{f:"plan",n:"8",sent:1,ms:[["You","Which phones?"],["Agent","One five years old and one three years old. Both run the oldest version we support."]]}]
const waiting=()=>C.filter(c=>!c.sent)
const count=(n)=>`${n} comment${n===1?"":"s"}`
const row2=(k)=>{const f=D[k];return `<button class="fw ${f.un?"un":""} ${f.gone?"gone":""}" data-file="${k}">${i[f.k]}<span class="g"><span class="t el">${f.t}</span><span class="s el">${f.sub}</span></span>${f.un?`<span class="badge">Updated</span>`:"<span></span>"}${big}</button>`}
const group=(...k)=>`<div class="rows">${k.map(row2).join("")}</div>`
const inl=(k)=>{const f=D[k],[a,...z]=f.t.split(" ");return `<a class="fi" href="#${k}" data-file="${k}"><span class="nw">${i[f.k]}${a}</span> ${z.join(" ")}${f.un?'<i role="img" aria-label="updated"></i>':""}</a>`}
const doc=()=>`<h1>Offline maps: first release</h1><p class="lede">Pick the zoom levels and regions that ship</p>
<h2>Where we are</h2><p>Walkers can save a region and use it with no signal. The packs build cleanly for three regions. Two steps are left, and the plan has their order.</p>${group("plan")}
${ask()}
<h2>What we checked</h2><p>A saved map lasts a full day on an old phone, as the ${inl("battery")} shows. The rest is here:</p>${group("format","code")}
<h2>Other files</h2>${group("csv","shot")}`
const foot=()=>{const n=waiting().length;return `<div class="dock"><div class="cmp">${n?`<button class="pn" data-step>${n} pending ${i.next}</button>`:""}<div class="ph">Reply to the agent…</div><div class="tl"><span class="ib">${i.pic}</span><span class="ib">${i.mic}</span><span class="g"></span>${n?`<button class="btn i" data-send>Send ${count(n)} ${i.up}</button>`:`<button class="btn c">Answer <b>3</b></button>`}</div></div></div>`}
function drawPage(){const top=$(".mid .scroll",page)?.scrollTop||0,desk=isDesk();S="page";app.className="";page.className=desk?"desk":"phone"
 page.innerHTML=side()+`<section class="mid">${desk?pbar():""}<div class="scroll">${desk?"":pbar()}<div class="doc">${doc()}</div></div>${foot()}</section>`+ctx()
 $(".mid .scroll",page).scrollTop=top}
function body(){S=id==="plan"?"changed":id;let h=bodies[id]();if(id==="plan"&&!D.plan.un)h=h.replace(/<\/ul><div class="cl">.*?<\/div><ul>/s,"").replace('class="ch"',"");if(id==="plan"&&!diff)h=h.replace(/<del>.*?<\/del> /,"").replace(/<\/?ins>/g,"").replace("Hide changes","Show changes");S="page"
 const f=D[id],el=document.createElement("div");el.innerHTML=h
 el.querySelectorAll(".cn").forEach(x=>x.remove());el.querySelectorAll("mark").forEach(x=>x.replaceWith(...x.childNodes));el.querySelectorAll(".pc").forEach(x=>{x.classList.remove("pc","sel");x.removeAttribute("data-pc")})
 el.querySelectorAll("a.fl").forEach(a=>{a.outerHTML=inl(a.dataset.open)})
 if(f.md&&!f.gone)[...el.querySelectorAll("p,h2,li,table")].forEach((x,n)=>{x.dataset.n=n;const c=C.filter(c=>c.f===id&&+c.n===n);if(!c.length)return
  c.forEach(c=>{if(!c.quote)return;for(const t of x.childNodes)if(t.nodeType===3&&t.data.includes(c.quote)){const m=document.createElement("mark"),a=t.splitText(t.data.indexOf(c.quote));a.splitText(c.quote.length);a.replaceWith(m);m.className="p";m.textContent=c.quote;break}});const p=c.some(c=>!c.sent),r=!p&&resolved&&c[0].ms;x.insertAdjacentHTML(x.matches("table")?"afterend":"beforeend",`<button class="cn ${p?"p":""}" data-thread="${n}" aria-label="${count(c.length)}">${r?I('<path d="m5 12 5 5 9-10"/>'):i.c}${c.reduce((s,c)=>s+(c.ms?.length||1),0)}</button>`)})
 return el.innerHTML}
function drawFull(){const f=D[id],top=$("#fs")?.scrollTop||0,n=waiting().length,ro=!f.md||f.gone
 full.innerHTML=`<div class="fb"><button class="ib" data-close aria-label="Close the file">${i.x}</button><span class="p g el">${f.t}</span><button class="ib" data-files aria-label="All files">${i.files}</button><button class="ib" aria-label="More">${i.more}</button></div>
<div id="fs" tabindex="-1"><div class="md doc"><h1>${f.t}</h1><div class="fm"><span>${K[f.k]}</span>${f.gone?"":`<span>Updated ${f.w}</span>`}${ro?"<span>Read only</span>":""}<code>${f.p}</code></div>${f.gone?`<div class="note">${i.info}<p><b>Deleted from the repo at 14:20.</b> This is the last copy, from yesterday at 16:45.</p></div>`:""}${body()}</div></div>
${f.md?`<nav id="outline" aria-label="In this file">${[...bodies[id]().matchAll(/<h2>(.*?)<\/h2>/g)].map((m,n)=>`<button class="toc ${n?"":"on"}" data-head="${n}">${m[1]}</button>`).join("")}</nav>`:""}
<div id="ft">${n&&!box?`<div><button class="btn q" data-step>${n} pending ${i.next}</button><button class="btn i" data-send>Send ${count(n)} ${i.up}</button></div>`:""}</div>`
 const fs=$("#fs");fs.scrollTop=top;const bar=()=>$(".fb",full).classList.toggle("on",fs.scrollTop>50);fs.onscroll=bar;bar();if(box)drawBox()}
function place(el,p){const m=$(".md",full).getBoundingClientRect(),w=isDesk()?380:m.width-20,left=isDesk()?Math.min(Math.max(0,p.left-m.left-14),m.width-w):10
 el.style.width=w+"px";el.style.left=left+"px";el.style.top=p.bottom-m.top+16+"px";el.style.setProperty("--ax",Math.max(18,Math.min(w-40,p.left-m.left-left+(p.w??40)))+"px")}
function drawBox(){const t=$(`[data-n="${box.n}"]`,full);if(!t)return;const el=document.createElement("div");el.className="pop";el.setAttribute("role","dialog");el.setAttribute("aria-label","Comment")
 const cs=C.filter(c=>c.f===id&&+c.n===+box.n);let r=t.getBoundingClientRect(),p={left:r.left,bottom:r.bottom}
 if(box.range){const q=box.range.getBoundingClientRect();p={left:q.left,bottom:q.bottom-6,w:Math.min(q.width/2-8,80)}}else t.classList.add("sel")
 if(box.mode==="pill"){el.classList.add("pill1");el.innerHTML=`<button class="btn" data-write>${i.c}Comment</button>`}
 else if(box.mode==="read")el.innerHTML=cs.map(c=>(c.ms||[["You",c.text]]).map(m=>`<div class="ms"><div class="bd"><b class="${m[0]==="Agent"?"ag":""}">${m[0]}</b>${c.sent?"":'<span class="tagp">Pending</span>'}</div>${c.quote?`<p class="qt">“${esc(c.quote)}”</p>`:""}${esc(m[1])}</div>`).join("")).join("")+`<div class="ac">${cs.some(c=>c.ms)?`<button class="btn q" data-resolve>${resolved?"Reopen":"Resolve"}</button><button class="btn q" data-write>Reply</button>`:`<button class="btn q" data-del>Delete</button>`}<span class="g"></span><button class="btn q" data-write>New comment</button></div>`
 else el.innerHTML=`${box.quote?`<p class="qt">“${esc(box.quote)}”</p>`:""}<textarea aria-label="Comment" placeholder="Comment on this…">${esc(box.text||"")}</textarea><div class="tl"><span class="ib">${i.pic}</span><span class="ib">${i.mic}</span><span class="g"></span><button class="btn q" data-cancel>Cancel</button><button class="btn i" data-add>Add comment</button></div>`
 $(".md",full).append(el);place(el,p);if(box.mode==="pill")el.style.width="auto"
 if(box.quote&&box.range&&window.Highlight){CSS.highlights.set("q",new Highlight(box.range))}
 const ta=$("textarea",el);if(ta){ta.oninput=()=>box.text=ta.value;ta.focus({preventScroll:true})}
 const fs=$("#fs"),b=el.getBoundingClientRect().bottom,lim=innerHeight-(P.has("kb")?300:20);if(b>lim)fs.scrollTop+=b-lim}
const clear=()=>{box=null;window.CSS?.highlights?.delete("q")}
function drawOver(){over.innerHTML=(sheet?`<div class="sheet" data-shut><div role="dialog" aria-label="Files"><div class="grab"></div><div class="hd"><span class="g">Files</span><button class="ib" data-shut aria-label="Close">${i.x}</button></div>${ORDER.map(k=>row2(k).replace(big,"")).join("")}</div></div>`:"")+(snack?`<div class="sn ${id?"":"hi"}" role="status"><div>${snack}<button data-undo>Undo</button></div></div>`:"")+(P.has("kb")&&box?.mode==="write"&&!isDesk()?(S="comment",kb()):"");S="page"}
function show(k){const was=id;id=k;clear();sheet=false;drawPage();full.hidden=!k;page.inert=!!k
 if(k){if(was!==k){full.innerHTML="";diff=false}drawFull();if(!was){full.classList.remove("in");void full.offsetWidth;full.classList.add("in")}$("#fs").focus({preventScroll:true})}
 else if(was){if(D[was].un){D[was].un=0;D[was].sub="Plan, 14:02";drawPage()}page.querySelectorAll(`[data-file="${opener||was}"]`)[0]?.focus({preventScroll:true})}
 drawOver()}
const go=(k)=>{if(id)history.replaceState(history.state,"","#"+k);else{opener=k;history.pushState({r:1},"","#"+k)}show(k)}
const close=()=>{if(history.state?.r)history.back();else{history.replaceState(null,"",location.pathname+location.search);show(null)}}
addEventListener("popstate",()=>show(D[location.hash.slice(1)]?location.hash.slice(1):null))
const redraw=()=>{drawPage();if(id)drawFull();drawOver()}
document.addEventListener("click",e=>{const q=(s)=>e.target.closest(s),b=(k)=>q(`[data-${k}]`);let t
 if(b("shut")){if(!q("[role=dialog]")||q("button.ib")){sheet=false;drawOver()}else if(t=b("file"))go(t.dataset.file);return}
 if(t=b("file")){e.preventDefault();return go(t.dataset.file)}
 if(b("close"))return close()
 if(b("files")){sheet=true;return drawOver()}
 if(b("undo")){C.forEach(c=>{if(c.just)c.sent=c.just=0});snack=null;return redraw()}
 if(b("send")){C.forEach(c=>{c.just=0;if(!c.sent)c.sent=c.just=1});snack="Sent "+count(C.filter(c=>c.just).length);clear();clearTimeout(timer);timer=setTimeout(()=>{snack=null;drawOver()},6000);return redraw()}
 if(b("step")){const w=waiting()[0];if(id!==w.f)go(w.f);box={n:w.n,mode:"read"};drawFull();return}
 if(t=b("opt")){opt=+t.dataset.opt;return drawPage()}
 if(!id)return
 if(t=b("head"))return $(`#fs h2:nth-of-type(${+t.dataset.head+1})`).scrollIntoView({behavior:"smooth"})
 if(b("write")){box={...box,mode:"write"};return drawFull2()}
 if(b("cancel")){clear();return drawFull()}
 if(b("add")){if(!box.text?.trim())return $("textarea",full).focus();C.push({f:id,n:box.n,quote:box.quote,text:box.text});clear();return redraw()}
 if(b("del")){C=C.filter(c=>c.sent||c.f!==id||+c.n!==+box.n);clear();return redraw()}
 if(b("resolve")){resolved=!resolved;clear();return drawFull()}
 if(t=b("thread")){box={n:t.dataset.thread,mode:"read"};return drawFull()}
 if(q(".pop"))return
 if(q(".cl button")){diff=!diff;return drawFull()}
 if(!getSelection().isCollapsed)return
 if(box?.mode==="write"&&box.text?.trim())return
 if(q("#fs")&&(t=b("n"))&&!box){box={n:t.dataset.n,mode:C.some(c=>c.f===id&&+c.n===+t.dataset.n)?"read":"write"};return drawFull()}
 if(box){clear();drawFull()}})
// Redraw only the popover, so a selected range stays alive.
function drawFull2(){$(".pop",full)?.remove();drawBox();getSelection().removeAllRanges();drawOver()}
document.addEventListener("pointerup",()=>setTimeout(()=>{const s=getSelection();if(!id||s.isCollapsed||box?.mode==="write")return;const r=s.getRangeAt(0),n=(r.startContainer.nodeType===3?r.startContainer.parentElement:r.startContainer).closest("[data-n]");if(!n||n.closest(".pop"))return;$(".pop",full)?.remove();box={n:n.dataset.n,mode:"pill",quote:s.toString().trim(),range:r.cloneRange()};drawBox()},10))
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;if(sheet){sheet=false;drawOver()}else if(box){if(box.text?.trim())return;clear();drawFull()}else if(id)close()})
let sz=size2();function size2(){return isDesk()+"/"+isWide()}addEventListener("resize",()=>{if(sz!==size2()){sz=size2();redraw()}})
show(D[location.hash.slice(1)]?location.hash.slice(1):null)
