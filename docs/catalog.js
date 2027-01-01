const CATALOG_PUBLIC_KEY="Fn4T6waie/dbjESh66D48GmG8AtQ+6E+OnypIa74+0k=";
(()=>{"use strict";
const raw="https://raw.githubusercontent.com/KhaloShow/KS-Game-Translator/main/",art="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/";
const b64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const validID=s=>typeof s==="string"&&/^[1-9][0-9]{0,9}$/.test(s)&&Number(s)<=4294967295;
const validVersion=s=>typeof s==="string"&&/^[0-9][A-Za-z0-9._-]{0,31}$/.test(s)&&!s.includes("..");
const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value;if(cls)n.className=cls;return n;};
function valid(g,individual){
 if(!g||!validID(g.id)||!validVersion(g.version)||typeof g.name!=="string"||!g.name.trim()||Array.from(g.name).length>160||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(g.name)||!Number.isSafeInteger(g.size)||g.size<=0||g.size>128*1024*1024||!(/^[a-f0-9]{64}$/).test(g.sha256||""))return false;
 if(g.image&&g.image!==art+g.id+"/library_600x900.jpg")return false;
 if(individual){
 const fields=["schema","id","name","version","size","sha256","url","status","image","adapter"];
 const owner=g.status==="ready-for-owner-upload";
 if(owner)fields.push("activation","file");
 if(Object.keys(g).length!==fields.length||fields.some(k=>!Object.hasOwn(g,k)))return false;
 return g.schema===1&&g.id==="238320"&&g.adapter==="outlast-ue3-v1"&&g.size<=90*1024*1024&&
 (owner?g.activation==="trusted-owner-upload"&&g.file==="KSOutlast-v"+g.version+".kspack"&&g.url==="":g.status==="published"&&g.url===raw+"packages/"+g.id+".kspack");
 }
 return g.status==="private-test"&&g.url==="";
}
async function verify(e,key){
 if(!e||typeof e.payload!=="string"||typeof e.signature!=="string"||e.payload.length>2800000)throw Error("bad envelope");
 const p=b64(e.payload);
 if(!await crypto.subtle.verify("Ed25519",key,b64(e.signature),p))throw Error("bad signature");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(p));
}
async function get(url){
 const r=await fetch(url,{credentials:"omit",cache:"no-cache",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error("unavailable");
 const body=await r.text();if(body.length>2*1024*1024)throw Error("catalog too large");
 return JSON.parse(body);
}
function card(g){
 const publicPack=g.status==="published",item=document.createElement("article");item.className="game";
 const visual=document.createElement("div");visual.className="game-art";visual.append(text("span","", "game-rings"),text("span","🎮"),text("i",publicPack?"متاح":"اختبار خاص"));
 if(g.image){
  const img=document.createElement("img");img.className="catalog-cover";img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.addEventListener("error",()=>img.remove(),{once:true});img.src=g.image;visual.append(img);
 }
 const content=document.createElement("div");content.className="game-content";
 const status=text("span","", "status");status.append(document.createElement("span"),document.createTextNode(publicPack?" حزمة تعريب منشورة":" اختبار محلي خاص"));
 const h=text("h3",g.name);h.dir="auto";const p=text("p",publicPack?"النسخة "+g.version+" متاحة داخل أداة KS.":"اختُبرت محليًا، والحزمة لم تُنشر بعد.");
 content.append(status,h,p,text("span",publicPack?"افتح مكتبة KS لتثبيت الحزمة المتوافقة":"حزمة التعريب غير متاحة للتنزيل الآن","locked"));item.append(visual,content);return item;
}
async function run(){
 if(!crypto.subtle||location.protocol!=="https:"&&location.hostname!=="localhost")return;
 try{
  const key=await crypto.subtle.importKey("raw",b64(CATALOG_PUBLIC_KEY),{name:"Ed25519"},false,["verify"]);
  const legacy=await verify(await get(raw+"catalog.json"),key);
  if(legacy.schema!==1||!Array.isArray(legacy.games)||legacy.games.length>500||legacy.games.some(g=>!valid(g,false)))throw Error("bad legacy data");
  const map=new Map(legacy.games.map(g=>[g.id,g]));if(map.size!==legacy.games.length)throw Error("duplicate ID");
  try{
   const ix=await get(raw+"packages/index.json");if(ix.schema!==1||!Array.isArray(ix.records)||ix.records.length>500)throw Error("bad index");
   const verified=await Promise.all(ix.records.map(e=>verify(e,key)));
   const seen=new Set();for(const g of verified){if(!valid(g,true)||seen.has(g.id))throw Error("bad record");seen.add(g.id);}
   for(const g of verified){const active=g.status==="ready-for-owner-upload"?{...g,status:"published",url:raw+"packages/"+g.file}:g;map.set(g.id,active);}
  }catch{} // Missing/invalid index: preserve verified private catalog.
  const games=[...map.values()],published=games.filter(g=>g.status==="published").length,summary=document.getElementById("catalog-summary"),grid=document.getElementById("game-catalog");
  const count=(n,label)=>{const el=document.createElement("span");el.append(text("strong",String(n)),document.createTextNode(" "+label));return el;};
  summary.replaceChildren(count(games.length-published,"لعبة قيد التطوير"),count(published,"حزمة متاحة للتنزيل العام"));
  grid.replaceChildren(...games.map(card));
 }catch{} // Offline/unsupported Ed25519: retain honest static private fallback.
}
run();window.addEventListener("pageshow",e=>{if(e.persisted)run()});
})();