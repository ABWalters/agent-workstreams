// Drawing the fences. Text stays text: only the line chart's line and Mermaid's drawings are SVG.
const mins=t=>{const[h,m]=t.split(":");return h*60+ +m}
const strip=s=>s.replace(/\*/g,"")
function timeline(src){
 let tracks=null;const rows=[]
 for(const raw of src.split("\n")){const l=raw.trim();if(!l)continue
  if(l[0]==="|"){tracks=l.slice(1).split("|").map(x=>x.trim());continue}
  const m=l.match(/^(\d{1,2}:\d\d)\s*(--|\|)?\s*(.*)$/)
  rows.push(m[2]==="--"?{t:m[1],all:m[3]}:{t:m[1],cells:tracks?m[3].split("|").map(x=>x.trim()):[m[3]]})}
 const n=tracks?tracks.length:1,gap=rows.map((r,i)=>i?mins(r.t)-mins(rows[i-1].t):0),sum=gap.reduce((a,b)=>a+b,0)
 const ends=Array.from({length:n},(_,k)=>rows.findLastIndex(r=>r.cells?.[k]))
 // A longer wait gets more room, within limits, so uneven times look uneven and a page stays short.
 const room=i=>i?Math.round(Math.min(92,14+gap[i]/sum*(tracks?60:110))):0
 const body=rows.map((r,i)=>{
  const wait=!tracks&&gap[i]>sum/2?`<span class="wait">${gap[i]} minutes</span>`:""
  if(r.all)return `<div class="all" style="--g:${room(i)}px">${ends.map((e,k)=>`<i class="${i<e?"on":""}" style="grid-column:${k+1}"></i>`).join("")}<p><span ${c()}><time>${r.t}</time> ${em(r.all)}</span></p></div>`
  return Array.from({length:n},(_,k)=>{const x=r.cells[k]||"",[what,out]=x.split(/\s*->\s*/),live=i<=ends[k]
   return `<div class="cell ${x?"has":""} ${live?"live":""} ${i===0?"first":""} ${i===ends[k]?"last":""} ${out?"ends":""} ${/^\*/.test(x)?"key":""}" style="--g:${room(i)}px">${wait}${x?`<div ${c("mo")}><time>${r.t}</time><p class="tx">${em(what)}</p></div>${out?`<p ${c("res")}>${em(out)}</p>`:""}`:""}</div>`}).join("")}).join("")
 return `<div class="tml ${tracks?"many":"one"}" style="--n:${n}">${tracks?tracks.map(t=>`<b class="tk">${em(t)}</b>`).join(""):""}${body}</div>`}
function chart(src,meta){
 const title=(meta.match(/title="([^"]*)"/)||[])[1]||"",rows=[];let goal=null
 for(const l of src.split("\n")){let m;if(m=l.match(/^-- (.*)/))rows.push({mark:m[1]});else if(m=l.match(/^goal (.*)/))goal=+m[1];else if(m=l.match(/^(\*?)(.*?)\*? ([\d.]+)\*?$/))rows.push({key:!!m[1],name:m[2],v:+m[3]})}
 const pts=rows.filter(r=>r.name),max=Math.max(goal||0,...pts.map(p=>p.v))
 const cap=`<h4 ${c("ct")}>${title}</h4>`
 const isLine=rows.some(r=>r.mark)||goal!==null
 if(!isLine)return `<div class="ch1">${cap}${pts.map(p=>`<div ${c("br "+(p.key?"key":""))}><span class="tx">${em(p.name)}</span><b>${p.v}</b><i style="--w:${p.v/max*100}%"></i></div>`).join("")}</div>`
 const W=innerWidth<860?358:560,H=212,T=34,B=28,R=14,L=14,x=i=>L+i/(pts.length-1)*(W-L-R),y=v=>T+(1-v/(max*1.04))*(H-T-B)
 const mk=rows.findIndex(r=>r.mark),mx=mk>0?(x(mk-1)+x(mk))/2:0,ki=pts.findIndex(p=>p.key)
 const low1=i=>goal!==null&&y(goal)<y(pts[i].v)&&y(goal)>y(pts[i].v)-34
 const label=(i,k="")=>`<text class="v ${k}" x="${x(i)}" y="${y(pts[i].v)+(low1(i)?28:-13)}" text-anchor="${i===0?"start":i===pts.length-1?"end":"middle"}" ${i===0?`dx="-6"`:i===pts.length-1?`dx="7"`:""}>${pts[i].v}</text>`
 return `<div ${c("ch2")}>${cap}<svg class="ln" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}: ${pts.map(p=>p.name+" "+p.v).join(", ")}">
 <line class="ax" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>${goal!==null?`<line class="gl" x1="0" x2="${W}" y1="${y(goal)}" y2="${y(goal)}"/><text class="q" x="0" y="${y(goal)-7}">Goal ${goal}</text>`:""}
 ${mk>0?`<line class="mk" x1="${mx}" x2="${mx}" y1="22" y2="${y(0)}"/><text class="mt" x="${mx}" y="14" text-anchor="middle">${rows[mk].mark}</text>`:""}
 <polyline class="pl" points="${pts.map((p,i)=>x(i)+","+y(p.v)).join(" ")}"/>
 ${pts.map((p,i)=>`<circle class="${i===ki?"k":""}" cx="${x(i)}" cy="${y(p.v)}" r="${i===ki?6:3.5}"/><text class="q" x="${x(i)}" y="${H-8}" text-anchor="middle">${p.name}</text>`).join("")}${label(0)}${ki>0?label(ki,"k"):""}</svg></div>`}
const draw1=(b,n)=>typeof b==="string"?(b.startsWith("## ")?`<h2 ${c()}>${b.slice(3)}</h2>`:`<p ${c("para")}>${b}</p>`)
 :b.gherkin?`<div class="req">${gk("column",b.gherkin)}</div>`
 :`<figure class="fig">${V==="mermaid"&&M[D]?`<div class="diagram now" data-c tabindex="0">${SVG[D+"-alt"]}</div>`:b.fence==="mermaid"?`<div ${c(V==="now"?"diagram now":"diagram fit")}>${SVG[D+(V==="now"?"-now":"-fit")]}</div>`:b.fence==="timeline"?timeline(b.src):chart(b.src,b.meta)}</figure>`
