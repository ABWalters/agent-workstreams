// The sign-in pages in DESIGN.md's tokens (docs/design/2026-12-25-sign-in).
export const STYLE = `
@font-face{font-family:"Newsreader";font-weight:200 800;font-display:swap;src:url(/fonts/serif.woff2) format("woff2")}
@font-face{font-family:"Hanken Grotesk";font-weight:100 900;font-display:swap;src:url(/fonts/sans.woff2) format("woff2")}
:root{--ink:oklch(.22 .008 70);--mut:#63666e;--bd:#e4e4e7;--bds:#d4d4d8;--pri:oklch(.21 .006 70);--onpri:oklch(.985 .003 85);--ag:oklch(.503 .192 272);--agsoft:oklch(.945 .022 268);--bad:oklch(.55 .16 27);--serif:"Newsreader",Georgia,serif;--sans:"Hanken Grotesk",system-ui,sans-serif}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:#fff;color:var(--ink);font:400 16px/1.5 var(--sans);-webkit-font-smoothing:antialiased;padding:22px 24px 32px}
h1,h2,p,ul{margin:0;padding:0}
button,input{font:inherit;color:inherit}button{cursor:pointer}
:focus-visible{outline:2px solid var(--ag);outline-offset:2px}
.brand{display:flex;align-items:center;gap:10px;font:600 15px/1 var(--sans)}
.brand i{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 28% 30%,#5db3f2,#4352cf 55%,#8b6cf0 90%)}
main{max-width:432px;margin:34px auto 0}
@media(min-width:700px){body{padding:26px 28px}main{padding-top:64px}}
h1{font:500 32px/1.14 var(--serif);letter-spacing:-.018em;text-wrap:balance}h1 em{font-style:normal;color:var(--mut)}
.form{margin-top:26px;display:grid;gap:14px}
label.f{display:grid;gap:7px;font-weight:500;font-size:14px}
label.f input{height:52px;width:100%;border:1px solid var(--bds);border-radius:12px;background:#fff;padding:0 16px;font-size:17px;font-weight:400}
label.f input:focus{outline:0;border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.b{min-height:52px;border-radius:999px;border:1px solid var(--pri);background:var(--pri);color:var(--onpri);font-weight:600;padding:0 24px;width:100%}
.b.o{background:#fff;color:var(--ink);border-color:var(--bds)}.b:disabled{opacity:.4;cursor:default}
.lk{border:0;background:none;padding:0;min-height:44px;font-weight:500;font-size:15px;text-decoration:underline;text-decoration-color:var(--bds);text-underline-offset:4px}
.lk:disabled{color:var(--mut);text-decoration:none;cursor:default}
.msg{font-size:15px;line-height:1.45;color:var(--mut)}.msg.bad{color:var(--bad)}.msg b{color:var(--ink);font-weight:600}
.row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.code{position:relative;height:64px}
.code ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;height:100%}
.code li{border:1px solid var(--bds);border-radius:12px;display:grid;place-items:center;font:500 32px/1 var(--serif);font-variant-numeric:lining-nums}
.code:focus-within li.on{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
.code.err li{border-color:var(--bad)}.code.old li{border-style:dashed;color:var(--mut)}
.code input{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:32px}
.who{display:flex;gap:14px;align-items:center;margin-top:20px;padding:14px 0;border-top:1px solid var(--bd);border-bottom:1px solid var(--bd);font-size:15px;line-height:1.4}
.who i{width:40px;height:40px;border-radius:12px;background:var(--agsoft);color:var(--ag);display:grid;place-items:center;flex:none;font:600 16px/1 ui-monospace,monospace;font-style:normal}
.who small{display:block;color:var(--mut);font-size:14px}.who b{font-weight:600}
h2{font:600 15px/1.35 var(--sans);margin:18px 0 6px}
li.can{list-style:none;display:grid;grid-template-columns:20px 1fr;gap:8px;font-size:15px;line-height:1.4;padding:4px 0}
.ends{margin-top:14px}
.act{display:flex;flex-direction:row-reverse;gap:10px;margin-top:20px}.act .b:not(.o){flex:1}.act .o{width:auto}
@media(min-width:700px){.act{flex-direction:row}.act .b{width:auto}.act .b:not(.o){flex:0 0 auto}.act .o{min-width:150px}}
`
