import { useState, useEffect, useMemo, useCallback, createContext, useContext, useRef } from "react";

// ── Theme ─────────────────────────────────────────────────────────────────────
const ThemeCtx = createContext({ dark: false, toggle: () => {} });
const useTh = () => useContext(ThemeCtx);

// ── Constants ─────────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.DEV ? "" : (import.meta.env.VITE_API_URL || "");
const RELATIONS  = ["Family","Friend","Colleague","Partner","Classmate","Mentor","Other"];
const REM_OPTS   = [1,3,7,14,30];
const NOTIFY_VIA = ["Email","Phone (SMS)","WhatsApp"];
const EMOJIS     = ["😊","🎉","🌟","🦄","🐶","🐱","🦊","🐸","🐼","🦁","🌸","🌺","🍀","🎸","⚽","🎨","🚀","💎","🍕","🎭","👑","🧡","🌈","🎵","🏆"];
const MILESTONES = [1,5,10,13,16,18,21,25,30,40,50,60,70,80,90,100];
const ALL_GROUPS = ["Work Team","School Friends","College Crew","Neighbors","Book Club","Gaming Squad","Family Group"];

const RC = {
  Family:   { c:"#f97316", l:"#ffedd5" }, Friend:   { c:"#3b82f6", l:"#dbeafe" },
  Colleague:{ c:"#8b5cf6", l:"#ede9fe" }, Partner:  { c:"#ec4899", l:"#fce7f3" },
  Classmate:{ c:"#10b981", l:"#d1fae5" }, Mentor:   { c:"#f59e0b", l:"#fef3c7" },
  Other:    { c:"#6b7280", l:"#f3f4f6" },
};

// ── Storage helpers ───────────────────────────────────────────────────────────
const ls = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k,v) => localStorage.setItem(k, JSON.stringify(v)),
  rm:  k => localStorage.removeItem(k),
};
const ss = {
  get: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set: (k,v) => sessionStorage.setItem(k, JSON.stringify(v)),
  rm:  k => sessionStorage.removeItem(k),
};
const getUsers    = () => ls.get("bk_users") || [];
const saveUsers   = u  => ls.set("bk_users", u);
const getUserData = id => ls.get(`bk_data_${id}`) || [];
const saveData    = (id,d) => ls.set(`bk_data_${id}`, d);
const getSession  = () => ls.get("bk_session") || ss.get("bk_session");
const saveSession = (u, token) => { 
  if(u) { ls.set("bk_session", u); ss.set("bk_session", u); }
  if(token) { ls.set("bk_access_token", token); ss.set("bk_access_token", token); }
};
const clearSession= () => { 
  ls.rm("bk_session"); ss.rm("bk_session"); 
  ls.rm("bk_access_token"); ss.rm("bk_access_token"); 
};

// ── Date helpers ──────────────────────────────────────────────────────────────
function daysUntil(dob) {
  const [,m,d] = dob.split("-").map(Number);
  const now = new Date(); now.setHours(0,0,0,0);
  let nx = new Date(now.getFullYear(), m-1, d);
  if (nx < now) nx = new Date(now.getFullYear()+1, m-1, d);
  return Math.round((nx - now)/86400000);
}
function getAge(dob) {
  const [y,m,d] = dob.split("-").map(Number), t = new Date();
  let a = t.getFullYear()-y;
  if (t.getMonth()+1<m || (t.getMonth()+1===m && t.getDate()<d)) a--;
  return a;
}
function turningAge(dob) { return getAge(dob) + (daysUntil(dob)>0?1:0); }
function fmtDate(dob) {
  const [,m,d] = dob.split("-").map(Number);
  return new Date(2000,m-1,d).toLocaleDateString("en-US",{month:"long",day:"numeric"});
}
function zodiac(dob) {
  const [,m,d] = dob.split("-").map(Number);
  const s=[[1,20,"Aquarius"],[2,19,"Pisces"],[3,21,"Aries"],[4,20,"Taurus"],[5,21,"Gemini"],
           [6,21,"Cancer"],[7,23,"Leo"],[8,23,"Virgo"],[9,23,"Libra"],[10,23,"Scorpio"],
           [11,22,"Sagittarius"],[12,22,"Capricorn"]];
  for(const [sm,sd,n] of s){if(m===sm&&d>=sd)return n;if(m===sm+1&&d<sd)return n;}
  return "Capricorn";
}
function milestone(dob){ const a=turningAge(dob); return MILESTONES.includes(a)?a:null; }
function hashPwd(s){ let h=0; for(let i=0;i<s.length;i++)h=((h<<5)-h)+s.charCodeAt(i); return(h>>>0).toString(36); }

// ── Export helpers ────────────────────────────────────────────────────────────
function dlCSV(people) {
  const rows=[["Name","Birthday","Relation","Email","Phone","Groups","Fav","Note"],
    ...people.map(p=>[p.name,p.dob,p.relation,p.email||"",p.phone||"",(p.groups||[]).join(";"),p.fav?"Yes":"No",p.note||""])];
  const csv=rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
  dl("data:text/csv;charset=utf-8,"+encodeURIComponent(csv),"birthdays.csv");
}
function dlJSON(people){ dl("data:application/json,"+encodeURIComponent(JSON.stringify(people,null,2)),"birthdays.json"); }
function dlICS(people){
  const ev=people.map(p=>{
    const [,m,d]=p.dob.split("-").map(Number);
    const y=new Date().getFullYear();
    const dt=`${y}${String(m).padStart(2,"0")}${String(d).padStart(2,"0")}`;
    return`BEGIN:VEVENT\nSUMMARY:🎂 ${p.name}'s Birthday\nDTSTART;VALUE=DATE:${dt}\nRRULE:FREQ=YEARLY\nDESCRIPTION:${p.relation} - Turning ${turningAge(p.dob)}\nEND:VEVENT`;
  }).join("\n");
  dl("data:text/calendar;charset=utf-8,"+encodeURIComponent(`BEGIN:VCALENDAR\nVERSION:2.0\n${ev}\nEND:VCALENDAR`),"birthdays.ics");
}
function dl(href,name){ const a=document.createElement("a");a.href=href;a.download=name;a.click(); }

// ── Import CSV ────────────────────────────────────────────────────────────────
function parseCSV(text){
  const lines=text.trim().split("\n").slice(1);
  return lines.map(l=>{
    const cols=[];let cur="",inQ=false;
    for(const ch of l){if(ch==='"'){inQ=!inQ;}else if(ch===","&&!inQ){cols.push(cur);cur="";}else cur+=ch;}
    cols.push(cur);
    const [name,dob,relation,email,phone,groups,,note]=cols.map(c=>c.replace(/^"|"$/g,"").trim());
    if(!name||!dob) return null;
    return{id:Date.now()+Math.random().toString(36).slice(2),name,dob,relation:relation||"Friend",email:email||"",phone:phone||"",groups:groups?groups.split(";").filter(Boolean):[],note:note||"",notifyVia:["Email"],reminderDays:[7],fav:false,emoji:"",notes:[]};
  }).filter(Boolean);
}

