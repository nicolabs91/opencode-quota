;(()=>{
  if(typeof resolvePageServer!=="function" || typeof readStoredToken!=="function" ||
     typeof authOf!=="function" || resolvePageServer().url?.replace(/\/$/,"")!==location.origin)return
  const bar=document.createElement("aside")
  bar.id = "opencode-quota"
  bar.hidden=true
  const style=document.createElement("style")
  style.textContent=`
    @font-face{font-family:QuotaInter;src:url(/fonts/InterVariable.woff2) format("woff2");font-display:swap}
    html:has(#opencode-quota:not([hidden])) canvas:is([data-rune-canvas],[data-rune-cpu]){
      height:calc(100% - 22px - env(safe-area-inset-bottom))!important;bottom:auto!important}
    #opencode-quota{position:fixed;inset:auto 0 0;z-index:10000;background:var(--bg-deep);color:var(--fg);
      font:12px/1.3 QuotaInter,system-ui,sans-serif;font-variant-numeric:tabular-nums;touch-action:manipulation;
      padding:0 2px env(safe-area-inset-bottom);box-shadow:0 -1px var(--border)}
    #opencode-quota button{cursor:pointer;color:inherit;font:inherit;background:none;border:0;border-radius:6px}
    #opencode-quota button:hover{background:var(--sk-ink)}
    #opencode-quota .panel{position:absolute;bottom:calc(100% + 6px);right:calc(8px + env(safe-area-inset-right));
      width:min(244px,100vw - 16px);height:244px;max-height:calc(100dvh - 40px - env(safe-area-inset-bottom));
      overflow:auto;box-sizing:border-box;background:var(--bg-surface);border:1px solid var(--border);border-radius:13px;
      box-shadow:var(--shadow);padding:9px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:5px}
    #opencode-quota .row{display:flex;justify-content:space-between;align-items:center}
    #opencode-quota .row button{width:26px;height:26px;display:grid;place-items:center}
    #opencode-quota .row b{margin-right:auto;font-size:11.5px}
    #opencode-quota .refresh:disabled svg{animation:quota-spin 1s linear infinite}
    @keyframes quota-spin{to{transform:rotate(360deg)}}
    @media(prefers-reduced-motion:reduce){#opencode-quota .refresh:disabled svg{animation:none;opacity:.5}}
    #opencode-quota .detail{display:grid;gap:5px;border-top:1px solid var(--border);padding-top:6px}
    #opencode-quota .track{display:grid;grid-template-columns:44px 38px auto;align-items:center;font-size:11px;
      background:linear-gradient(to right,var(--ink) var(--pct),var(--border) 0) bottom/100% 3px no-repeat;padding-bottom:5px}
    #opencode-quota .track small{text-align:right;white-space:nowrap}
    #opencode-quota small{font-size:10.5px;color:var(--fg-muted)}
    #opencode-quota .setting{padding:5px 2px}
    #opencode-quota .bars{display:flex;align-items:end;gap:3px;height:18px;margin:0 auto 0 8px}
    #opencode-quota .bars i{width:7px;border-radius:2px;background:var(--fg)}
    #opencode-quota .notice{position:absolute;bottom:calc(100% + 6px);right:8px;
      padding:10px;background:var(--bg-surface);box-shadow:var(--shadow);border-radius:9px}
    #opencode-quota .panel+.notice{bottom:calc(100% + 256px)}
    #opencode-quota .meter{display:flex;align-items:center;gap:3px}
    #opencode-quota strong{color:var(--ink)}
    #opencode-quota .cards{display:flex;justify-content:flex-end;gap:12px;
      padding-right:max(env(safe-area-inset-right),clamp(0px,2vw - 7px,10px))}
    #opencode-quota .card{display:flex;align-items:center;height:22px;gap:7px;padding:0 4px;font-size:11px}
    #opencode-quota .card small{font-size:10px}
    @media(max-width:370px){#opencode-quota .cards{gap:4px}
      #opencode-quota .card{gap:4px;padding:0;font-size:10px}}
  `
  document.head.append(style)
  document.fonts.load("12px QuotaInter").catch(()=>{})
  document.body.append(bar)
  let snapshot={},failed=false,page="",busy=false,last=0,notice="",timer
  const seen={}
  const state=()=>quotaUI.model(snapshot,window.opencodeInitialLocale?.[0]||document.documentElement.lang||navigator.language,
    Date.now(),ms=>-new Date(ms).getTimezoneOffset()*60,failed)
  function add(parent,tag,cls,value){
    const node=document.createElement(tag)
    node.className=cls
    node.textContent=value||""
    parent.append(node)
    return node
  }
  function show(next){page=next;render()}
  function dismiss(){if(page && !bar.hidden)show("")}
  function icon(head,title,path,action,cls=""){
    const btn=add(head,"button",cls)
    btn.title=title
    btn.setAttribute("aria-label",title)
    btn.onclick=action
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg")
    svg.setAttribute("viewBox","0 0 24 24")
    svg.setAttribute("width","16")
    svg.setAttribute("height","16")
    const line=document.createElementNS(svg.namespaceURI,"path")
    for(const [k,v] of Object.entries({d:path,fill:"none",stroke:"currentColor","stroke-width":"1.8",
      "stroke-linecap":"round","stroke-linejoin":"round"}))line.setAttribute(k,v)
    svg.append(line)
    btn.append(svg)
    return btn
  }
  function render(){
    const m=state(),t=m.t
    const light=document.documentElement.dataset.scheme!=="dark"
    const colors=m.palette==="mono"?["var(--fg-muted)","var(--fg)","var(--fg)","var(--fg)"]:
      m.palette==="contrast"?(light?["var(--fg-muted)","#a9074c","#774400","#00599a"]:["var(--fg-muted)","#ffadce","#ffe48a","#93d8ff"]):
      light?["var(--fg-muted)","#bc2637","#965200","#077254"]:["var(--fg-muted)","#ff8792","#ffca70","#68dfb9"]
    bar.setAttribute("aria-label",t("main"))
    const cards=document.createElement("div")
    cards.className="cards"
    const details=document.createElement("section")
    details.className="panel"
    details.setAttribute("aria-label",t(page||"main"))
    const head=add(details,"div","row")
    add(head,"b","",t(page||"main"))
    if(page==="main"){
      icon(head,t("history"),"M4 20V10m8 10V4m8 16v-7",()=>show("history"))
      icon(head,t("settings"),"M3 6h5m5 0h8M3 18h10m5 0h3M8 3v6m8 6v6M3 12h18",()=>show("settings"))
      icon(head,t("refresh"),"M20 10a8.3 8.3 0 1 0 0 5 M20 4v6h-6",()=>load(true),"refresh").disabled=busy
    }else icon(head,t("back"),"M14 5l-7 7 7 7",()=>show("main"))
    icon(head,t("close"),"M6 6l12 12M18 6L6 18",dismiss)
    for(const p of m.list){
      const card=add(cards,"button","card")
      card.setAttribute("aria-expanded",String(!!page))
      card.onclick=()=>show(page?"":"main")
      add(card,"b","caption",p.name+(p.fault?" !":""))
      const detail=add(details,"div","detail")
      const heading=add(detail,"div","row")
      add(heading,"b","",p.name)
      add(heading,"small","",p.status)
      for(const r of p.rows){
        const meter=add(card,"span","meter")
        meter.style.setProperty("--ink",colors[r.tone])
        meter.style.setProperty("--pct",r.pct+"%")
        add(meter,"small","",r.short)
        add(meter,"strong","",r.label)
        if(page==="history"){
          const line=add(detail,"div","row")
          add(line,"small","",r.short)
          const bars=add(line,"div","bars")
          for(const n of r.history){
            const point=add(bars,"i","")
            point.style.height=(n===null?2:Math.max(3,Math.round(n*.17)))+"px"
            if(n===null)point.style.opacity=".2"
            point.title=n===null?"—":Math.floor(n)+"%"
          }
          add(line,"small","",r.forecast)
        }else{
          const track=add(detail,"div","track")
          track.style.cssText=meter.style.cssText
          add(track,"span","",r.title)
          add(track,"strong","",r.label)
          add(track,"small","",(r.countdown?r.countdown+" · ":"")+r.time)
        }
      }
      card.title=t("main")+" · "+p.status
      if(page==="settings")detail.remove()
    }
    if(page==="settings")for(const s of m.settings){
      const btn=add(details,"button","row setting")
      add(btn,"span","",s.title)
      add(btn,"small","",s.value+" ›")
      btn.disabled=busy
      btn.onclick=()=>load(false,s.key)
    }
    if(page==="history")add(details,"small","",t("legend"))
    if(page==="main" && m.qwen){
      const q=add(details,"div","row")
      add(q,"small","",t("local"))
      add(q,"small","",m.qwen).style.color=colors[m.qwen===t("online")?3:0]
    }
    bar.replaceChildren(cards)
    if(page)bar.append(details)
    if(notice)add(bar,"div","notice",notice).setAttribute("role","status")
    bar.hidden=false
  }
  async function load(manual=false,setting){
    const token=readStoredToken(location.origin)
    if(!token){bar.hidden=true;snapshot={};last=0;page="";return}
    if(busy||document.hidden||(!setting&&!manual&&Date.now()-last<55000))return
    last=Date.now()
    busy=true
    if(!bar.hidden)render()
    try {
      const res=await fetch("/api/rpc/nicolabs.quota/refresh",{
        method:"POST",redirect:"error",credentials:"omit",signal:AbortSignal.timeout(15000),
        headers:{"Content-Type":"application/json",Authorization:authOf(token)},
        body:JSON.stringify({input:{reason:manual?"manual":"poll",setting}})
      })
      if(res.status===401||res.status===403){snapshot={};bar.hidden=true;return}
      const data=(await res.json()).output?.snapshot
      if(!res.ok||!Array.isArray(data?.providers))throw Error()
      snapshot=data
      failed=false
      const messages=quotaUI.alerts(snapshot,state(),seen)
      if(messages.length){
        notice=messages.join(" · ")
        clearTimeout(timer)
        timer=setTimeout(()=>{notice="";bar.querySelector(".notice")?.remove()},5500)
      }
    }catch{failed=true}
    finally{busy=false}
    if(readStoredToken(location.origin)===token)render()
  }
  document.addEventListener("pointerdown",e=>{if(!bar.contains(e.target))dismiss()},true)
  document.addEventListener("keydown",e=>{if(e.key==="Escape")dismiss()},true)
  document.addEventListener("runepresent",()=>load(),{once:true})
  new MutationObserver(()=>{if(!bar.hidden)render()}).observe(document.documentElement,{attributes:true,attributeFilter:["data-scheme","lang"]})
  setInterval(()=>{if(!bar.hidden && page==="main" && !document.hidden)render()},15000)
  document.addEventListener("visibilitychange",()=>load())
  setInterval(()=>load(),5000)
})()
