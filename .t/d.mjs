import { chromium, devices } from "playwright"; import http from "node:http"; import fs from "node:fs"; import A from "node:assert/strict";
const srv=http.createServer((q,r)=>{const f=q.url.split("?")[0].slice(1);if(!/^[abp]\.html$/.test(f)){r.writeHead(404);return r.end()}r.writeHead(200,{"content-type":"text/html"});r.end(fs.readFileSync(f))}).listen(4100);
const MOD={app:`export const getApps=()=>[];export const initializeApp=()=>({})`,
auth:`export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{window.__auth=cb;setTimeout(()=>cb({uid:"u1"}),50)};export const signOut=async()=>{window.__saiu=1;window.__auth(null)};export const signInWithPopup=async()=>{};export class GoogleAuthProvider{}`,
database:`const le=()=>JSON.parse(localStorage.__remoto||"{}");let conn,val,espera=[];window.__net??=true;
const aplica=(v)=>{const t=le();for(const[k,x]of Object.entries(v)){const p=k.split("/"),c=p.pop();let n=t;for(const q of p)n=n[q]??={};if(x===null)delete n[c];else n[c]=x}localStorage.__remoto=JSON.stringify(t);(window.__envios??=[]).push(v)};
window.__rede=(on)=>{window.__net=on;conn?.({val:()=>on});if(on){for(const f of espera)f();espera=[];val?.({val:()=>le()})}};
export const getDatabase=()=>({});export const ref=(b,p)=>p;
export const onValue=(p,cb)=>{if(p===".info/connected"){conn=cb;setTimeout(()=>cb({val:()=>window.__net}),80)}else{val=cb;if(window.__net)setTimeout(()=>cb({val:()=>le()}),120)}return()=>{}};
export const update=(p,v)=>new Promise((ok,no)=>{const f=()=>{if(window.__falha)return no(new Error("x"));aplica(v);ok()};window.__net?setTimeout(f,60):espera.push(f)})`};
const br=await chromium.launch(); let falhas=0;
const caso=async(n,f)=>{try{await f();console.log("ok",n)}catch(e){falhas++;console.log("FALHOU",n,String(e.stack).split("\n").slice(0,6).join("\n"))}};
const erros=[];
const dia=(n=0)=>{const d=new Date(Date.now()+n*864e5);return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bahia"}).format(d)};
const base=()=>{const r={habitos:{ler:{nome:"📚 Ler 20 min",meta:5,ordem:1},esporte:{nome:"🏊 Esporte",meta:3,ordem:2},curso:{nome:"💻 Curso da Coders",meta:5,ordem:3}},feitos:{["ler|"+dia(-1)]:true},tarefas:{[dia()]:{t1:{texto:"tarefa um",feita:false,ordem:1}}},leituras:{l1:{titulo:"Livro",autor:"",mes:"2027-01",pontos:1,lido:false,ordem:1}},versao:1};return r};
async function abre(f,{w=412,remoto=base(),links=false}={}){
  if(links)remoto.links={k1:{nome:"Notas",url:"https://example.com/x",ordem:1}};
  const ctx=await br.newContext({...devices["Pixel 7"],viewport:{width:w,height:800},locale:"pt-BR",timezoneId:"America/Bahia",serviceWorkers:"block"});
  await ctx.route(/gstatic\.com/,r=>r.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:MOD[/firebase-(\w+)\.js/.exec(r.request().url())[1]]}));
  const p=await ctx.newPage();p.on("pageerror",e=>erros.push(f+": "+e.message));p.on("dialog",d=>d.accept());
  await p.addInitScript(r=>{localStorage.__remoto??=r},JSON.stringify(remoto));
  if(f!=="p")await p.addInitScript(()=>{localStorage["habitos2027-conta"]??="u1";localStorage["habitos2027"]??='{"habitos":[],"feitos":{}}'});
  await p.goto(`http://localhost:4100/${f}.html`);await p.waitForTimeout(500);
  p.cdp=await ctx.newCDPSession(p);return p}
const dedo=async(p,x1,y1,x2,y2,via)=>{const s=(type,x,y)=>p.cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x===undefined?[]:[{x,y}]});await s("touchStart",x1,y1);const pts=[...(via||[]),[x2,y2]];let[a,b]=[x1,y1];for(const[c,d]of pts){for(let i=1;i<=8;i++){await s("touchMove",a+(c-a)*i/8,b+(d-b)*i/8);await p.waitForTimeout(12)}[a,b]=[c,d]}await s("touchEnd");await p.waitForTimeout(350)};
const aba=(p)=>p.locator(".abas [aria-current]").textContent();
const rem=(p)=>p.evaluate(()=>JSON.parse(localStorage.__remoto));
const loc=(p)=>p.evaluate(()=>JSON.parse(localStorage["habitos2027"]));
const topo=async(p)=>[await p.locator("#antena").isVisible(),await p.locator("#pendente").textContent()];
const hab=(p,t)=>p.locator("#habitos-dia .marcar",{hasText:t});

await Promise.all([["normal",null,350],["espera",null,1500],["auto","auto",350],["pan-y","pan-y",350],["vertical",null,350,1],["vertical-main","auto",350,1],["pequeno-horizontal",null,350,2]].map(async([n,ta,ms,tipo])=>{const p=await abre("b");if(ta)await p.addStyleTag({content:`html{touch-action:${ta}!important}`});
 await p.evaluate(()=>{window.__ev=[];for(const t of["touchstart","touchend","touchcancel","click","scroll"])document.addEventListener(t,e=>__ev.push(t),true)});
 const b=await hab(p,"Ler").boundingBox();const y=b.y+b.height/2;
 if(tipo===1){await p.setViewportSize({width:412,height:420});await dedo(p,200,350,203,250);await dedo(p,200,150,203,390)}else if(tipo===2)await dedo(p,250,y,215,y);else{await dedo(p,300,y,120,y);await dedo(p,120,y,300,y)}
 await p.waitForTimeout(ms-350);await p.evaluate(()=>__ev.push("--"));await hab(p,"Ler").tap();await p.waitForTimeout(400);console.log(n,JSON.stringify(await p.evaluate(()=>__ev)))}));
console.log("erros de página:",JSON.stringify(erros));console.log(falhas?`FALHAS: ${falhas}`:"TUDO OK");process.exit(0);
