/* sync.js: local-first storage + Supabase sync for The Qadištu. Provides the same small "db" interface the app already uses. */
(()=>{
const C=window.QADISTU_CONFIG||{},qs=new URLSearchParams(location.search);
const MODE=qs.has("local")?"local":qs.has("staging")?"staging":"prod";
const NS=MODE==="prod"?"vault-":"vault-"+MODE+"-";window.QNS=NS;
const cfg=MODE==="staging"?C.staging:C.prod,ok=v=>v&&!/^YOUR_/.test(v);
const cloud=MODE!=="local"&&cfg&&ok(cfg.url)&&ok(cfg.anonKey)&&!!window.supabase;
const hashType=(location.hash.match(/[#&]type=(\w+)/)||[])[1];
let sb,vault=localStorage.getItem(NS+"vault_id"),st=cloud?"sync":"local",err="",since=null,busy=false;
const rows=new Map(),subs={},snap=c=>({docs:[...rows.values()].filter(r=>r.coll===c&&!r.deleted).map(r=>({id:r.id,data:()=>JSON.parse(JSON.stringify(r.data))}))});
const notify=c=>(subs[c]||[]).forEach(f=>f(snap(c)));
const idb=new Promise((ok,no)=>{const r=indexedDB.open("qadistu-"+MODE,1);r.onupgradeneeded=()=>r.result.createObjectStore("d",{keyPath:"k"});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(m,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction("d",m),q=f(t.objectStore("d"));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error)})};
const put=r=>tx("readwrite",s=>s.put(r)),del=k=>tx("readwrite",s=>s.delete(k));
const pill=document.createElement("div");pill.id="qs";pill.style.cssText="position:fixed;left:10px;bottom:10px;z-index:7;padding:5px 11px;border-radius:14px;font:12px system-ui;background:var(--card,#fff);color:var(--ink,#222);border:1px solid var(--line,#ccc);cursor:pointer;box-shadow:0 2px 8px #0003";
pill.onclick=()=>window.openData&&window.openData();
const dirtyN=()=>[...rows.values()].filter(r=>r.dirty).length;
const noCfg=!(cfg&&ok(cfg.url)&&ok(cfg.anonKey));
function show(){const n=dirtyN(),off=/fetch|network|load failed/i.test(err);
  pill.textContent=!cloud?(MODE==="local"?"🧪 Test mode: saved on this device only":noCfg?"💾 Cloud NOT connected: config.js has no URL/key (tap for the check)":!window.supabase?"💾 Cloud NOT connected: Supabase library didn't load (tap for the check)":"💾 Saved on this device"):
    st==="sync"?"⟳ Syncing…":st==="err"?(off?"⚠ Offline: "+n+" change"+(n==1?"":"s")+" safe on this device, will sync later":"⚠ Not connected: "+err.slice(0,90)+" (tap for the check)"):n?"⟳ "+n+" waiting to sync":"✓ Saved to cloud";
  pill.title=err;pill.style.borderColor=st==="err"||(!cloud&&MODE!=="local")?"#d9803a":""}
const setSt=s=>{st=s;show()};
async function save(coll,id,d,isDel){const k=coll+"/"+id,o=rows.get(k)||{k,coll,id,base:null};
  const r={...o,data:isDel?o.data:JSON.parse(JSON.stringify(d)),deleted:!!isDel,dirty:true};rows.set(k,r);await put(r);notify(coll);show();push()}
const db={collection:n=>({onSnapshot(cb){(subs[n]=subs[n]||[]).push(cb);setTimeout(()=>cb(snap(n)),0)},doc:id=>({set:d=>save(n,id,d,false),delete:()=>save(n,id,null,true)})})};
window.claude={use:async n=>n==="db"?db:null};
async function push(){if(!cloud||!vault||busy)return;busy=true;
  try{for(const r of [...rows.values()].filter(x=>x.dirty)){setSt("sync");
    const a={p_vault:vault,p_coll:r.coll,p_id:r.id,p_data:r.data,p_base:r.base,p_deleted:r.deleted,p_force:false};
    let {data:res,error}=await sb.rpc("vault_put",a);if(error)throw error;
    if(res.conflict){ // never silently lose either side: the other version is kept as a conflict copy inside the backups
      {const cf={k:"conflict/"+Date.now()+"/"+r.k,coll:"conflict",id:r.id,data:r.base===null?r.data:res.remote.data,base:null,dirty:false,deleted:false};rows.set(cf.k,cf);await put(cf)}
      if(r.base===null){const x=rows.get(r.k);x.base=res.remote.updated_at;x.data=res.remote.data;x.deleted=res.remote.deleted;x.dirty=false;await put(x);notify(r.coll);continue}
      ({data:res,error}=await sb.rpc("vault_put",{...a,p_base:res.remote.updated_at,p_force:true}));if(error)throw error}
    const n={...rows.get(r.k),base:res.updated_at};n.dirty=rows.get(r.k)!==r;rows.set(r.k,n);await put(n)}
    setSt("ok")}catch(e){err=e.message||String(e);setSt("err");setTimeout(push,15000)}busy=false}
async function pull(){if(!cloud||!vault)return;let q=sb.from("vault_docs").select("coll,id,data,updated_at,deleted_at").eq("vault_id",vault);if(since)q=q.gt("updated_at",since);
  const {data,error}=await q;if(error)throw error;
  for(const x of data){since=!since||x.updated_at>since?x.updated_at:since;const k=x.coll+"/"+x.id,o=rows.get(k);if(o&&(o.dirty||o.base===x.updated_at))continue; // never overwrite unsynced local changes
    const r={k,coll:x.coll,id:x.id,data:x.data,base:x.updated_at,deleted:!!x.deleted_at,dirty:false};rows.set(k,r);await put(r)}
  if(data.length)["creatures","gallery","settings"].forEach(notify)}
const newKey=()=>{const A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",b=crypto.getRandomValues(new Uint8Array(24));return[...b].map(x=>A[x%32]).join("").match(/.{4}/g).join("-")};
const mkSb=()=>sb=sb||window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,storageKey:NS+"auth"}});
async function ensureVault(){const m=await sb.from("vault_members").select("vault_id,added_at").order("added_at",{ascending:true});if(m.error)throw m.error;
  const ids=m.data.map(x=>x.vault_id);if(vault&&ids.includes(vault))return;
  let v=ids[0];
  if(!v){const key=newKey(),c=await sb.rpc("vault_create",{p_key:key});if(c.error)throw c.error;v=c.data;localStorage.setItem(NS+"recovery",key);setTimeout(()=>window.openData&&window.openData(true),800)}
  const had=!!vault||rows.size>0;vault=v;localStorage.setItem(NS+"vault_id",v);since=null;
  if(had)for(const r of rows.values())if(r.coll!=="conflict"){r.base=null;r.dirty=true;await put(r)} // this device's entries are added to that vault; clashes keep the cloud version and save a copy of yours
}
async function connect(){
  mkSb();sb.auth.onAuthStateChange(ev=>{if(ev==="PASSWORD_RECOVERY")window.dispatchEvent(new Event("qs-recovery"))});
  if(!(await sb.auth.getSession()).data.session){const r=await sb.auth.signInAnonymously();if(r.error)throw r.error}
  await ensureVault();await pull();await push();
  if(hashType==="signup"||hashType==="email_change")setTimeout(()=>window.toast&&toast("✓ Email confirmed. You can now log in on your other devices.",6000),500);
  setInterval(()=>pull().then(push).catch(e=>{err=e.message;setSt("err")}),20000);
  addEventListener("online",()=>pull().then(push).catch(()=>{}));document.addEventListener("visibilitychange",()=>{if(!document.hidden)pull().then(push).catch(()=>{})})}
addEventListener("beforeunload",e=>{if(dirtyN()){e.preventDefault();e.returnValue=""}});
(async()=>{for(const r of await tx("readonly",s=>s.getAll()))rows.set(r.k,r);
  if(!rows.size)try{ // one-time, non-destructive import of data saved by older versions in this browser (originals stay untouched)
    const old=JSON.parse(localStorage.getItem("vault")||"[]"),og=JSON.parse(localStorage.getItem("vault-gallery")||"[]");
    for(const c of old){const {id,...d}=c;rows.set("creatures/"+id,{k:"creatures/"+id,coll:"creatures",id,data:d,base:null,dirty:true,deleted:false});await put(rows.get("creatures/"+id))}
    for(const g of og){const {id,...d}=g;rows.set("gallery/"+id,{k:"gallery/"+id,coll:"gallery",id,data:d,base:null,dirty:true,deleted:false});await put(rows.get("gallery/"+id))}}catch(e){}
  document.body.appendChild(pill);show();["creatures","gallery","settings"].forEach(notify);
  if(cloud)connect().catch(e=>{err=e.message||String(e);setSt("err");setTimeout(()=>connect().catch(()=>{}),20000)})})();
async function diagnose(){const R=[],add=(l,o,d,fix)=>R.push({l,ok:!!o,d,fix});
  add("config.js has your Supabase URL and key",!noCfg,noCfg?"The URL or key is empty or still a placeholder":cfg.url,"Copy the new config.js from the zip into the repository root (next to index.html), then Commit and Push in GitHub Desktop.");
  add("Supabase library loaded",!!window.supabase,window.supabase?"OK":"Not loaded","A browser extension or network may block cdn.jsdelivr.net. Try another browser or switch the blocker off for this site.");
  if(noCfg||!window.supabase)return R;
  sb=sb||window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,storageKey:NS+"auth"}});
  try{const x=await fetch(cfg.url+"/auth/v1/health",{headers:{apikey:cfg.anonKey}});add("Supabase project reachable",x.ok,"HTTP "+x.status,"Check the Project URL in config.js (Supabase → Project Settings → API) and that the project is not paused.")}catch(e){add("Supabase project reachable",false,String(e.message||e),"Check the Project URL, your internet connection, and whether the project is paused in the Supabase dashboard.");return R}
  let ses=(await sb.auth.getSession()).data.session;
  if(!ses){const x=await sb.auth.signInAnonymously();ses=x.data&&x.data.session;add("Anonymous sign-in works",!x.error&&ses,x.error?x.error.message:"OK","Supabase → Authentication → Sign In / Providers → switch ON “Allow anonymous sign-ins” → Save.")}else add("Anonymous sign-in works",true,"Already signed in","");
  if(!ses)return R;
  const t=await sb.from("vault_members").select("vault_id").limit(1);add("Database tables exist",!t.error,t.error?t.error.message:"OK","Supabase → SQL Editor → paste the WHOLE file supabase/migrations/001_init.sql → Run.");
  const f=await sb.rpc("vault_claim",{p_key:"DIAGNOSTIC-CHECK-0000"}),fo=f.error&&/unknown recovery key/i.test(f.error.message);
  add("Database functions exist",fo,fo?"OK":(f.error?f.error.message:"Unexpected answer"),"Run the whole 001_init.sql again in the SQL Editor, wait a minute, then reload this page.");
  add("Your vault is connected",!!vault,vault?"Connected":"Not created yet","Reload the page once every check above is green.");
  add("Changes waiting to sync",dirtyN()===0,dirtyN()+" waiting","They are sent automatically once every check above is green.");return R}
