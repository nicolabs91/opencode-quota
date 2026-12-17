// Shared by the desktop sandbox and the web adapter. No platform APIs here.
const labels = {
  main:["Resterend quota","Quota left"], history:["Laatste 7 dagen","Last 7 days"],
  settings:["Instellingen","Settings"], refresh:["Vernieuwen","Refresh"],close:["Sluiten","Close"],
  back:["Terug","Back"], week:["Week","Week"], hours:["5 uur","5 hours"],hour:["u","h"],
  reset:["Reset","Reset"],none:["Geen resettijd","No reset time"],pending:["Reset controleren","Checking reset"],
  login_expired:["Aanmelden","Sign in"],missing:["Niet gekoppeld","Not connected"],
  limited:["Tijdelijk beperkt","Rate limited"],unavailable:["Niet beschikbaar","Unavailable"],
  stale:["Verouderd","Out of date"],offline:["Offline","Offline"],now:["Zojuist","Just now"],
  ago:[" min geleden"," min ago"],language:["Taal","Language"],alerts:["Meldingen","Alerts"],
  palette:["Kleuren","Colors"],standard:["Standaard","Standard"],contrast:["Contrast","Contrast"],
  mono:["Monochroom","Monochrome"],on:["Aan","On"],off:["Uit","Off"],auto:["Automatisch","Automatic"],
  nl:["Nederlands","Nederlands"],en:["English","English"],online:["Online","Online"],
  estimate:["Geschat op over","Est. empty in"],noEstimate:["Geen schatting","No estimate"],
  legend:["Over per dag · oud → nieuw","Left per day · oldest → newest"],
  local:["Qwen lokaal","Local Qwen"],left:["over","left"],loading:["Ophalen…","Loading…"],
  days:["zo ma di wo do vr za","Sun Mon Tue Wed Thu Fri Sat"]
}
const names={openai:"OpenAI",anthropic:"Claude"}
function language(prefs,locale) {
  const lang=prefs.language && prefs.language!=="auto"?prefs.language:locale
  const en=String(lang||"nl").slice(0,2)!=="nl"
  return key=>labels[key]?labels[key][en?1:0]:names[key]||key
}
function duration(ms,t) {
  const minutes=Math.max(1,Math.ceil(ms/60000))
  const hours=Math.floor(minutes/60)
  if(hours>=24)return Math.floor(hours/24)+"d "+hours%24+t("hour")
  return (hours?hours+t("hour")+" ":"")+minutes%60+"m"
}
function time(at,offset,t) {
  const minutes=Math.floor((at+offset(at)*1000)/60000)
  return t("days").split(" ")[(Math.floor(minutes/1440)+4)%7]+" "+
    String(Math.floor(minutes/60)%24).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0")
}
function model(snapshot,locale,now,offset,offline) {
  const prefs=snapshot.prefs||{}
  const t=language(prefs,locale)
  const list=[]
  for(const id of ["openai","anthropic"]){
    if(prefs[id]===false)continue
    const p=(snapshot.providers||[]).find(x=>x.providerId===id)
    const age=p && p.okAtMs?Math.max(0,Math.floor((now-p.okAtMs)/60000)):null
    const fault=offline?"offline":!p?"loading":p.error?p.error.code:age===null||age>=12?"stale":""
    const rows=["five_hour","week"].map(period=>{
      const row=p && p.rows.find(r=>r.window===period)
      const reset=row && row.resetsAt?Date.parse(row.resetsAt):0
      const n=row && row.percentRemaining
      const valid=Number.isFinite(n) && n>=0 && n<=100 && (!reset||reset>now)
      const tone=!valid||fault?0:n<=10?1:n<=25?2:3
      const label=valid?(fault?"~":"")+(n>0&&n<1?"<1":Math.floor(n))+"%":"—"
      const forecast=valid && !fault && row.forecast>now?t("estimate")+" "+duration(row.forecast-now,t):t("noEstimate")
      return {title:t(period==="week"?"week":"hours"),short:period==="week"?"7d":"5"+t("hour"),
        pct:valid?n:0,label,tone,forecast,history:row && row.history || [],
        countdown:reset>now?duration(reset-now,t):"",time:!reset?t("none"):reset<=now?t("pending"):time(reset,offset,t),
        alertKey:p && p.account+":"+period,reset}
    })
    list.push({name:names[id],id,fault,status:fault?t(fault):age?age+t("ago"):t("now"),rows})
  }
  const settings=["language","palette","alerts","openai","anthropic"]
  if(snapshot.hasQwen)settings.push("qwen")
  const qwen=snapshot.qwen
  return {list,t,palette:prefs.palette,settings:settings.map(key=>({
    key,title:key==="qwen"?t("local"):t(key),value:t(typeof prefs[key]==="boolean"?prefs[key]?"on":"off":prefs[key]||"auto")
  })),qwen:qwen?(offline||now-qwen.at>180000?t("stale"):t(qwen.online?"online":"offline")):""}
}
function alerts(snapshot,view,seen) {
  const messages=[]
  if(!snapshot.prefs || !snapshot.prefs.alerts)return messages
  for(const p of view.list)for(const r of p.rows){
    if(!r.tone)continue
    const prev=seen[r.alertKey]
    const threshold=[5,10,20].find(n=>r.pct<=n)
    const fresh=!prev || Math.abs(prev.reset-r.reset)>60000 || r.pct>prev.pct+20
    const low=fresh?100:prev.low
    if(prev && !fresh && threshold && threshold<low){
      messages.push(p.name+" · "+r.title+" · "+r.label+" "+view.t("left"))
    }
    seen[r.alertKey]={reset:r.reset,pct:r.pct,low:Math.min(low,threshold||100)}
  }
  return messages
}
module.exports={model,alerts}
