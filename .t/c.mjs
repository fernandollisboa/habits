import { chromium, devices } from "playwright"; import http from "node:http"; import fs from "node:fs"; import A from "node:assert/strict";
http.createServer((q,r)=>{r.writeHead(200,{"content-type":"text/html"});r.end(fs.readFileSync("p.html"))}).listen(4300);
const br=await chromium.launch();const err=[];
for(const [w,tema] of [[320,0],[360,0],[412,1],[360,2]]){const ctx=await br.newContext({...devices["Pixel 7"],viewport:{width:w,height:740},locale:"pt-BR",timezoneId:"America/Bahia"});const p=await ctx.newPage();p.on("pageerror",e=>err.push(e.message));await p.goto("http://localhost:4300/");await p.waitForTimeout(300);for(let i=0;i<tema;i++)await p.locator("#tema").tap();
 for(let n=0;n<5;n++){await p.locator(`[data-op="${n}"]`).tap();await p.waitForTimeout(600);if(w===360&&!tema&&n===1)await p.screenshot({path:"c-meio.png"});await p.waitForTimeout(1500);const b=await p.locator(".carimbo").boundingBox();A(b&&b.x>=0&&b.x+b.width<=w,`${w} ${n} ${JSON.stringify(b)}`);A(b.y>60&&b.y+b.height<740,`fora ${n} ${b.y}`);A(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.screenshot({path:`c-${w}-${tema}-${n}.png`,clip:{x:0,y:Math.max(0,b.y-110),width:w,height:Math.min(260,740-Math.max(0,b.y-110))}})}
 if(w===360&&!tema)await p.screenshot({path:"c-tela.png"})}
// montagem
const pg=await br.newPage({viewport:{width:1500,height:1150}});const im=(f)=>`<img src="data:image/png;base64,${fs.readFileSync(f).toString("base64")}" style="width:290px;margin:4px">`;let h="";for(const k of ["320-0","360-0","412-1","360-2"])h+="<div style='white-space:nowrap'>"+[0,1,2,3,4].map(n=>im(`c-${k}-${n}.png`)).join("")+"</div>";await pg.setContent("<body style='background:#888;margin:0'>"+h);await pg.waitForTimeout(300);await pg.screenshot({path:"c-todos.png"});
console.log("erros",err);console.log("TUDO OK");process.exit(0);