async function acct(){if(!cloud)return{state:"none"};mkSb();const {data}=await sb.auth.getUser(),u=data&&data.user;if(!u)return{state:"none"};
  if(u.email&&u.email_confirmed_at&&!u.new_email)return{state:"in",email:u.email};if(u.is_anonymous&&!u.email&&!u.new_email)return{state:"anon"};return{state:"pending",email:u.new_email||u.email}}
const need=()=>{if(!cloud)throw new Error("Cloud sync is not set up (see Check connection).");mkSb()};
async function signUp(email,pw){need();const r=await sb.auth.updateUser({email,password:pw},{emailRedirectTo:location.origin+location.pathname});if(r.error)throw r.error;return r.data.user}
async function signIn(email,pw){need();const r=await sb.auth.signInWithPassword({email,password:pw});if(r.error)throw r.error;await ensureVault();await pull();await push();show()}
async function signOut(){need();if(dirtyN())throw new Error("Some changes are not synced yet. Wait for “✓ Saved to cloud”, then log out.");
  await sb.auth.signOut();await tx("readwrite",s=>s.clear());rows.clear();["vault_id","recovery"].forEach(k=>localStorage.removeItem(NS+k));location.reload()}
async function resetPw(email){need();const r=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});if(r.error)throw r.error}
async function setPw(pw){need();const r=await sb.auth.updateUser({password:pw});if(r.error)throw r.error}
async function resend(email){need();const r=await sb.auth.resend({type:"email_change",email,options:{emailRedirectTo:location.origin+location.pathname}});if(r.error)throw r.error}
window.QSYNC={acct,signUp,signIn,signOut,resetPw,setPw,resend,diagnose,mode:MODE,cloud,status:()=>pill.textContent,now:async()=>{await pull();await push()},key:()=>localStorage.getItem(NS+"recovery")||"",
  claim:async k=>{const r=await sb.rpc("vault_claim",{p_key:k.trim().toUpperCase()});if(r.error)throw r.error;vault=r.data;localStorage.setItem(NS+"vault_id",vault);since=null;await pull();await push()},
  trash:()=>[...rows.values()].filter(r=>r.deleted&&r.coll==="creatures"),
  restore:async id=>{for(const r of rows.values())if(r.deleted&&((r.coll==="creatures"&&r.id===id)||(r.coll==="gallery"&&r.data.cid===id))){const x={...r,deleted:false,dirty:true};rows.set(r.k,x);await put(x)}["creatures","gallery"].forEach(notify);push()},
  purge:async id=>{for(const r of [...rows.values()])if(r.deleted&&((r.coll==="creatures"&&r.id===id)||(r.coll==="gallery"&&r.data.cid===id))){if(cloud&&vault&&!r.dirty&&r.base)await sb.rpc("vault_purge",{p_vault:vault,p_coll:r.coll,p_id:r.id});rows.delete(r.k);await del(r.k)}},
  conflicts:()=>[...rows.values()].filter(r=>r.coll==="conflict")};
})();