// ── AI helper ─────────────────────────────────────────────────────────────────
async function callAI(prompt){
  // Use server-side AI proxy so the API key stays on the server.
  const res = await fetch(API_BASE + '/api/ai', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
  const data = await res.json().catch(()=>null);
  if(!res.ok){
    const msg = data?.error || data?.message || `AI proxy failed with status ${res.status}`;
    throw new Error(msg);
  }

  // Try to extract a sensible text answer from the proxied response
  const text = data?.content?.[0]?.text || data?.completion || (Array.isArray(data?.output) && data.output[0]?.content) || data?.message || (typeof data === 'string' ? data : JSON.stringify(data));
  return text || "";
}

// ── Theme tokens ──────────────────────────────────────────────────────────────
function tk(dark){
  return{
    bg:      dark?"#0f172a":"#f1f5f9",
    card:    dark?"#1e293b":"#ffffff",
    cardB:   dark?"#334155":"#e2e8f0",
    text:    dark?"#f1f5f9":"#111827",
    sub:     dark?"#94a3b8":"#6b7280",
    muted:   dark?"#64748b":"#9ca3af",
    inp:     dark?"#0f172a":"#f9fafb",
    inpB:    dark?"#475569":"#e5e7eb",
    hdrBg:   dark?"#1e293b":"#ffffff",
    hdrB:    dark?"#334155":"#e2e8f0",
    tabBg:   dark?"#0f172a":"#e2e8f0",
    tabAct:  dark?"#1e293b":"#ffffff",
    btnBg:   dark?"#1e293b":"#f8fafc",
    btnB:    dark?"#334155":"#e2e8f0",
    btnTx:   dark?"#e2e8f0":"#374151",
    sh:      dark?"0 2px 8px rgba(0,0,0,.5)":"0 1px 4px rgba(0,0,0,.06)",
    shHov:   dark?"0 8px 28px rgba(0,0,0,.6)":"0 6px 24px rgba(0,0,0,.1)",
    ov:      "rgba(2,6,23,.75)",
  };
}

// ── Shared UI ─────────────────────────────────────────────────────────────────
function Av({ p, sz=44 }){
  const cfg=RC[p.relation]||RC.Other;
  if(p.emoji) return <div style={{width:sz,height:sz,borderRadius:"50%",background:cfg.l,border:`2px solid ${cfg.c}55`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:sz*.45,flexShrink:0}}>{p.emoji}</div>;
  const ini=p.name.trim().split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase();
  return <div style={{width:sz,height:sz,borderRadius:"50%",background:cfg.l,border:`2px solid ${cfg.c}55`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700,fontSize:sz*.33,color:cfg.c,flexShrink:0}}>{ini}</div>;
}
function Chip({ rel }){ const cfg=RC[rel]||RC.Other; return <span style={{fontSize:11,fontWeight:600,padding:"2px 9px",borderRadius:20,background:cfg.l,color:cfg.c,border:`1px solid ${cfg.c}33`,whiteSpace:"nowrap"}}>{rel}</span>; }
function DayBadge({ days }){
  if(days===0) return <span style={{background:"#fef3c7",color:"#d97706",borderRadius:20,padding:"3px 12px",fontSize:12,fontWeight:700,border:"1px solid #fde68a"}}>🎂 Today!</span>;
  if(days<=7)  return <span style={{background:"#fce7f3",color:"#db2777",borderRadius:20,padding:"3px 12px",fontSize:12,fontWeight:700,border:"1px solid #fbcfe8"}}>In {days}d</span>;
  if(days<=30) return <span style={{background:"#dbeafe",color:"#1d4ed8",borderRadius:20,padding:"3px 12px",fontSize:12,fontWeight:600,border:"1px solid #bfdbfe"}}>In {days}d</span>;
  return <span style={{background:"#f3f4f6",color:"#6b7280",borderRadius:20,padding:"3px 12px",fontSize:12,border:"1px solid #e5e7eb"}}>In {days}d</span>;
}
function Toaster({ t }){
  if(!t) return null;
  const bg={success:"#10b981",error:"#ef4444",info:"#3b82f6",warn:"#f59e0b"}[t.type]||"#10b981";
  return <div style={{position:"fixed",top:20,right:20,zIndex:9999,background:bg,color:"#fff",borderRadius:12,padding:"12px 20px",fontSize:14,fontWeight:600,boxShadow:"0 8px 28px rgba(0,0,0,.2)",display:"flex",gap:8,alignItems:"center",maxWidth:320}}>
    <span>{{success:"✓",error:"✕",info:"ℹ",warn:"⚠"}[t.type]||"✓"}</span>{t.msg}
  </div>;
}
function Modal({ children, onClose, T, maxW=520 }){
  return <div className="modal-overlay" style={{position:"fixed",inset:0,zIndex:300,background:T.ov,backdropFilter:"blur(6px)",display:"flex",alignItems:"center",justifyContent:"center",padding:16}} onClick={onClose}>
    <div className="modal-box" style={{background:T.card,borderRadius:22,width:"100%",maxWidth:maxW,maxHeight:"93vh",overflowY:"auto",boxShadow:"0 32px 80px rgba(0,0,0,.3)",fontFamily:"system-ui"}} onClick={e=>e.stopPropagation()}>
      {children}
    </div>
  </div>;
}
function MHd({ title, sub, icon, onClose, T }){
  return <div style={{padding:"22px 26px 18px",borderBottom:`1px solid ${T.cardB}`,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
    <div style={{display:"flex",alignItems:"center",gap:12}}>
      <div style={{width:42,height:42,borderRadius:12,background:"linear-gradient(135deg,#f97316,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,flexShrink:0}}>{icon}</div>
      <div><div style={{fontWeight:800,fontSize:18,color:T.text}}>{title}</div>{sub&&<div style={{fontSize:12,color:T.muted,marginTop:1}}>{sub}</div>}</div>
    </div>
    <button onClick={onClose} style={{width:32,height:32,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:18,color:T.sub,display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>×</button>
  </div>;
}
function Inp({ style={}, ...props }){ const T=useTh().dark?tk(true):tk(false); return <input style={{width:"100%",padding:"10px 14px",borderRadius:10,border:`1.5px solid ${T.inpB}`,background:T.inp,color:T.text,fontSize:15,boxSizing:"border-box",outline:"none",fontFamily:"system-ui",...style}} {...props} onFocus={e=>{e.target.style.borderColor="#f97316";props.onFocus&&props.onFocus(e);}} onBlur={e=>{e.target.style.borderColor=T.inpB;props.onBlur&&props.onBlur(e);}} />; }

// ── AUTH ──────────────────────────────────────────────────────────────────────
function AuthPage({ onLogin }){
  const [mode,setMode]=useState("login");
  const [f,setF]=useState({name:"",email:"",pw:"",pw2:""});
  const [showPw,setShowPw]=useState(false);
  const [err,setErr]=useState(""); const [ok,setOk]=useState(""); const [loading,setLoading]=useState(false);
  const set=(k,v)=>{setF(x=>({...x,[k]:v}));setErr("");};
  const iS={width:"100%",padding:"11px 14px",borderRadius:10,border:"1.5px solid #e5e7eb",background:"#f9fafb",color:"#111827",fontSize:15,boxSizing:"border-box",outline:"none",fontFamily:"system-ui"};

  const doLogin=()=>{
    if(!f.email||!f.pw){setErr("Fill all fields.");return;}
    setLoading(true);
    fetch(API_BASE + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: f.email.toLowerCase(), password: f.pw }) })
      .then(async r=>{
        const data = await r.json();
        if(!r.ok){ setErr(data.error || 'Login failed'); setLoading(false); return; }
        setLoading(false);
        saveSession(data.user, data.accessToken);
        onLogin(data.user, data.accessToken);
      }).catch(err=>{ setErr('Network error'); setLoading(false); });
  };
  const doSignup=()=>{
    if(!f.name.trim()||!f.email||!f.pw||!f.pw2){setErr("Fill all fields.");return;}
    if(!/\S+@\S+\.\S+/.test(f.email)){setErr("Invalid email.");return;}
    if(f.pw.length<6){setErr("Password min 6 chars.");return;}
    if(f.pw!==f.pw2){setErr("Passwords don't match.");return;}
    setLoading(true);
    fetch(API_BASE + '/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ name: f.name.trim(), email: f.email.toLowerCase(), password: f.pw }) })
      .then(async r=>{
        const data = await r.json();
        if(!r.ok){ setErr(data.error || 'Signup failed'); setLoading(false); return; }
        setLoading(false);
        saveSession(data.user, data.accessToken);
        onLogin(data.user, data.accessToken);
      }).catch(err=>{ setErr('Network error'); setLoading(false); });
  };
  const doForgot=()=>{
    if(!f.email){setErr("Enter your email.");return;}
    setLoading(true);
    setTimeout(()=>{setLoading(false);setOk(`Reset link sent to ${f.email} (simulated).`);},600);
  };
  const sw=m=>{setMode(m);setErr("");setOk("");setF({name:"",email:"",pw:"",pw2:""});};

  return(
    <div style={{minHeight:"100vh",background:"linear-gradient(135deg,#fff7ed 0%,#fdf2f8 50%,#eff6ff 100%)",display:"flex",alignItems:"center",justifyContent:"center",padding:16,fontFamily:"system-ui"}}>
      <div style={{position:"fixed",top:-80,right:-80,width:300,height:300,borderRadius:"50%",background:"rgba(249,115,22,.08)",pointerEvents:"none"}}/>
      <div style={{position:"fixed",bottom:-60,left:-60,width:240,height:240,borderRadius:"50%",background:"rgba(236,72,153,.08)",pointerEvents:"none"}}/>
      <div style={{width:"100%",maxWidth:440}}>
        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{width:68,height:68,borderRadius:20,background:"linear-gradient(135deg,#f97316,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:34,margin:"0 auto 14px",boxShadow:"0 8px 24px rgba(249,115,22,.3)"}}>🎂</div>
          <div style={{fontWeight:800,fontSize:26,color:"#111827",letterSpacing:-.5}}>BirthdayKeeper</div>
          <div style={{fontSize:14,color:"#9ca3af",marginTop:4}}>Never miss a birthday again</div>
        </div>
        <div style={{background:"#fff",borderRadius:24,boxShadow:"0 20px 60px rgba(0,0,0,.1)",overflow:"hidden"}}>
          {mode!=="forgot"&&(
            <div style={{display:"flex",borderBottom:"1px solid #f1f5f9"}}>
              {[["login","Sign In"],["signup","Create Account"]].map(([m,l])=>(
                <button key={m} onClick={()=>sw(m)} style={{flex:1,padding:"16px",border:"none",background:"none",cursor:"pointer",fontWeight:mode===m?700:500,fontSize:15,color:mode===m?"#f97316":"#9ca3af",borderBottom:mode===m?"2px solid #f97316":"2px solid transparent",fontFamily:"system-ui"}}>{l}</button>
              ))}
            </div>
          )}
          <div className="auth-card-body" style={{padding:"28px 30px 30px"}}>
            {mode==="forgot"&&<div style={{marginBottom:20}}><button onClick={()=>sw("login")} style={{background:"none",border:"none",cursor:"pointer",color:"#9ca3af",fontSize:13,padding:0,marginBottom:14}}>← Back to Sign In</button><div style={{fontWeight:800,fontSize:20,color:"#111827"}}>Reset Password</div><div style={{fontSize:13,color:"#6b7280",marginTop:3}}>We'll send a reset link to your email</div></div>}
            {err&&<div style={{background:"#fef2f2",border:"1px solid #fecaca",borderRadius:10,padding:"10px 14px",fontSize:13,color:"#dc2626",marginBottom:16,display:"flex",gap:8}}>⚠ {err}</div>}
            {ok&&<div style={{background:"#f0fdf4",border:"1px solid #bbf7d0",borderRadius:10,padding:"10px 14px",fontSize:13,color:"#16a34a",marginBottom:16}}>✓ {ok}</div>}
            <div style={{display:"flex",flexDirection:"column",gap:14}}>
              {mode==="signup"&&<div><div style={{fontSize:13,fontWeight:600,color:"#374151",marginBottom:6}}>Full Name</div><input value={f.name} onChange={e=>set("name",e.target.value)} placeholder="Your full name" style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor="#e5e7eb"}/></div>}
              <div><div style={{fontSize:13,fontWeight:600,color:"#374151",marginBottom:6}}>Email</div><input type="email" value={f.email} onChange={e=>set("email",e.target.value)} placeholder="you@example.com" style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor="#e5e7eb"}/></div>
              {mode!=="forgot"&&<div><div style={{fontSize:13,fontWeight:600,color:"#374151",marginBottom:6}}>Password</div><div style={{position:"relative"}}><input type={showPw?"text":"password"} value={f.pw} onChange={e=>set("pw",e.target.value)} placeholder="••••••" style={{...iS,paddingRight:44}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor="#e5e7eb"} onKeyDown={e=>e.key==="Enter"&&mode==="login"&&doLogin()}/><button type="button" onClick={()=>setShowPw(s=>!s)} style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:16,color:"#9ca3af"}}>{showPw?"🙈":"👁"}</button></div></div>}
              {mode==="signup"&&<div><div style={{fontSize:13,fontWeight:600,color:"#374151",marginBottom:6}}>Confirm Password</div><input type="password" value={f.pw2} onChange={e=>set("pw2",e.target.value)} placeholder="••••••" style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor="#e5e7eb"}/></div>}
              {mode==="login"&&<div style={{textAlign:"right",marginTop:-4}}><button onClick={()=>sw("forgot")} style={{background:"none",border:"none",cursor:"pointer",fontSize:13,color:"#f97316",fontWeight:500}}>Forgot password?</button></div>}
              <button onClick={mode==="login"?doLogin:mode==="signup"?doSignup:doForgot} disabled={loading} style={{padding:"13px",borderRadius:12,border:"none",background:loading?"#e5e7eb":"linear-gradient(135deg,#f97316,#ec4899)",color:loading?"#9ca3af":"#fff",fontWeight:700,fontSize:16,cursor:loading?"not-allowed":"pointer",boxShadow:loading?"none":"0 4px 14px rgba(249,115,22,.35)",fontFamily:"system-ui"}}>{loading?"Please wait…":mode==="login"?"Sign In →":mode==="signup"?"Create Account →":"Send Reset Link →"}</button>
              {mode!=="forgot"&&<div style={{textAlign:"center",fontSize:13,color:"#9ca3af"}}>{mode==="login"?<>No account? <button onClick={()=>sw("signup")} style={{background:"none",border:"none",cursor:"pointer",color:"#f97316",fontWeight:700,fontSize:13}}>Sign up free</button></>:<>Have account? <button onClick={()=>sw("login")} style={{background:"none",border:"none",cursor:"pointer",color:"#f97316",fontWeight:700,fontSize:13}}>Sign in</button></>}</div>}
            </div>
          </div>
        </div>
        <div style={{display:"flex",justifyContent:"center",gap:20,marginTop:24,flexWrap:"wrap"}}>
          {["🤖 AI Gift Ideas","🌙 Dark Mode","📊 Analytics","📤 Export & Import","🔔 Notifications"].map(x=><div key={x} style={{fontSize:12,color:"#9ca3af"}}>{x}</div>)}
        </div>
      </div>
    </div>
  );
}

// ── AI Panel ──────────────────────────────────────────────────────────────────
function AIPanel({ person, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [mode,setMode]=useState("gifts");
  const [result,setResult]=useState(""); const [loading,setLoading]=useState(false);
  const [copied,setCopied]=useState(false);
  const age=turningAge(person.dob);

  const gen=useCallback(async()=>{
    setLoading(true);setResult("");
    try{
      const prompt=mode==="gifts"
        ?`Suggest 6 creative, thoughtful birthday gift ideas for a ${age}-year-old ${person.relation.toLowerCase()} named ${person.name} (${zodiac(person.dob)}). Number them, one line each with a brief reason. Be fun and practical.`
        :`Write a warm, heartfelt birthday wish for ${person.name} turning ${age}. They are my ${person.relation.toLowerCase()}. 3-4 sentences, joyful, personal. End with one relevant emoji.`;
      setResult(await callAI(prompt));
    }catch(err){
      console.error(err);
      setResult(`⚠ Could not reach AI: ${err.message || "Check your network and API key."}`);
    }
    setLoading(false);
  },[mode,person,age]);

  useEffect(()=>{gen();},[gen]);

  const copy=()=>{navigator.clipboard.writeText(result);setCopied(true);setTimeout(()=>setCopied(false),2000);};

  return(
    <Modal onClose={onClose} T={T} maxW={540}>
      <MHd title="AI Assistant" sub={`For ${person.name} · Turning ${age}`} icon="🤖" onClose={onClose} T={T}/>
      <div style={{padding:"20px 26px"}}>
        <div style={{display:"flex",gap:8,marginBottom:18}}>
          {[["gifts","🎁 Gift Ideas"],["wish","💌 Birthday Wish"],["card","🎨 Card Message"]].map(([m,l])=>(
            <button key={m} onClick={()=>setMode(m)} style={{flex:1,padding:"9px",borderRadius:10,border:mode===m?"2px solid #8b5cf6":`1.5px solid ${T.btnB}`,background:mode===m?"#f5f3ff":T.btnBg,color:mode===m?"#6d28d9":T.sub,fontWeight:mode===m?700:500,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>{l}</button>
          ))}
        </div>
        {loading?(
          <div style={{textAlign:"center",padding:"40px 20px"}}>
            <div style={{fontSize:40,marginBottom:10,animation:"spin 1s linear infinite"}}>✨</div>
            <div style={{color:T.sub,fontSize:14}}>AI is thinking…</div>
          </div>
        ):(
          <div style={{background:T.inp,border:`1px solid ${T.inpB}`,borderRadius:14,padding:"18px 20px",fontSize:14,color:T.text,lineHeight:1.8,whiteSpace:"pre-wrap",minHeight:130}}>{result||"…"}</div>
        )}
        <div style={{display:"flex",gap:10,marginTop:14}}>
          <button onClick={gen} style={{flex:1,padding:"11px",borderRadius:10,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.sub,fontWeight:600,cursor:"pointer",fontSize:14,fontFamily:"system-ui"}}>🔄 Regenerate</button>
          {result&&<button onClick={copy} style={{flex:1,padding:"11px",borderRadius:10,border:"none",background:copied?"#10b981":"linear-gradient(135deg,#8b5cf6,#ec4899)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:14,fontFamily:"system-ui"}}>{copied?"✓ Copied!":"📋 Copy"}</button>}
        </div>
      </div>
    </Modal>
  );
}

// ── Notification Center ───────────────────────────────────────────────────────
function NotifCenter({ people, onClose, onView }){
  const {dark}=useTh(); const T=tk(dark);
  const soon=people.filter(p=>daysUntil(p.dob)<=14).sort((a,b)=>daysUntil(a.dob)-daysUntil(b.dob));
  const milestones=people.filter(p=>milestone(p.dob)!==null);
  const today=people.filter(p=>daysUntil(p.dob)===0);
  return(
    <div style={{position:"fixed",inset:0,zIndex:400}} onClick={onClose}>
      <div className="notif-dropdown" style={{position:"absolute",top:66,right:16,background:T.card,borderRadius:20,width:340,maxHeight:"72vh",overflowY:"auto",boxShadow:"0 20px 60px rgba(0,0,0,.25)",border:`1px solid ${T.cardB}`,fontFamily:"system-ui"}} onClick={e=>e.stopPropagation()}>
        <div style={{padding:"16px 18px 12px",borderBottom:`1px solid ${T.cardB}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontWeight:800,fontSize:16,color:T.text}}>🔔 Notifications</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",fontSize:18,color:T.sub}}>×</button>
        </div>
        <div style={{padding:"10px 14px"}}>
          {today.length>0&&<div style={{marginBottom:12}}>
            <div style={{fontSize:11,fontWeight:700,color:"#d97706",textTransform:"uppercase",letterSpacing:.8,marginBottom:6}}>🎂 Today's Birthdays</div>
            {today.map(p=>(
              <div key={p.id} onClick={()=>{onClose();onView(p);}} style={{background:"#fffbeb",border:"1px solid #fde68a",borderRadius:10,padding:"10px 12px",marginBottom:5,cursor:"pointer",display:"flex",alignItems:"center",gap:10}}>
                <Av p={p} sz={32}/>
                <div><div style={{fontWeight:700,fontSize:13,color:"#92400e"}}>{p.name} 🎉</div><div style={{fontSize:11,color:"#b45309"}}>Happy Birthday!</div></div>
              </div>
            ))}
          </div>}
          {milestones.length>0&&<div style={{marginBottom:12}}>
            <div style={{fontSize:11,fontWeight:700,color:"#8b5cf6",textTransform:"uppercase",letterSpacing:.8,marginBottom:6}}>⭐ Milestone Birthdays</div>
            {milestones.map(p=>(
              <div key={p.id} onClick={()=>{onClose();onView(p);}} style={{background:"#f5f3ff",border:"1px solid #ddd6fe",borderRadius:10,padding:"10px 12px",marginBottom:5,cursor:"pointer",display:"flex",alignItems:"center",gap:10}}>
                <Av p={p} sz={32}/>
                <div><div style={{fontWeight:700,fontSize:13,color:"#5b21b6"}}>{p.name} turns {milestone(p.dob)}!</div><div style={{fontSize:11,color:"#7c3aed"}}>In {daysUntil(p.dob)} days · {fmtDate(p.dob)}</div></div>
              </div>
            ))}
          </div>}
          {soon.filter(p=>daysUntil(p.dob)>0).length>0&&<div>
            <div style={{fontSize:11,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:.8,marginBottom:6}}>📅 Coming Up (14 days)</div>
            {soon.filter(p=>daysUntil(p.dob)>0).map(p=>(
              <div key={p.id} onClick={()=>{onClose();onView(p);}} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 4px",borderBottom:`1px solid ${T.cardB}`,cursor:"pointer"}}>
                <Av p={p} sz={34}/>
                <div style={{flex:1}}><div style={{fontWeight:600,fontSize:13,color:T.text}}>{p.name}</div><div style={{fontSize:11,color:T.sub}}>{fmtDate(p.dob)}</div></div>
                <DayBadge days={daysUntil(p.dob)}/>
              </div>
            ))}
          </div>}
          {soon.length===0&&<div style={{textAlign:"center",padding:"28px 10px",color:T.muted,fontSize:13}}>No birthdays in the next 14 days 🎉</div>}
        </div>
      </div>
    </div>
  );
}

// ── Spending Tracker ──────────────────────────────────────────────────────────
function SpendingPanel({ people, spend, setSpend, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [editing,setEditing]=useState(null);
  const [amt,setAmt]=useState(""); const [gift,setGift]=useState("");
  const save=(pid)=>{
    const upd={...spend,[pid]:[...(spend[pid]||[]),{amount:parseFloat(amt)||0,gift:gift||"Gift",date:new Date().toISOString()}]};
    setSpend(upd);setEditing(null);setAmt("");setGift("");
  };
  const del=(pid,i)=>{ const upd={...spend,[pid]:spend[pid].filter((_,j)=>j!==i)}; setSpend(upd); };
  const total=Object.values(spend).flat().reduce((s,x)=>s+(x.amount||0),0);
  const iS={padding:"8px 10px",borderRadius:8,border:`1px solid ${T.inpB}`,background:T.card,color:T.text,fontSize:13,outline:"none"};

  return(
    <Modal onClose={onClose} T={T} maxW={520}>
      <MHd title="Spending Tracker" sub={`Total spent: $${total.toFixed(2)}`} icon="💰" onClose={onClose} T={T}/>
      <div style={{padding:"16px 22px 22px",display:"flex",flexDirection:"column",gap:10}}>
        {people.length===0&&<div style={{textAlign:"center",padding:30,color:T.muted}}>Add people first to track spending.</div>}
        {people.map(p=>{
          const entries=spend[p.id]||[];
          const ptot=entries.reduce((s,x)=>s+(x.amount||0),0);
          return(
            <div key={p.id} style={{background:T.inp,border:`1px solid ${T.inpB}`,borderRadius:12,padding:"12px 14px"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <Av p={p} sz={36}/><div style={{flex:1}}><div style={{fontWeight:700,fontSize:14,color:T.text}}>{p.name}</div><div style={{fontSize:12,color:T.sub}}>${ptot.toFixed(2)} spent · {entries.length} gift{entries.length!==1?"s":""}</div></div>
                <button onClick={()=>setEditing(editing===p.id?null:p.id)} style={{padding:"5px 12px",borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,color:T.sub,cursor:"pointer",fontSize:12,fontFamily:"system-ui"}}>+ Add</button>
              </div>
              {entries.map((e,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",fontSize:12,color:T.sub,paddingLeft:46,marginTop:4,gap:6}}>
                  <span style={{flex:1}}>${e.amount.toFixed(2)} – {e.gift} · {new Date(e.date).toLocaleDateString()}</span>
                  <button onClick={()=>del(p.id,i)} style={{background:"none",border:"none",cursor:"pointer",color:"#ef4444",fontSize:12}}>✕</button>
                </div>
              ))}
              {editing===p.id&&(
                <div style={{display:"flex",gap:8,marginTop:10}}>
                  <input value={amt} onChange={e=>setAmt(e.target.value)} placeholder="$0.00" type="number" style={{...iS,width:80}}/>
                  <input value={gift} onChange={e=>setGift(e.target.value)} placeholder="Gift description" style={{...iS,flex:1}}/>
                  <button onClick={()=>save(p.id)} style={{padding:"8px 14px",borderRadius:8,border:"none",background:"#10b981",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:13}}>Save</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

// ── Analytics Panel ───────────────────────────────────────────────────────────
function AnalyticsPanel({ people, spend, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const totalSpent=Object.values(spend).flat().reduce((s,x)=>s+(x.amount||0),0);
  const relCounts=RELATIONS.reduce((a,r)=>({...a,[r]:people.filter(p=>p.relation===r).length}),{});
  const months=Array.from({length:12},(_,i)=>people.filter(p=>parseInt(p.dob.split("-")[1])===i+1).length);
  const maxM=Math.max(...months,1);

  return(
    <Modal onClose={onClose} T={T} maxW={560}>
      <MHd title="Year in Birthdays" sub="Your birthday insights" icon="📊" onClose={onClose} T={T}/>
      <div style={{padding:"20px 26px 26px",display:"flex",flexDirection:"column",gap:22}}>
        {/* KPI row */}
        <div className="analytics-kpi-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10}}>
          {[["Total",people.length,"👥","#3b82f6"],["Favorites",people.filter(p=>p.fav).length,"❤️","#ef4444"],["Milestones",people.filter(p=>milestone(p.dob)).length,"⭐","#f59e0b"],["This Month",people.filter(p=>parseInt(p.dob.split("-")[1])===new Date().getMonth()+1).length,"📅","#8b5cf6"],["Next 7 Days",people.filter(p=>daysUntil(p.dob)<=7).length,"⚡","#ec4899"],["Total Spent",`$${totalSpent.toFixed(0)}`,"💰","#10b981"]].map(([l,v,ic,c])=>(
            <div key={l} style={{background:T.inp,borderRadius:12,padding:"12px 14px",border:`1px solid ${T.inpB}`}}>
              <div style={{fontSize:20}}>{ic}</div>
              <div style={{fontSize:22,fontWeight:800,color:c,lineHeight:1,marginTop:4}}>{v}</div>
              <div style={{fontSize:11,color:T.muted,marginTop:2}}>{l}</div>
            </div>
          ))}
        </div>
        {/* Month chart */}
        <div>
          <div style={{fontSize:13,fontWeight:700,color:T.sub,marginBottom:12,textTransform:"uppercase",letterSpacing:.6}}>Birthdays by Month</div>
          <div style={{display:"flex",gap:3,alignItems:"flex-end",height:80}}>
            {months.map((c,i)=>(
              <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
                <div style={{width:"100%",background:"linear-gradient(to top,#f97316,#ec4899)",borderRadius:"4px 4px 0 0",height:`${(c/maxM)*64}px`,minHeight:c>0?4:0,transition:"height .4s"}}/>
                <div style={{fontSize:9,color:T.muted}}>{"JFMAMJJASOND"[i]}</div>
                {c>0&&<div style={{fontSize:9,color:T.sub,fontWeight:600}}>{c}</div>}
              </div>
            ))}
          </div>
        </div>
        {/* Relation breakdown */}
        <div>
          <div style={{fontSize:13,fontWeight:700,color:T.sub,marginBottom:12,textTransform:"uppercase",letterSpacing:.6}}>By Relationship</div>
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {RELATIONS.filter(r=>relCounts[r]>0).sort((a,b)=>relCounts[b]-relCounts[a]).map(r=>{
              const cfg=RC[r]||RC.Other;
              const pct=people.length?Math.round((relCounts[r]/people.length)*100):0;
              return(
                <div key={r} style={{display:"flex",alignItems:"center",gap:10}}>
                  <div style={{width:76,fontSize:12,color:T.sub}}>{r}</div>
                  <div style={{flex:1,height:8,background:T.inp,borderRadius:4,overflow:"hidden",border:`1px solid ${T.inpB}`}}>
                    <div style={{height:"100%",width:`${pct}%`,background:cfg.c,borderRadius:4,transition:"width .5s"}}/>
                  </div>
                  <div style={{fontSize:12,fontWeight:700,color:cfg.c,width:22,textAlign:"right"}}>{relCounts[r]}</div>
                </div>
              );
            })}
          </div>
        </div>
        {/* Upcoming milestones */}
        {people.filter(p=>milestone(p.dob)).length>0&&<div>
          <div style={{fontSize:13,fontWeight:700,color:T.sub,marginBottom:12,textTransform:"uppercase",letterSpacing:.6}}>⭐ Upcoming Milestones</div>
          <div style={{display:"flex",flexDirection:"column",gap:6}}>
            {people.filter(p=>milestone(p.dob)).sort((a,b)=>daysUntil(a.dob)-daysUntil(b.dob)).map(p=>(
              <div key={p.id} style={{display:"flex",alignItems:"center",gap:10,background:"#fffbeb",border:"1px solid #fde68a",borderRadius:10,padding:"9px 12px"}}>
                <Av p={p} sz={32}/><div style={{flex:1}}><span style={{fontWeight:700,fontSize:13,color:"#92400e"}}>{p.name}</span><span style={{fontSize:12,color:"#b45309"}}> · Turning {milestone(p.dob)} · {fmtDate(p.dob)}</span></div>
                <DayBadge days={daysUntil(p.dob)}/>
              </div>
            ))}
          </div>
        </div>}
      </div>
    </Modal>
  );
}

// ── Notes Timeline ────────────────────────────────────────────────────────────
function NotesPanel({ person, people, setPeople, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [note,setNote]=useState("");
  const notes=person.notes||[];
  const addNote=()=>{
    if(!note.trim()) return;
    const entry={id:Date.now().toString(),text:note.trim(),date:new Date().toISOString()};
    const upd=people.map(p=>p.id===person.id?{...p,notes:[...(p.notes||[]),entry]}:p);
    setPeople(upd);setNote("");
  };
  const delNote=(nid)=>{
    const upd=people.map(p=>p.id===person.id?{...p,notes:(p.notes||[]).filter(n=>n.id!==nid)}:p);
    setPeople(upd);
  };
  return(
    <Modal onClose={onClose} T={T} maxW={480}>
      <MHd title="Notes & Journal" sub={`${person.name}'s relationship journal`} icon="📝" onClose={onClose} T={T}/>
      <div style={{padding:"18px 24px 24px"}}>
        <div style={{display:"flex",gap:8,marginBottom:18}}>
          <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a memory, gift idea, or note…" rows={3} style={{flex:1,padding:"10px 14px",borderRadius:10,border:`1.5px solid ${T.inpB}`,background:T.inp,color:T.text,fontSize:14,outline:"none",resize:"vertical",lineHeight:1.5,fontFamily:"system-ui"}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/>
          <button onClick={addNote} style={{padding:"10px 16px",borderRadius:10,border:"none",background:"linear-gradient(135deg,#f97316,#ec4899)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:14,alignSelf:"flex-end",fontFamily:"system-ui"}}>Add</button>
        </div>
        {notes.length===0?<div style={{textAlign:"center",padding:"28px",color:T.muted,fontSize:14}}>No notes yet. Add memories, gift ideas, or anything you'd like to remember!</div>:(
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {[...notes].reverse().map(n=>(
              <div key={n.id} style={{background:T.inp,border:`1px solid ${T.inpB}`,borderRadius:12,padding:"12px 14px",position:"relative"}}>
                <div style={{fontSize:14,color:T.text,lineHeight:1.6}}>{n.text}</div>
                <div style={{fontSize:11,color:T.muted,marginTop:6}}>{new Date(n.date).toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"})}</div>
                <button onClick={()=>delNote(n.id)} style={{position:"absolute",top:10,right:10,background:"none",border:"none",cursor:"pointer",color:"#ef4444",fontSize:14}}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Birthday Card Preview ─────────────────────────────────────────────────────
function CardPreview({ person, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [tpl,setTpl]=useState(0);
  const [msg,setMsg]=useState(""); const [loading,setLoading]=useState(false);
  const age=turningAge(person.dob);
  const cfg=RC[person.relation]||RC.Other;

  const templates=[
    {name:"🌸 Floral",bg:"linear-gradient(135deg,#fdf2f8,#fff7ed)",accent:"#ec4899",border:"#fbcfe8"},
    {name:"🌊 Ocean",bg:"linear-gradient(135deg,#eff6ff,#ecfdf5)",accent:"#3b82f6",border:"#bfdbfe"},
    {name:"🌙 Midnight",bg:"linear-gradient(135deg,#1e1b4b,#0f172a)",accent:"#a78bfa",border:"#4338ca",dark:true},
    {name:"🌿 Nature",bg:"linear-gradient(135deg,#ecfdf5,#f0fdf4)",accent:"#10b981",border:"#a7f3d0"},
    {name:"🎆 Celebration",bg:"linear-gradient(135deg,#fffbeb,#fef3c7)",accent:"#f59e0b",border:"#fde68a"},
  ];
  const t=templates[tpl];

  const genMsg=async()=>{
    setLoading(true);
    try{ setMsg(await callAI(`Write a short, heartfelt birthday card message for ${person.name} turning ${age} (${person.relation}). 2 sentences max. Warm and personal.`)); }
    catch{ setMsg("Wishing you a wonderful birthday filled with joy and love! 🎂"); }
    setLoading(false);
  };
  useEffect(()=>{genMsg();},[]);

  const printCard=()=>{
    const w=window.open("","_blank");
    w.document.write(`<html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f0f0f0;font-family:system-ui"><div style="width:480px;padding:50px 40px;background:${t.bg};border:2px solid ${t.border};border-radius:24px;text-align:center;"><div style="font-size:52px;margin-bottom:16px">${person.emoji||"🎂"}</div><div style="font-size:32px;font-weight:800;color:${t.accent};margin-bottom:8px">Happy Birthday!</div><div style="font-size:22px;font-weight:700;color:${t.dark?"#e2e8f0":"#374151"};margin-bottom:8px">${person.name}</div><div style="font-size:16px;color:${t.dark?"#94a3b8":"#6b7280"};margin-bottom:24px">Turning ${age} 🎉</div><div style="font-size:15px;line-height:1.7;color:${t.dark?"#e2e8f0":"#374151"};font-style:italic">${msg}</div></div></body></html>`);
    w.print();
  };

  return(
    <Modal onClose={onClose} T={T} maxW={540}>
      <MHd title="Birthday Card" sub="Preview & print a card" icon="🎨" onClose={onClose} T={T}/>
      <div style={{padding:"20px 26px 26px"}}>
        {/* Template picker */}
        <div style={{display:"flex",gap:6,marginBottom:18,flexWrap:"wrap"}}>
          {templates.map((tp,i)=>(
            <button key={i} onClick={()=>setTpl(i)} style={{padding:"6px 12px",borderRadius:20,border:tpl===i?"2px solid #f97316":`1px solid ${T.btnB}`,background:tpl===i?"#fff7ed":T.btnBg,color:tpl===i?"#c2410c":T.sub,fontWeight:tpl===i?700:400,cursor:"pointer",fontSize:12,fontFamily:"system-ui"}}>{tp.name}</button>
          ))}
        </div>
        {/* Card preview */}
        <div style={{background:t.bg,border:`2px solid ${t.border}`,borderRadius:20,padding:"36px 30px",textAlign:"center",marginBottom:18}}>
          <div style={{fontSize:48,marginBottom:12}}>{person.emoji||"🎂"}</div>
          <div style={{fontSize:26,fontWeight:800,color:t.accent,marginBottom:6}}>Happy Birthday!</div>
          <div style={{fontSize:18,fontWeight:700,color:t.dark?"#e2e8f0":"#374151",marginBottom:4}}>{person.name}</div>
          <div style={{fontSize:13,color:t.dark?"#94a3b8":"#6b7280",marginBottom:20}}>Turning {age} today 🎉</div>
          {loading?<div style={{color:t.dark?"#94a3b8":"#9ca3af",fontStyle:"italic",fontSize:14}}>Generating message…</div>
            :<div style={{fontSize:14,lineHeight:1.8,color:t.dark?"#e2e8f0":"#374151",fontStyle:"italic"}}>{msg}</div>}
        </div>
        {/* Message editor */}
        <textarea value={msg} onChange={e=>setMsg(e.target.value)} rows={3} style={{width:"100%",padding:"10px 14px",borderRadius:10,border:`1.5px solid ${T.inpB}`,background:T.inp,color:T.text,fontSize:14,outline:"none",resize:"vertical",lineHeight:1.5,fontFamily:"system-ui",boxSizing:"border-box"}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/>
        <div style={{display:"flex",gap:10,marginTop:12}}>
          <button onClick={genMsg} style={{flex:1,padding:"11px",borderRadius:10,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.sub,fontWeight:600,cursor:"pointer",fontSize:14,fontFamily:"system-ui"}}>🔄 New Message</button>
          <button onClick={printCard} style={{flex:1,padding:"11px",borderRadius:10,border:"none",background:"linear-gradient(135deg,#f97316,#ec4899)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:14,fontFamily:"system-ui"}}>🖨️ Print Card</button>
        </div>
      </div>
    </Modal>
  );
}

// ── Import Modal ──────────────────────────────────────────────────────────────
function ImportModal({ onImport, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [preview,setPreview]=useState(null); const [err,setErr]=useState("");
  const fileRef=useRef();
  const handleFile=e=>{
    const file=e.target.files[0]; if(!file) return;
    const reader=new FileReader();
    reader.onload=ev=>{
      try{
        let parsed;
        if(file.name.endsWith(".csv")) parsed=parseCSV(ev.target.result);
        else parsed=JSON.parse(ev.target.result);
        if(!Array.isArray(parsed)||parsed.length===0){setErr("No valid records found.");return;}
        setPreview(parsed); setErr("");
      }catch{setErr("Could not parse file. Use CSV or JSON format.");}
    };
    reader.readAsText(file);
  };
  return(
    <Modal onClose={onClose} T={T} maxW={480}>
      <MHd title="Import Birthdays" sub="CSV or JSON file" icon="📥" onClose={onClose} T={T}/>
      <div style={{padding:"20px 26px 26px"}}>
        <div style={{background:T.inp,border:`2px dashed ${T.inpB}`,borderRadius:14,padding:"30px",textAlign:"center",cursor:"pointer",marginBottom:16}} onClick={()=>fileRef.current.click()}>
          <div style={{fontSize:36,marginBottom:8}}>📂</div>
          <div style={{fontWeight:600,color:T.text,marginBottom:4}}>Click to choose a file</div>
          <div style={{fontSize:12,color:T.muted}}>Supports .csv and .json files</div>
          <input ref={fileRef} type="file" accept=".csv,.json" onChange={handleFile} style={{display:"none"}}/>
        </div>
        <div style={{background:T.inp,border:`1px solid ${T.inpB}`,borderRadius:10,padding:"12px 14px",fontSize:12,color:T.sub,marginBottom:16}}>
          <div style={{fontWeight:700,color:T.text,marginBottom:4}}>CSV format:</div>
          <div style={{fontFamily:"monospace",fontSize:11,color:T.muted}}>Name, Birthday (YYYY-MM-DD), Relation, Email, Phone, Groups, Fav, Note</div>
        </div>
        {err&&<div style={{background:"#fef2f2",border:"1px solid #fecaca",borderRadius:10,padding:"10px 14px",fontSize:13,color:"#dc2626",marginBottom:16}}>⚠ {err}</div>}
        {preview&&(
          <div>
            <div style={{fontWeight:700,fontSize:14,color:T.text,marginBottom:10}}>Preview — {preview.length} record{preview.length!==1?"s":""}:</div>
            <div style={{maxHeight:160,overflowY:"auto",display:"flex",flexDirection:"column",gap:6,marginBottom:16}}>
              {preview.slice(0,8).map((p,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:8,background:T.inp,borderRadius:8,padding:"7px 10px"}}>
                  <span style={{fontSize:13,fontWeight:600,color:T.text}}>{p.name}</span>
                  <span style={{fontSize:12,color:T.sub}}>{fmtDate(p.dob)} · {p.relation}</span>
                </div>
              ))}
              {preview.length>8&&<div style={{fontSize:12,color:T.muted,textAlign:"center"}}>+{preview.length-8} more…</div>}
            </div>
            <button onClick={()=>onImport(preview)} style={{width:"100%",padding:"12px",borderRadius:12,border:"none",background:"linear-gradient(135deg,#10b981,#3b82f6)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:15,fontFamily:"system-ui"}}>Import {preview.length} Birthday{preview.length!==1?"s":""} ✓</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Form Modal ────────────────────────────────────────────────────────────────
const DF={name:"",dob:"",relation:"Friend",email:"",phone:"",reminderDays:[7],notifyVia:["Email"],note:"",emoji:"",groups:[],fav:false,notes:[]};

function FormModal({ editId, form, setForm, onSave, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  const [showEmoji,setShowEmoji]=useState(false);
  const tog=(arr,val)=>arr.includes(val)?arr.filter(x=>x!==val):[...arr,val];
  const iS={width:"100%",padding:"10px 14px",borderRadius:10,border:`1.5px solid ${T.inpB}`,background:T.inp,color:T.text,fontSize:15,boxSizing:"border-box",outline:"none",fontFamily:"system-ui"};
  const lbl=(t,opt)=><div style={{fontSize:13,fontWeight:600,color:T.sub,marginBottom:6}}>{t}{opt&&<span style={{fontWeight:400,color:T.muted}}> (optional)</span>}</div>;

  return(
    <Modal onClose={onClose} T={T} maxW={530}>
      <MHd title={editId?"Edit Birthday":"Add Birthday"} sub={editId?"Update details":"Fill in to save a reminder"} icon="🎂" onClose={onClose} T={T}/>
      <div style={{padding:"20px 26px",display:"flex",flexDirection:"column",gap:16,fontFamily:"system-ui"}}>

        {/* Emoji picker */}
        <div>
          {lbl("Profile Emoji",true)}
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div onClick={()=>setShowEmoji(s=>!s)} style={{width:52,height:52,borderRadius:"50%",background:T.inp,border:`2px dashed ${T.inpB}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,cursor:"pointer",flexShrink:0}}>{form.emoji||<span style={{color:T.muted,fontSize:18}}>+</span>}</div>
            {showEmoji&&<div style={{display:"flex",flexWrap:"wrap",gap:5,flex:1,background:T.card,border:`1px solid ${T.cardB}`,borderRadius:12,padding:8}}>
              <div onClick={()=>{setForm(f=>({...f,emoji:""}));setShowEmoji(false);}} style={{width:30,height:30,borderRadius:6,background:T.inp,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",fontSize:12,color:T.muted}}>✕</div>
              {EMOJIS.map(em=><div key={em} onClick={()=>{setForm(f=>({...f,emoji:em}));setShowEmoji(false);}} style={{width:30,height:30,borderRadius:6,background:form.emoji===em?"#fce7f3":T.inp,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",fontSize:18,border:form.emoji===em?"2px solid #ec4899":"1px solid transparent"}}>{em}</div>)}
            </div>}
          </div>
        </div>

        {/* Name */}
        <div>
          {lbl("Full Name *")}
          <div style={{position:"relative"}}>
            <input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Sarah Johnson" style={{...iS,paddingRight:44}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/>
            <button type="button" onClick={()=>setForm(f=>({...f,fav:!f.fav}))} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:20}}>{form.fav?"❤️":"🤍"}</button>
          </div>
          <div style={{fontSize:11,color:T.muted,marginTop:4}}>Tap the heart to mark as favorite</div>
        </div>

        {/* Date + Relation */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <div>{lbl("Birthday *")}<input type="date" value={form.dob} onChange={e=>setForm(f=>({...f,dob:e.target.value}))} style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/></div>
          <div>{lbl("Relationship")}<select value={form.relation} onChange={e=>setForm(f=>({...f,relation:e.target.value}))} style={{...iS,cursor:"pointer"}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}>{RELATIONS.map(r=><option key={r}>{r}</option>)}</select></div>
        </div>

        {/* Groups */}
        <div>
          {lbl("Groups",true)}
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            {ALL_GROUPS.map(g=>{const a=(form.groups||[]).includes(g);return<button key={g} type="button" onClick={()=>setForm(f=>({...f,groups:tog(f.groups||[],g)}))} style={{padding:"5px 12px",borderRadius:20,border:a?"2px solid #10b981":`1px solid ${T.btnB}`,background:a?"#d1fae5":T.btnBg,color:a?"#065f46":T.sub,fontSize:12,fontWeight:a?700:400,cursor:"pointer"}}>{g}</button>;})}
          </div>
        </div>

        {/* Notify via */}
        <div>
          {lbl("Notify via")}
          <div style={{display:"flex",gap:8}}>
            {NOTIFY_VIA.map(v=>{const a=form.notifyVia.includes(v);return<button key={v} type="button" onClick={()=>setForm(f=>({...f,notifyVia:tog(f.notifyVia,v)}))} style={{flex:1,padding:"9px 6px",borderRadius:10,cursor:"pointer",border:a?"2px solid #f97316":`1.5px solid ${T.btnB}`,background:a?"#fff7ed":T.btnBg,color:a?"#c2410c":T.sub,fontWeight:a?700:500,fontSize:12}}>{v==="Email"?"📧 Email":v==="Phone (SMS)"?"💬 SMS":"💚 WhatsApp"}</button>;})}
          </div>
        </div>

        {form.notifyVia.includes("Email")&&<div>{lbl("Email *")}<input type="email" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} placeholder="sarah@email.com" style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/></div>}
        {(form.notifyVia.includes("Phone (SMS)")||form.notifyVia.includes("WhatsApp"))&&<div>{lbl("Phone *")}<input type="tel" value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="+91 98765 43210" style={iS} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/></div>}

        {/* Reminder days */}
        <div>
          {lbl("Remind me before")}
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {REM_OPTS.map(d=>{const a=form.reminderDays.includes(d);return<button key={d} type="button" onClick={()=>setForm(f=>({...f,reminderDays:tog(f.reminderDays,d)}))} style={{padding:"7px 14px",borderRadius:8,cursor:"pointer",border:a?"2px solid #3b82f6":`1.5px solid ${T.btnB}`,background:a?"#eff6ff":T.btnBg,color:a?"#1d4ed8":T.sub,fontWeight:a?700:500,fontSize:13}}>{d===1?"1 day":`${d} days`}</button>;})}
          </div>
        </div>

        {/* Note */}
        <div>
          {lbl("Quick Note",true)}
          <textarea value={form.note} onChange={e=>setForm(f=>({...f,note:e.target.value}))} placeholder="Gift ideas, memories, favourite things…" rows={3} style={{...iS,resize:"vertical",lineHeight:1.6}} onFocus={e=>e.target.style.borderColor="#f97316"} onBlur={e=>e.target.style.borderColor=T.inpB}/>
        </div>
      </div>
      <div style={{padding:"12px 26px 22px",borderTop:`1px solid ${T.cardB}`,display:"flex",gap:12}}>
        <button onClick={onClose} style={{flex:1,padding:"12px",borderRadius:12,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.btnTx,fontWeight:600,cursor:"pointer",fontSize:15,fontFamily:"system-ui"}}>Cancel</button>
        <button onClick={onSave} style={{flex:2,padding:"12px",borderRadius:12,border:"none",background:"linear-gradient(135deg,#f97316,#ec4899)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:15,boxShadow:"0 4px 14px rgba(249,115,22,.4)",fontFamily:"system-ui"}}>{editId?"Save Changes":"Add Birthday 🎉"}</button>
      </div>
    </Modal>
  );
}

// ── View Modal ────────────────────────────────────────────────────────────────
function ViewModal({ person, people, setPeople, onClose, onEdit, onAI, onCard, onNotes, onSMS }){
  const {dark}=useTh(); const T=tk(dark);
  const cfg=RC[person.relation]||RC.Other;
  const days=daysUntil(person.dob);
  const ms=milestone(person.dob);
  const noteCount=(person.notes||[]).length;
  return(
    <Modal onClose={onClose} T={T} maxW={440}>
      <div style={{background:`linear-gradient(135deg,${cfg.c}18,${cfg.c}06)`,borderRadius:"22px 22px 0 0",padding:"24px 24px 18px",borderBottom:`1px solid ${cfg.c}22`}}>
        <div style={{display:"flex",alignItems:"center",gap:14}}>
          <Av p={person} sz={56}/>
          <div style={{flex:1}}>
            <div style={{display:"flex",alignItems:"center",gap:8}}><div style={{fontWeight:800,fontSize:20,color:T.text}}>{person.name}</div>{person.fav&&<span style={{fontSize:16}}>❤️</span>}</div>
            <div style={{marginTop:5,display:"flex",gap:5,flexWrap:"wrap"}}><Chip rel={person.relation}/>{(person.groups||[]).map(g=><span key={g} style={{fontSize:11,padding:"2px 8px",borderRadius:20,background:"#d1fae5",color:"#065f46"}}>{g}</span>)}</div>
          </div>
          <button onClick={onClose} style={{width:32,height:32,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.card,cursor:"pointer",fontSize:18,color:T.sub}}>×</button>
        </div>
        {ms&&<div style={{marginTop:12,background:"#fffbeb",border:"1px solid #fde68a",borderRadius:10,padding:"8px 12px",fontSize:13,color:"#92400e",fontWeight:600}}>⭐ Milestone — Turning {ms}!</div>}
        <div style={{marginTop:12,display:"flex",alignItems:"center",gap:8}}>
          <DayBadge days={days}/>
          <span style={{fontSize:13,color:T.sub}}>{fmtDate(person.dob)} · Turning {turningAge(person.dob)}</span>
        </div>
      </div>
      <div style={{padding:"16px 24px",display:"flex",flexDirection:"column",gap:11,fontFamily:"system-ui"}}>
        {[["⭐","Zodiac",zodiac(person.dob)],["🎂","Age",`${turningAge(person.dob)} years old`],...(person.email?[["📧","Email",person.email]]:[]),...(person.phone?[["📱","Phone",person.phone]]:[]),["🔔","Reminders",(person.notifyVia?.join(" & ")||"—")+" · "+(person.reminderDays?.map(d=>`${d}d`).join(", ")||"—")+" before"],...(person.note?[["💬","Note",person.note]]:[])].map(([ic,lb,vl])=>(
          <div key={lb} style={{display:"flex",gap:12,alignItems:"flex-start"}}>
            <span style={{fontSize:16,flexShrink:0,marginTop:1}}>{ic}</span>
            <div><div style={{fontSize:10,fontWeight:700,color:T.muted,textTransform:"uppercase",letterSpacing:.6}}>{lb}</div><div style={{fontSize:14,color:T.text,marginTop:2}}>{vl}</div></div>
          </div>
        ))}
      </div>
      <div style={{padding:"0 24px 22px",display:"flex",gap:7,flexWrap:"wrap"}}>
        {person.phone && <button onClick={()=>{onClose();onSMS(person);}} style={{flex:1,padding:"9px",borderRadius:10,border:"none",background:"linear-gradient(135deg,#10b981,#059669)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>📱 SMS</button>}
        <button onClick={()=>{onClose();onEdit(person);}} style={{flex:1,padding:"9px",borderRadius:10,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.btnTx,fontWeight:600,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>✏️ Edit</button>
        <button onClick={()=>{onClose();onAI(person);}} style={{flex:1,padding:"9px",borderRadius:10,border:"none",background:"linear-gradient(135deg,#8b5cf6,#ec4899)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>🤖 AI</button>
        <button onClick={()=>{onClose();onCard(person);}} style={{flex:1,padding:"9px",borderRadius:10,border:"none",background:"linear-gradient(135deg,#f97316,#f59e0b)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>🎨 Card</button>
        <button onClick={()=>{onClose();onNotes(person);}} style={{flex:1,padding:"9px",borderRadius:10,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.btnTx,fontWeight:600,cursor:"pointer",fontSize:13,fontFamily:"system-ui"}}>📝 Notes{noteCount>0?` (${noteCount})`:""}</button>
      </div>
    </Modal>
  );
}

// ── Delete Modal ──────────────────────────────────────────────────────────────
function DeleteModal({ onConfirm, onClose }){
  const {dark}=useTh(); const T=tk(dark);
  return(
    <Modal onClose={onClose} T={T} maxW={340}>
      <div style={{padding:"32px 28px",textAlign:"center",fontFamily:"system-ui"}}>
        <div style={{width:68,height:68,borderRadius:"50%",background:"#fce7f3",border:"1px solid #fbcfe8",display:"flex",alignItems:"center",justifyContent:"center",fontSize:30,margin:"0 auto 18px"}}>🗑️</div>
        <div style={{fontWeight:800,fontSize:19,color:T.text,marginBottom:8}}>Remove birthday?</div>
        <div style={{fontSize:14,color:T.sub,lineHeight:1.6,marginBottom:24}}>This person and all their notes will be removed permanently.</div>
        <div style={{display:"flex",gap:12}}>
          <button onClick={onClose} style={{flex:1,padding:"12px",borderRadius:12,border:`1.5px solid ${T.btnB}`,background:T.btnBg,color:T.btnTx,fontWeight:600,cursor:"pointer",fontSize:14}}>Cancel</button>
          <button onClick={onConfirm} style={{flex:1,padding:"12px",borderRadius:12,border:"none",background:"linear-gradient(135deg,#ec4899,#ef4444)",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:14}}>Yes, Remove</button>
        </div>
      </div>
    </Modal>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
function Dashboard({ user, onLogout, fetchWithAuth }){
  const {dark,toggle}=useTh(); const T=tk(dark);
  const [people,setPeople]=useState([]);
  const [spend,setSpend]=useState({});
  const [dataLoaded, setDataLoaded]=useState(false);
  const [form,setForm]=useState(DF);
  const [editId,setEditId]=useState(null);
  const [tab,setTab]=useState("list");
  const [search,setSearch]=useState("");
  const [relF,setRelF]=useState("All");
  const [grpF,setGrpF]=useState("All");
  const [sortBy,setSortBy]=useState("upcoming");
  const [toast,setToast]=useState(null);
  const [modal,setModal]=useState(null); // null | "form" | "view" | "delete" | "ai" | "notif" | "spend" | "analytics" | "notes" | "card" | "import"
  const [target,setTarget]=useState(null);
  const [userMenu,setUserMenu]=useState(false);
  const [exportMenu,setExportMenu]=useState(false);

  useEffect(()=>{
    fetchWithAuth(API_BASE + '/api/data').then(async r=>{
      if(!r.ok){
        console.error("Failed to load user data:", r.status);
        return;
      }
      const d = await r.json();
      if(Array.isArray(d.people)) setPeople(d.people);
      if(d.spend && typeof d.spend === 'object') setSpend(d.spend);
      setDataLoaded(true);
    }).catch(e=>{ console.error("Network error fetching data:", e); });
  }, []);

  useEffect(()=>{
    if(dataLoaded) {
      fetchWithAuth(API_BASE + '/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ people, spend }) });
    }
  }, [people, spend, dataLoaded]);

  const toast$ = useCallback((msg,type="success")=>{ setToast({msg,type}); setTimeout(()=>setToast(null),3200); },[]);

  const openAdd=()=>{ setForm(DF); setEditId(null); setModal("form"); };
  const openEdit=p=>{ setForm({...DF,...p,reminderDays:p.reminderDays||[7],notifyVia:p.notifyVia||["Email"],groups:p.groups||[],notes:p.notes||[]}); setEditId(p.id); setModal("form"); };
  const close=()=>{ setModal(null); setTarget(null); };

  const saveForm=()=>{
    if(!form.name.trim()||!form.dob){ toast$("Name and birthday are required.","error"); return; }
    if(form.notifyVia.includes("Email")&&!form.email){ toast$("Email required for email reminders.","error"); return; }
    if((form.notifyVia.includes("Phone (SMS)")||form.notifyVia.includes("WhatsApp"))&&!form.phone){ toast$("Phone required for SMS/WhatsApp.","error"); return; }
    if(!editId){
      const dup=people.find(p=>p.name.toLowerCase()===form.name.trim().toLowerCase()&&p.dob===form.dob);
      if(dup){ toast$(`⚠ ${form.name} might already be saved!`,"warn"); }
    }
    if(editId){ setPeople(prev=>prev.map(p=>p.id===editId?{...form,id:editId}:p)); toast$("Updated successfully!"); }
    else{ setPeople(prev=>[...prev,{...form,id:Date.now().toString()}]); toast$("Birthday added! 🎉"); }
    close();
  };

  const deletePerson=()=>{ setPeople(prev=>prev.filter(p=>p.id!==target?.id)); close(); toast$("Removed.","info"); };
  const toggleFav=(id,e)=>{ e.stopPropagation(); setPeople(prev=>prev.map(p=>p.id===id?{...p,fav:!p.fav}:p)); };

  const doImport=imported=>{
    const existing=new Set(people.map(p=>`${p.name.toLowerCase()}|${p.dob}`));
    const fresh=imported.filter(p=>!existing.has(`${p.name.toLowerCase()}|${p.dob}`));
    setPeople(prev=>[...prev,...fresh]);
    toast$(`Imported ${fresh.length} new birthday${fresh.length!==1?"s":""}! (${imported.length-fresh.length} duplicates skipped)${fresh.length===0?"":" ✓"}`,"success");
    close();
  };

  const allGroups=useMemo(()=>{ const s=new Set(people.flatMap(p=>p.groups||[])); return["All",...Array.from(s)]; },[people]);

  const filtered=useMemo(()=>{
    let list=people.filter(p=>
      p.name.toLowerCase().includes(search.toLowerCase())&&
      (relF==="All"||p.relation===relF)&&
      (grpF==="All"||(p.groups||[]).includes(grpF))
    );
    if(sortBy==="upcoming") list=[...list].sort((a,b)=>daysUntil(a.dob)-daysUntil(b.dob));
    else if(sortBy==="name")    list=[...list].sort((a,b)=>a.name.localeCompare(b.name));
    else if(sortBy==="fav")     list=[...list].sort((a,b)=>(b.fav?1:0)-(a.fav?1:0));
    else                        list=[...list].sort((a,b)=>a.relation.localeCompare(b.relation));
    return list;
  },[people,search,relF,grpF,sortBy]);

  const notifCount=people.filter(p=>daysUntil(p.dob)<=14).length;
  const ini=user.name.trim().split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase();

  const CardRow=({ p })=>{
    const days=daysUntil(p.dob); const ms=milestone(p.dob);
    return(
      <div onClick={()=>{ setTarget(p); setModal("view"); }} className="card-row card-row-item"
        style={{background:T.card,borderRadius:14,border:days===0?`2px solid #f97316`:`1px solid ${T.cardB}`,padding:"13px 15px",display:"flex",alignItems:"center",gap:12,cursor:"pointer",boxShadow:T.sh,transition:"box-shadow .15s"}}
        onMouseEnter={e=>e.currentTarget.style.boxShadow=T.shHov} onMouseLeave={e=>e.currentTarget.style.boxShadow=T.sh}>
        <Av p={p}/>
        <div style={{flex:1,minWidth:0}}>
          <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
            <span style={{fontWeight:700,fontSize:15,color:T.text}}>{p.name}</span>
            {p.fav&&<span style={{fontSize:13}}>❤️</span>}
            {ms&&<span style={{fontSize:10,background:"#fef3c7",color:"#92400e",borderRadius:20,padding:"1px 7px",border:"1px solid #fde68a",fontWeight:700}}>⭐{ms}</span>}
            <Chip rel={p.relation}/>
            {(p.notes||[]).length>0&&<span style={{fontSize:10,background:"#eff6ff",color:"#1d4ed8",borderRadius:20,padding:"1px 7px",border:"1px solid #bfdbfe"}}>📝{(p.notes||[]).length}</span>}
          </div>
          <div style={{fontSize:12,color:T.sub,marginTop:3}}>{fmtDate(p.dob)} · Turns {turningAge(p.dob)} · {zodiac(p.dob)}</div>
          <div style={{fontSize:11,color:T.muted,marginTop:1}}>{p.notifyVia?.join(" & ")} · {p.reminderDays?.map(d=>`${d}d`).join(", ")} before</div>
        </div>
        <div className="card-row-actions" style={{display:"flex",alignItems:"center",gap:6,flexShrink:0}}>
          <DayBadge days={days}/>
          <button onClick={e=>toggleFav(p.id,e)} style={{background:p.fav?"#fef2f2":T.btnBg,border:`1px solid ${p.fav?"#fecaca":T.btnB}`,borderRadius:8,padding:"5px 8px",cursor:"pointer",fontSize:13}}>{p.fav?"❤️":"🤍"}</button>
          <button onClick={e=>{e.stopPropagation();openEdit(p);}} style={{background:T.btnBg,border:`1px solid ${T.btnB}`,borderRadius:8,padding:"5px 10px",cursor:"pointer",fontSize:12,color:T.btnTx,fontWeight:500}}>Edit</button>
          <button onClick={e=>{e.stopPropagation();setTarget(p);setModal("delete");}} style={{background:"#fdf2f8",border:"1px solid #fbcfe8",borderRadius:8,padding:"5px 9px",cursor:"pointer",fontSize:12,color:"#db2777"}}>✕</button>
        </div>
      </div>
    );
  };

  return(
    <div style={{fontFamily:"system-ui,-apple-system,sans-serif",minHeight:"100vh",background:T.bg,transition:"background .3s"}}>
      <Toaster t={toast}/>

      {/* ── Header ── */}
      <div className="hdr-container" style={{background:T.hdrBg,borderBottom:`1px solid ${T.hdrB}`,padding:"0 18px",position:"sticky",top:0,zIndex:50,transition:"background .3s"}}>
        <div className="hdr-content" style={{maxWidth:980,margin:"0 auto",display:"flex",alignItems:"center",justifyContent:"space-between",height:60}}>
          <div style={{display:"flex",alignItems:"center",gap:9}}>
            <div style={{width:34,height:34,borderRadius:9,background:"linear-gradient(135deg,#f97316,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:17}}>🎂</div>
            <span style={{fontWeight:800,fontSize:18,color:T.text,letterSpacing:-.5}}>BirthdayKeeper</span>
          </div>
          <div className="hdr-actions" style={{display:"flex",alignItems:"center",gap:6}}>
            {/* Analytics */}
            <button onClick={()=>setModal("analytics")} title="Analytics" style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>📊</button>
            {/* Spending */}
            <button onClick={()=>setModal("spend")} title="Spending Tracker" style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>💰</button>
            {/* Import */}
            <button onClick={()=>setModal("import")} title="Import" style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>📥</button>
            {/* Export menu */}
            <div style={{position:"relative"}}>
              <button onClick={()=>setExportMenu(s=>!s)} title="Export" style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>📤</button>
              {exportMenu&&(
                <div style={{position:"absolute",right:0,top:"calc(100%+6px)",background:T.card,borderRadius:12,border:`1px solid ${T.cardB}`,boxShadow:"0 12px 40px rgba(0,0,0,.18)",zIndex:200,minWidth:170,overflow:"hidden",marginTop:6}}>
                  {[["📄 Export CSV",()=>{dlCSV(people);setExportMenu(false);}],["📋 Export JSON",()=>{dlJSON(people);setExportMenu(false);}],["📅 Google Calendar (.ics)",()=>{dlICS(people);setExportMenu(false);}]].map(([l,a])=>(
                    <button key={l} onClick={a} style={{width:"100%",padding:"11px 16px",border:"none",background:"none",color:T.text,fontWeight:500,cursor:"pointer",fontSize:13,textAlign:"left",fontFamily:"system-ui"}}>{l}</button>
                  ))}
                </div>
              )}
            </div>
            {/* Dark mode */}
            <button onClick={toggle} title="Toggle dark mode" style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>{dark?"☀️":"🌙"}</button>
            {/* Notifications */}
            <div style={{position:"relative"}}>
              <button onClick={()=>setModal(modal==="notif"?null:"notif")} style={{width:34,height:34,borderRadius:8,border:`1px solid ${T.btnB}`,background:modal==="notif"?"#fff7ed":T.btnBg,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center"}}>🔔</button>
              {notifCount>0&&<div style={{position:"absolute",top:-5,right:-5,width:18,height:18,borderRadius:"50%",background:"#ef4444",color:"#fff",fontSize:10,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",border:"2px solid "+T.hdrBg}}>{notifCount}</div>}
            </div>
            {/* Add button */}
            <button onClick={openAdd} style={{background:"linear-gradient(135deg,#f97316,#ec4899)",color:"#fff",border:"none",borderRadius:9,padding:"8px 16px",fontWeight:700,fontSize:14,cursor:"pointer",boxShadow:"0 4px 12px rgba(249,115,22,.3)",fontFamily:"system-ui"}}>+ Add</button>
            {/* User menu */}
            <div style={{position:"relative"}}>
              <button onClick={()=>setUserMenu(s=>!s)} style={{display:"flex",alignItems:"center",gap:6,background:T.btnBg,border:`1px solid ${T.btnB}`,borderRadius:9,padding:"5px 10px",cursor:"pointer"}}>
                <div style={{width:26,height:26,borderRadius:"50%",background:"linear-gradient(135deg,#f97316,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,color:"#fff"}}>{ini}</div>
                <span style={{fontSize:13,fontWeight:600,color:T.text,maxWidth:70,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user.name.split(" ")[0]}</span>
              </button>
              {userMenu&&(
                <div style={{position:"absolute",right:0,top:"calc(100%+8px)",background:T.card,borderRadius:14,border:`1px solid ${T.cardB}`,boxShadow:"0 12px 40px rgba(0,0,0,.18)",minWidth:210,zIndex:200,overflow:"hidden"}}>
                  <div style={{padding:"14px 16px",borderBottom:`1px solid ${T.cardB}`}}>
                    <div style={{fontWeight:700,fontSize:14,color:T.text}}>{user.name}</div>
                    <div style={{fontSize:12,color:T.muted}}>{user.email}</div>
                    <div style={{fontSize:12,color:T.muted,marginTop:2}}>{people.length} birthday{people.length!==1?"s":""} saved</div>
                  </div>
                  <div style={{padding:8}}>
                    <button onClick={()=>{setUserMenu(false);clearSession();onLogout();}} style={{width:"100%",padding:"10px 12px",borderRadius:8,border:"none",background:"#fef2f2",color:"#dc2626",fontWeight:600,cursor:"pointer",fontSize:14,textAlign:"left",fontFamily:"system-ui"}}>Sign out</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Click-away overlays */}
      {(userMenu||exportMenu||modal==="notif")&&<div style={{position:"fixed",inset:0,zIndex:49}} onClick={()=>{setUserMenu(false);setExportMenu(false);if(modal==="notif")setModal(null);}}/>}

      {/* Notification center (positioned panel, not full modal) */}
      {modal==="notif"&&<NotifCenter people={people} onClose={()=>setModal(null)} onView={p=>{setTarget(p);setModal("view");}}/>}

      <div style={{maxWidth:980,margin:"0 auto",padding:"22px 16px"}}>
        {/* Stats */}
        <div className="stats-grid" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:10,marginBottom:22}}>
          {[
            {l:"Total",v:people.length,ic:"👥",c:"#3b82f6"},
            {l:"This Month",v:people.filter(p=>parseInt(p.dob.split("-")[1])===new Date().getMonth()+1).length,ic:"📅",c:"#8b5cf6"},
            {l:"Next 7 Days",v:people.filter(p=>daysUntil(p.dob)<=7).length,ic:"⚡",c:"#ec4899"},
            {l:"Milestones",v:people.filter(p=>milestone(p.dob)).length,ic:"⭐",c:"#f59e0b"},
            {l:"Favorites",v:people.filter(p=>p.fav).length,ic:"❤️",c:"#ef4444"},
          ].map(s=>(
            <div key={s.l} style={{background:T.card,borderRadius:12,border:`1px solid ${T.cardB}`,padding:"12px 14px",display:"flex",alignItems:"center",gap:9,boxShadow:T.sh}}>
              <div style={{width:38,height:38,borderRadius:9,background:dark?"rgba(255,255,255,.06)":"rgba(0,0,0,.04)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:17}}>{s.ic}</div>
              <div><div style={{fontSize:22,fontWeight:800,color:s.c,lineHeight:1}}>{s.v}</div><div style={{fontSize:11,color:T.muted,marginTop:1}}>{s.l}</div></div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="tabs-container" style={{display:"flex",gap:3,marginBottom:18,background:T.tabBg,borderRadius:11,padding:3,width:"fit-content"}}>
          {[["list","All"],["upcoming","Upcoming"],["calendar","Calendar"],["favorites","❤️ Favs"], ["sms","📱 SMS Logs"]].map(([id,lbl])=>(
            <button key={id} onClick={()=>setTab(id)} style={{padding:"7px 15px",borderRadius:8,border:"none",background:tab===id?T.tabAct:"transparent",color:tab===id?T.text:T.muted,fontWeight:tab===id?700:500,cursor:"pointer",fontSize:13,boxShadow:tab===id?T.sh:"none",fontFamily:"system-ui",transition:"all .15s"}}>{lbl}</button>
          ))}
        </div>

        {/* ── All Birthdays Tab ── */}
        {tab==="list"&&(
          <>
            <div className="filters-container" style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
              <input placeholder="Search by name…" value={search} onChange={e=>setSearch(e.target.value)} style={{flex:1,minWidth:130,padding:"9px 14px",borderRadius:9,border:`1.5px solid ${T.inpB}`,background:T.card,color:T.text,fontSize:14,outline:"none",fontFamily:"system-ui"}}/>
              <div className="filters-row-selects" style={{display:"flex",gap:8,flexWrap:"wrap",flex:2}}>
                <select value={relF} onChange={e=>setRelF(e.target.value)} style={{padding:"9px 12px",borderRadius:9,border:`1.5px solid ${T.inpB}`,background:T.card,color:T.text,fontSize:14,outline:"none"}}>
                  <option value="All">All Relations</option>
                  {RELATIONS.map(r=><option key={r}>{r}</option>)}
                </select>
                {allGroups.length>1&&<select value={grpF} onChange={e=>setGrpF(e.target.value)} style={{padding:"9px 12px",borderRadius:9,border:`1.5px solid ${T.inpB}`,background:T.card,color:T.text,fontSize:14,outline:"none"}}>
                  {allGroups.map(g=><option key={g}>{g}</option>)}
                </select>}
                <select value={sortBy} onChange={e=>setSortBy(e.target.value)} style={{padding:"9px 12px",borderRadius:9,border:`1.5px solid ${T.inpB}`,background:T.card,color:T.text,fontSize:14,outline:"none"}}>
                  <option value="upcoming">Sort: Upcoming</option>
                  <option value="name">Sort: Name</option>
                  <option value="fav">Sort: Favorites</option>
                  <option value="relation">Sort: Relation</option>
                </select>
              </div>
            </div>
            {filtered.length===0?(
              <div style={{textAlign:"center",padding:"70px 20px"}}>
                <div style={{fontSize:52,marginBottom:12}}>🎈</div>
                <div style={{fontSize:18,fontWeight:700,color:T.text,marginBottom:6}}>{people.length===0?"No birthdays yet":"No results found"}</div>
                <div style={{fontSize:14,color:T.muted}}>{people.length===0?'Tap "+ Add" to get started':"Try adjusting your filters"}</div>
              </div>
            ):(
              <div style={{display:"flex",flexDirection:"column",gap:8}}>{filtered.map(p=><CardRow key={p.id} p={p}/>)}</div>
            )}
          </>
        )}

        {/* ── Upcoming Tab ── */}
        {tab==="upcoming"&&(
          <div>
            {[{label:"Today 🎂",fn:d=>d===0},{label:"Next 7 days",fn:d=>d>0&&d<=7},{label:"Next 30 days",fn:d=>d>7&&d<=30}].map(({label,fn})=>{
              const grp=people.filter(p=>fn(daysUntil(p.dob))).sort((a,b)=>daysUntil(a.dob)-daysUntil(b.dob));
              if(!grp.length) return null;
              return(
                <div key={label} style={{marginBottom:22}}>
                  <div style={{fontWeight:700,fontSize:11,color:T.muted,textTransform:"uppercase",letterSpacing:.9,marginBottom:10}}>{label}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:7}}>
                    {grp.map(p=>(
                      <div key={p.id} onClick={()=>{setTarget(p);setModal("view");}} className="upcoming-card" style={{background:T.card,borderRadius:12,border:`1px solid ${T.cardB}`,padding:"11px 14px",display:"flex",alignItems:"center",gap:11,cursor:"pointer",boxShadow:T.sh,transition:"box-shadow .15s"}} onMouseEnter={e=>e.currentTarget.style.boxShadow=T.shHov} onMouseLeave={e=>e.currentTarget.style.boxShadow=T.sh}>
                        <Av p={p} sz={40}/>
                        <div style={{flex:1}}><div style={{fontWeight:700,fontSize:14,color:T.text}}>{p.name}{p.fav?" ❤️":""}{milestone(p.dob)?` ⭐ Turning ${milestone(p.dob)}`:""}</div><div style={{fontSize:12,color:T.sub}}>{fmtDate(p.dob)} · {p.relation}</div></div>
                        <DayBadge days={daysUntil(p.dob)}/>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {!people.some(p=>daysUntil(p.dob)<=30)&&<div style={{textAlign:"center",padding:"60px 20px"}}><div style={{fontSize:44,marginBottom:10}}>🎉</div><div style={{fontWeight:700,color:T.text}}>No birthdays in the next 30 days</div></div>}
          </div>
        )}

        {/* ── Calendar Tab ── */}
        {tab==="calendar"&&(
          <div style={{display:"flex",flexDirection:"column",gap:20}}>
            {Array.from({length:12},(_,i)=>i+1).map(month=>{
              const mp=people.filter(p=>parseInt(p.dob.split("-")[1])===month).sort((a,b)=>parseInt(a.dob.split("-")[2])-parseInt(b.dob.split("-")[2]));
              const mName=new Date(2000,month-1).toLocaleDateString("en-US",{month:"long"});
              const isCur=month===new Date().getMonth()+1;
              const cfg2=RC.Other;
              return(
                <div key={month}>
                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
                    <div style={{fontWeight:700,fontSize:15,color:isCur?"#f97316":T.text}}>{mName}</div>
                    {isCur&&<span style={{fontSize:11,background:"#fff7ed",color:"#c2410c",borderRadius:20,padding:"1px 8px",border:"1px solid #fed7aa",fontWeight:600}}>Now</span>}
                    <span style={{fontSize:12,color:T.muted}}>{mp.length} birthday{mp.length!==1?"s":""}</span>
                  </div>
                  {mp.length===0?<div style={{fontSize:13,color:dark?"#334155":"#d1d5db",paddingLeft:6}}>None</div>:(
                    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                      {mp.map(p=>{
                        const c2=RC[p.relation]||RC.Other;
                        const [,,day]=p.dob.split("-");
                        return(
                          <div key={p.id} onClick={()=>{setTarget(p);setModal("view");}} className="cal-card" style={{background:T.card,borderLeft:`3px solid ${c2.c}`,border:`1px solid ${c2.c}22`,borderLeftWidth:3,borderRadius:10,padding:"10px 13px",cursor:"pointer",minWidth:140,boxShadow:T.sh,transition:"box-shadow .15s"}} onMouseEnter={e=>e.currentTarget.style.boxShadow=T.shHov} onMouseLeave={e=>e.currentTarget.style.boxShadow=T.sh}>
                            {p.emoji&&<div style={{fontSize:18,marginBottom:3}}>{p.emoji}</div>}
                            <div style={{fontWeight:600,fontSize:14,color:T.text}}>{p.name}{p.fav?" ❤️":""}</div>
                            <div style={{fontSize:12,color:T.sub,margin:"2px 0"}}>{mName} {parseInt(day)}</div>
                            <Chip rel={p.relation}/>
                            {milestone(p.dob)&&<div style={{fontSize:11,color:"#d97706",marginTop:4,fontWeight:600}}>⭐ Turning {milestone(p.dob)}</div>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── SMS Logs Tab ── */}
        {tab==="sms"&&(
          <SMSLogs fetchWithAuth={fetchWithAuth} onToast={toast$} />
        )}

        {/* ── Favorites Tab ── */}
        {tab==="favorites"&&(
          <div>
            {people.filter(p=>p.fav).length===0?(
              <div style={{textAlign:"center",padding:"70px 20px"}}>
                <div style={{fontSize:52,marginBottom:12}}>🤍</div>
                <div style={{fontSize:18,fontWeight:700,color:T.text,marginBottom:6}}>No favorites yet</div>
                <div style={{fontSize:14,color:T.muted}}>Tap the ❤️ on any card to add them here</div>
              </div>
            ):(
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {people.filter(p=>p.fav).sort((a,b)=>daysUntil(a.dob)-daysUntil(b.dob)).map(p=><CardRow key={p.id} p={p}/>)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── All Modals ── */}
      {modal==="form"&&<FormModal editId={editId} form={form} setForm={setForm} onSave={saveForm} onClose={close}/>}
      {modal==="view"&&target&&<ViewModal person={target} people={people} setPeople={setPeople} onClose={close} onEdit={p=>{close();openEdit(p);}} onAI={p=>{setTarget(p);setModal("ai");}} onCard={p=>{setTarget(p);setModal("card");}} onNotes={p=>{setTarget(p);setModal("notes");}} onSMS={p=>{setTarget(p);setModal("sms");}}/>}
      {modal==="delete"&&target&&<DeleteModal onConfirm={deletePerson} onClose={close}/>}
      {modal==="ai"&&target&&<AIPanel person={target} onClose={close}/>}
      {modal==="card"&&target&&<CardPreview person={target} onClose={close}/>}
      {modal==="notes"&&target&&<NotesPanel person={target} people={people} setPeople={setPeople} onClose={close}/>}
      {modal==="sms"&&target&&<SmsModal person={target} fetchWithAuth={fetchWithAuth} onClose={close} onToast={toast$}/>}
      {modal==="spend"&&<SpendingPanel people={people} spend={spend} setSpend={setSpend} onClose={close}/>}
      {modal==="analytics"&&<AnalyticsPanel people={people} spend={spend} onClose={close}/>}
      {modal==="import"&&<ImportModal onImport={doImport} onClose={close}/>}
    </div>
  );
}

// ── SMS & WhatsApp Components ────────────────────────────────────────────────
function SMSLogs({ fetchWithAuth, onToast }){
  const {dark}=useTh(); const T=tk(dark);
  const [logs, setLogs] = useState([]);
  const [providers, setProviders] = useState({});
  const [showGuide, setShowGuide] = useState(false);
  const [runningCron, setRunningCron] = useState(false);

  const fetchLogs = useCallback(() => {
    fetchWithAuth(API_BASE + '/api/sms/logs').then(res=>res.json()).then(data=>{
      if(data.logs) setLogs(data.logs);
    }).catch(console.error);
  }, [fetchWithAuth]);

  useEffect(()=>{
    fetchLogs();
    fetchWithAuth(API_BASE + '/api/sms/providers').then(res=>res.json()).then(data=>{
      if(data.providers) setProviders(data.providers);
    }).catch(console.error);
  },[fetchLogs, fetchWithAuth]);

  const runCronNow = async () => {
    setRunningCron(true);
    try {
      const res = await fetchWithAuth(API_BASE + '/api/test-cron', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        onToast?.(`Checked & processed! Sent ${data.count || 0} reminder notification(s)! 🎉`, "success");
        fetchLogs();
      } else {
        onToast?.(`Check failed: ${data.error || 'Server error'}`, "error");
      }
    } catch (e) {
      onToast?.("Network error triggering reminders check", "error");
    }
    setRunningCron(false);
  };

  return (
    <div style={{background:T.card,borderRadius:24,padding:"26px 30px",boxShadow:T.sh,minHeight:400,fontFamily:"system-ui"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20,flexWrap:"wrap",gap:10}}>
        <div>
          <h2 style={{margin:0,fontSize:22,color:T.text,display:"flex",alignItems:"center",gap:8}}>
            <span>💬 Notification Center & Logs</span>
          </h2>
          <div style={{fontSize:13,color:T.muted,marginTop:4}}>Live tracking for daily automated cron reminders and direct messages</div>
        </div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <button onClick={runCronNow} disabled={runningCron} style={{padding:"10px 18px",borderRadius:12,border:"none",background:runningCron?"#cbd5e1":"linear-gradient(135deg,#10b981,#059669)",color:"#fff",fontWeight:700,cursor:runningCron?"not-allowed":"pointer",fontSize:13,boxShadow:runningCron?"none":"0 4px 12px rgba(16,185,129,.35)",display:"flex",alignItems:"center",gap:6}}>
            <span>{runningCron ? "⏳ Checking..." : "⚡ Check & Send Reminders Now"}</span>
          </button>
          <button onClick={()=>setShowGuide(s=>!s)} style={{padding:"10px 16px",borderRadius:12,border:`1.5px solid ${T.btnB}`,background:showGuide?"#fff7ed":T.btnBg,color:showGuide?"#c2410c":T.sub,fontWeight:700,cursor:"pointer",fontSize:13}}>
            {showGuide?"✕ Hide Alternatives Guide":"⚙️ Providers & Guide"}
          </button>
        </div>
      </div>

      {/* Provider Status Cards */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:14,marginBottom:20}}>
        <div style={{background:dark?"#1e293b":"#f8fafc",border:`1.5px solid ${providers.email ? '#10b981' : T.inpB}`,borderRadius:16,padding:"14px 16px",display:"flex",flexDirection:"column",gap:6}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <span style={{fontSize:22}}>📧</span>
            <span style={{fontSize:11,fontWeight:800,padding:"3px 10px",borderRadius:20,background:providers.email?"#d1fae5":"#f3f4f6",color:providers.email?"#065f46":"#6b7280"}}>{providers.email?"ACTIVE":"NOT SET"}</span>
          </div>
          <div style={{fontWeight:800,fontSize:14,color:T.text,marginTop:4}}>Email Alerts (Nodemailer)</div>
          <div style={{fontSize:12,color:T.muted,lineHeight:1.4}}>Automated daily reminder emails sent to contacts & owner inbox via SMTP.</div>
        </div>

        <div style={{background:dark?"#1e293b":"#f8fafc",border:`1.5px solid ${providers.telegram ? '#10b981' : T.inpB}`,borderRadius:16,padding:"14px 16px",display:"flex",flexDirection:"column",gap:6}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <span style={{fontSize:22}}>✈️</span>
            <span style={{fontSize:11,fontWeight:800,padding:"3px 10px",borderRadius:20,background:providers.telegram?"#d1fae5":"#f3f4f6",color:providers.telegram?"#065f46":"#6b7280"}}>{providers.telegram?"ACTIVE":"NOT SET"}</span>
          </div>
          <div style={{fontWeight:800,fontSize:14,color:T.text,marginTop:4}}>Telegram Push Alerts</div>
          <div style={{fontSize:12,color:T.muted,lineHeight:1.4}}>Instant automated mobile notifications delivered to your Telegram app.</div>
        </div>
      </div>

      {/* Guide Banner */}
      {showGuide && (
        <div style={{background:dark?"#1e293b":"#fffbeb",border:"1px solid #fde68a",borderRadius:16,padding:"18px 22px",marginBottom:24,fontSize:13,lineHeight:1.7,color:T.text}}>
          <div style={{fontWeight:800,fontSize:15,color:"#d97706",marginBottom:8}}>✨ Notification Architecture & Best Practices:</div>
          <p style={{margin:"0 0 10px"}}>
            <strong>1. Automated Background Reminders (Zero-Touch):</strong> When the daily morning check runs (or when you click <b>⚡ Check & Send Reminders Now</b>), your app automatically sends customized emails via <code>Nodemailer</code> and instant push notifications via <code>Telegram Bot API</code>.
          </p>
          <p style={{margin:"0 0 10px"}}>
            <strong>2. Instant Direct Click-to-Chat (WhatsApp & SMS):</strong> To avoid DLT restrictions, trial limits, and sandbox verification codes, use the <b>Direct Click-to-Chat buttons</b> (`wa.me` / `sms:`) on any contact card or log entry. They open WhatsApp or your SMS app instantly with the exact birthday wish pre-filled!
          </p>
        </div>
      )}

      {logs.length===0?<div style={{color:T.sub,padding:"30px 0",textAlign:"center"}}>No automated or manual messages sent yet. Use the buttons below or on a person's card to test!</div>:
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          {logs.map(lg=>{
            const isWa = lg.phone.toLowerCase().includes('whatsapp') || lg.status.includes('wa');
            const isErr = lg.status.includes('err') || lg.status.includes('failed');
            const cleanPh = lg.phone.replace(/\D+/g,'');
            return(
              <div key={lg.id} style={{padding:14,borderRadius:14,border:`1px solid ${isErr ? '#fecaca' : T.btnB}`,background:isErr ? (dark?'#450a0a':'#fef2f2') : T.bg,display:"flex",flexDirection:"column",gap:6}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:18}}>{isWa ? "💚" : lg.phone.toLowerCase().includes('email') ? "📧" : "💬"}</span>
                    <span style={{fontWeight:700,color:T.text,fontSize:15}}>{lg.phone}</span>
                  </div>
                  <span style={{fontSize:12,color:T.muted}}>{new Date(lg.created_at).toLocaleString()}</span>
                </div>
                <div style={{color:T.sub,fontSize:14,lineHeight:1.5,whiteSpace:"pre-wrap"}}>{lg.message}</div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6,flexWrap:"wrap",gap:8}}>
                  <span style={{fontSize:11,textTransform:"uppercase",fontWeight:800,padding:"3px 10px",borderRadius:20,background:isErr?"#fee2e2":"#d1fae5",color:isErr?"#dc2626":"#065f46",display:"flex",alignItems:"center",gap:5}}>
                    {isErr ? "✕" : "✓"} Status: {lg.status}
                  </span>
                  {cleanPh && (
                    <div style={{display:"flex",gap:8}}>
                      <a href={`https://wa.me/${cleanPh}?text=${encodeURIComponent(lg.message)}`} target="_blank" rel="noreferrer" style={{fontSize:12,color:"#10b981",fontWeight:700,textDecoration:"none",padding:"4px 10px",borderRadius:8,background:dark?"#064e3b":"#ecfdf5",border:"1px solid #a7f3d0"}}>Open WhatsApp ↗</a>
                      <a href={`sms:${cleanPh}?body=${encodeURIComponent(lg.message)}`} style={{fontSize:12,color:"#3b82f6",fontWeight:700,textDecoration:"none",padding:"4px 10px",borderRadius:8,background:dark?"#1e3a8a":"#eff6ff",border:"1px solid #bfdbfe"}}>Open SMS App ↗</a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      }
    </div>
  );
}

function SmsModal({ person, fetchWithAuth, onClose, onToast }){
  const {dark}=useTh(); const T=tk(dark);
  const age = turningAge(person.dob);
  const [msg, setMsg] = useState(`Happy Birthday ${person.name}! Wishing you a fantastic ${age}th year ahead! 🎉🎂`);
  const [channel, setChannel] = useState(person.notifyVia?.includes("WhatsApp") ? "whatsapp" : person.phone ? "sms" : "email");
  const [sending, setSending] = useState(false);
  const cleanPh = (person.phone || "").replace(/\D+/g, '');

  const sendApi = async () => {
    if(!msg.trim()) return;
    setSending(true);
    try {
      const targetPhone = channel === "whatsapp" ? `wa:${person.phone}` : channel === "telegram" ? `tg:${person.phone}` : channel === "email" ? `Email:${person.email||person.phone}` : person.phone;
      const res = await fetchWithAuth(API_BASE + '/api/sms/send', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ phone: targetPhone, message: msg })
      });
      const data = await res.json();
      if(data.ok) { 
        onToast(`Sent via ${data.status || channel}! 🎉`, "success"); 
        onClose(); 
      }
      else {
        onToast(data.error ? `Send failed: ${data.error}` : `API send failed: ${data.status || 'Check provider keys'}`, "error");
      }
    } catch(e) { 
      onToast("Network/API error while sending", "error"); 
    }
    setSending(false);
  };

  return (
    <Modal onClose={onClose} T={T} maxW={480}>
      <MHd title="Send Birthday Notification" sub={`To ${person.name} · Turning ${age}`} icon="📱" onClose={onClose} T={T}/>
      <div style={{padding:"20px 24px",fontFamily:"system-ui",display:"flex",flexDirection:"column",gap:16}}>
        
        {/* Channel Selector */}
        <div>
          <div style={{fontSize:13,fontWeight:600,color:T.sub,marginBottom:8}}>Select Notification Channel:</div>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            {[
              ["whatsapp", "💚 WhatsApp", person.phone],
              ["sms", "💬 SMS", person.phone],
              ["email", "📧 Email", person.email],
              ["telegram", "✈️ Telegram", person.phone]
            ].map(([id, lbl, avail]) => (
              <button key={id} onClick={()=>avail && setChannel(id)} disabled={!avail} style={{flex:1,padding:"9px 10px",borderRadius:10,border:channel===id?"2px solid #f97316":`1px solid ${T.btnB}`,background:channel===id?"#fff7ed":T.btnBg,color:channel===id?"#c2410c":!avail?T.muted:T.text,fontWeight:channel===id?700:500,cursor:avail?"pointer":"not-allowed",fontSize:13,opacity:avail?1:.5}}>
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Message Editor */}
        <div>
          <div style={{fontSize:13,fontWeight:600,color:T.sub,marginBottom:6}}>Message:</div>
          <textarea placeholder="Write your birthday wish..." value={msg} onChange={e=>setMsg(e.target.value)} style={{width:"100%",boxSizing:"border-box",minHeight:110,padding:12,borderRadius:12,border:`1.5px solid ${T.inpB}`,background:T.inp,color:T.text,fontFamily:"inherit",resize:"vertical",lineHeight:1.6,fontSize:14}}/>
        </div>

        {/* 1. Send via Backend API */}
        <div>
          <button onClick={sendApi} disabled={sending} style={{width:"100%",padding:"13px",borderRadius:12,border:"none",background:"linear-gradient(135deg,#f97316,#ec4899)",color:"#fff",fontWeight:700,cursor:sending?"not-allowed":"pointer",fontSize:15,boxShadow:"0 4px 14px rgba(249,115,22,.35)"}}>
            {sending ? "Sending..." : `⚡ Send via Automated API (${channel.toUpperCase()})`}
          </button>
          <div style={{fontSize:11,color:T.muted,textAlign:"center",marginTop:6}}>Automated API sending for Email & Telegram · Use Direct Links below for instant WhatsApp & SMS</div>
        </div>

        {/* 2. Direct Instant Links Box (Guarantee fallback) */}
        <div style={{background:dark?"#1e293b":"#f8fafc",border:`1px solid ${T.cardB}`,borderRadius:14,padding:"14px 16px"}}>
          <div style={{fontSize:12,fontWeight:700,color:T.text,marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
            <span>✨ 100% Guaranteed Direct Links (No API Keys Needed):</span>
          </div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {cleanPh && (
              <>
                <a href={`https://wa.me/${cleanPh}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" style={{flex:1,textAlign:"center",padding:"10px 12px",borderRadius:10,background:"#10b981",color:"#fff",fontWeight:700,fontSize:13,textDecoration:"none",boxShadow:"0 2px 8px rgba(16,185,129,.3)"}}>
                  👉 Open WhatsApp Web / App ↗
                </a>
                <a href={`sms:${cleanPh}?body=${encodeURIComponent(msg)}`} style={{flex:1,textAlign:"center",padding:"10px 12px",borderRadius:10,background:"#3b82f6",color:"#fff",fontWeight:700,fontSize:13,textDecoration:"none",boxShadow:"0 2px 8px rgba(59,130,246,.3)"}}>
                  👉 Open SMS App ↗
                </a>
              </>
            )}
            {person.email && (
              <a href={`mailto:${person.email}?subject=${encodeURIComponent('Happy Birthday ' + person.name)}&body=${encodeURIComponent(msg)}`} style={{flex:1,textAlign:"center",padding:"10px 12px",borderRadius:10,background:"#8b5cf6",color:"#fff",fontWeight:700,fontSize:13,textDecoration:"none"}}>
                👉 Open Email App ↗
              </a>
            )}
          </div>
        </div>

      </div>
    </Modal>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────
export default function App(){
  const [user,setUser]=useState(()=>getSession());
  const [accessToken,setAccessToken]=useState(()=>ls.get("bk_access_token")||ss.get("bk_access_token")||null);
  const [dark,setDark]=useState(()=>ls.get("bk_dark")||false);
  const toggle=useCallback(()=>setDark(d=>{ ls.set("bk_dark",!d); return !d; }),[]);
  const login=(u, token)=>{ saveSession(u, token); setUser(u); if(token) setAccessToken(token); };
  const logout=()=>{ fetch(API_BASE + '/api/logout',{ method:'POST', credentials:'include'}).catch(()=>{}); clearSession(); setUser(null); setAccessToken(null); };

  async function refreshAccess(){
    try{
      const res = await fetch(API_BASE + '/api/refresh', { method: 'POST', credentials: 'include' });
      if(!res.ok) return null;
      const data = await res.json();
      if(data && data.accessToken){ 
        setAccessToken(data.accessToken); 
        ls.set("bk_access_token", data.accessToken); 
        ss.set("bk_access_token", data.accessToken);
        return data.accessToken; 
      }
      return null;
    }catch(e){ return null; }
  }

  async function fetchWithAuth(url, opts={}){
    opts = { ...opts, credentials: 'include' };
    opts.headers = { ...(opts.headers||{}) };
    let token = accessToken || ls.get("bk_access_token") || ss.get("bk_access_token");
    if(token) opts.headers['Authorization'] = `Bearer ${token}`;
    let r = await fetch(url, opts);
    if(r.status===401){
      const t = await refreshAccess();
      if(t){ opts.headers['Authorization'] = `Bearer ${t}`; r = await fetch(url, opts); }
      else if(user){
        clearSession();
        setUser(null);
        setAccessToken(null);
      }
    }
    return r;
  }

  useEffect(()=>{
    fetch(API_BASE + '/api/me', { credentials: 'include' })
      .then(r=>r.json())
      .then(async data=>{ 
        if(data && data.user){ 
          saveSession(data.user); 
          setUser(data.user); 
          await refreshAccess(); 
        } else if (!user) {
          clearSession();
        }
      })
      .catch(()=>{});
  },[]);
  return(
    <ThemeCtx.Provider value={{dark,toggle}}>
      {user?<Dashboard user={user} onLogout={logout} fetchWithAuth={fetchWithAuth}/>:<AuthPage onLogin={login}/>}
    </ThemeCtx.Provider>
  );
}
