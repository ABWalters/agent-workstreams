// Draws the board's Mermaid sources with the hub's own renderer. node draw.mjs <path to pele.js>
import{writeFileSync,readFileSync}from"fs";import vm from"vm"
const{render}=await import(process.argv[2]),dir=import.meta.dirname
const box=vm.createContext({module:{}});vm.runInContext(readFileSync(dir+"/source.js","utf8")+readFileSync(dir+"/pages.js","utf8"),box)
const{PAGES,M}=box.module.exports,out={},R=(s,o)=>{const r=render(s,{responsive:false,limit:20000,...o});return r}
for(const[k,p]of Object.entries(PAGES))for(const b of p.blocks)if(b.fence==="mermaid"){let r=R(b.src,{idPrefix:k+"n"});out[k+"-now"]=r.svg;console.log(k,"now",r.width);r=R(b.src,{maxWidth:358,padding:2,idPrefix:k+"f"});out[k+"-fit"]=r.svg;console.log(k,"fit",r.width)}
for(const[k,[,s]]of Object.entries(M)){const r=R(s,{maxWidth:332,idPrefix:k+"a"});out[k+"-alt"]=r.svg;console.log(k,"alt",r.width)}
writeFileSync(dir+"/diagrams.js","const SVG="+JSON.stringify(out))
