// Appended to the OpenCode 2.6.1 boot module, only for the same-origin server.
;(() => {
  if (typeof resolvePageServer !== "function" || typeof readStoredToken !== "function" ||
      typeof authOf !== "function" || resolvePageServer().url?.replace(/\/$/, "") !== location.origin) return
  const bar = document.createElement("aside")
  bar.id = "opencode-quota"
  bar.hidden = true
  bar.setAttribute("aria-label", "Resterend quota")
  const style = document.createElement("style")
  style.textContent = `
    @font-face{font-family:QuotaInter;src:url(/fonts/InterVariable.woff2) format("woff2");font-display:swap}
    html:has(#opencode-quota:not([hidden])) canvas:is([data-rune-canvas],[data-rune-cpu]){
      height:calc(100% - 22px - env(safe-area-inset-bottom))!important;bottom:auto!important}
    #opencode-quota{position:fixed;inset:auto 0 0;z-index:10000;background:#18191e;color:#f5f6fa;
      font:12px/1.3 QuotaInter,system-ui,sans-serif;font-variant-numeric:tabular-nums;touch-action:manipulation;
      padding:0 2px env(safe-area-inset-bottom);box-shadow:0 -1px #8882}
    #opencode-quota button{cursor:pointer;color:inherit;font:inherit;background:none;border:0;border-radius:6px}
    #opencode-quota button:hover{background:#ffffff0d}
    #opencode-quota .panel{position:absolute;bottom:calc(100% + 6px);right:calc(8px + env(safe-area-inset-right));
      width:min(244px,100vw - 16px);height:244px;max-height:calc(100dvh - 40px - env(safe-area-inset-bottom));
      overflow:auto;box-sizing:border-box;background:#212329;border:1px solid #8883;border-radius:13px;
      box-shadow:0 6px 26px #0002,0 1px 5px #0001;padding:9px 13px;
      display:flex;flex-direction:column;justify-content:space-between;gap:5px}
    #opencode-quota .heading{display:flex;justify-content:space-between;align-items:center}
    #opencode-quota .heading button{font-size:18px;width:28px;height:28px;display:grid;place-items:center}
    #opencode-quota .refresh{margin-left:auto}
    #opencode-quota .refresh:disabled svg{animation:quota-spin 1s linear infinite}
    @keyframes quota-spin{to{transform:rotate(360deg)}}
    @media(prefers-reduced-motion:reduce){#opencode-quota .refresh:disabled svg{animation:none;opacity:.5}}
    #opencode-quota .detail{display:grid;gap:6px;border-top:1px solid #8883;padding-top:7px}
    #opencode-quota .track{display:grid;grid-template-columns:43px 40px auto;align-items:center;
      background:linear-gradient(to right,var(--ink) var(--pct),var(--track,#41444e) 0) bottom/100% 3px no-repeat;
      padding-bottom:5px}
    #opencode-quota .track small{text-align:right}
    #opencode-quota small{font-size:11px;color:#b9bfce}
    #opencode-quota .meter{display:flex;align-items:center;gap:3px}
    #opencode-quota strong{color:var(--ink)}
    #opencode-quota .cards{display:flex;justify-content:flex-end;gap:12px;
      padding-right:max(env(safe-area-inset-right),clamp(0px,2vw - 7px,10px))}
    #opencode-quota .card{display:flex;align-items:center;height:22px;gap:7px;padding:0 4px;font-size:11px}
    #opencode-quota .card small{font-size:10px}
    @media(max-width:370px){#opencode-quota .cards{gap:4px}
      #opencode-quota .card{gap:4px;padding:0;font-size:10px}}
    @media(prefers-color-scheme:light){#opencode-quota{background:#f3f5f9;color:#182130}
      #opencode-quota small{color:#525d70}#opencode-quota .panel{background:#fff;--track:#d8dfe8}
      #opencode-quota .refresh{color:#155a89}#opencode-quota button:hover{background:#0001}}
  `
  document.head.append(style)
  document.fonts.load("12px QuotaInter").catch(()=>{})
  document.body.append(bar)
  let providers = [], failed = false, expanded = false, busy = false, last = 0
  const fmt = new Intl.DateTimeFormat("nl-NL",{weekday:"short",hour:"2-digit",minute:"2-digit"})
  function add(parent, tag, cls, value) {
    const node = document.createElement(tag)
    node.className = cls
    node.textContent = value || ""
    parent.append(node)
    return node
  }
  function render() {
    const light = matchMedia("(prefers-color-scheme:light)").matches
    const cards = document.createElement("div")
    cards.className = "cards"
    const details = document.createElement("section")
    details.className = "panel"
    details.setAttribute("aria-label","Resterend quota")
    const head = add(details,"div","heading")
    add(head,"b","","Resterend quota")
    const refresh = add(head,"button","refresh")
    refresh.title = "Vernieuwen"
    refresh.setAttribute("aria-label",busy?"Bezig met vernieuwen":"Vernieuwen")
    refresh.disabled = busy
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg")
    svg.setAttribute("viewBox","0 0 24 24")
    svg.setAttribute("width","16")
    svg.setAttribute("height","16")
    const path = document.createElementNS(svg.namespaceURI,"path")
    path.setAttribute("d","M20 10a8.3 8.3 0 1 0 0 5 M20 4v6h-6")
    path.setAttribute("fill","none")
    path.setAttribute("stroke","currentColor")
    path.setAttribute("stroke-width","2")
    path.setAttribute("stroke-linecap","round")
    path.setAttribute("stroke-linejoin","round")
    svg.append(path)
    refresh.append(svg)
    refresh.onclick = () => load(true)
    const close = add(head,"button","","×")
    close.setAttribute("aria-label","Sluiten")
    close.onclick = dismiss
    for (const [id,name] of [["openai","OpenAI"],["anthropic","Claude"]]) {
      const p = providers.find(p => p.providerId === id)
      const age = Math.floor((Date.now() - p?.okAtMs)/60000)
      const fault = failed ? "Offline" : !p ? "Geen data" : p.error?.code === "login_expired" ?
        "Inloggen" : p.error || !(age < 12) ? "Verouderd" : ""
      const card = add(cards,"button","card")
      card.setAttribute("aria-expanded",String(expanded))
      card.onclick = () => {
        expanded = !expanded
        render()
        bar.querySelectorAll(".card")[id==="openai"?0:1].focus()
      }
      add(card,"b","caption",name + (fault ? " !" : ""))
      const detail = add(details,"div","detail")
      const heading = add(detail,"div","heading")
      add(heading,"b","",name)
      add(heading,"small","",fault || (age>0 ? age+" min geleden" : "Zojuist bijgewerkt"))
      for (const [key,label] of [["five_hour","5u"],["week","Week"]]) {
        const row = p?.rows?.find(r => r.window === key)
        const n = row?.percentRemaining
        const at = Date.parse(row?.resetsAt)
        const valid = Number.isFinite(n) && n>=0 && n<=100 && !(at<=Date.now())
        const index = !valid || fault ? 0 : n<=10 ? 1 : n<=25 ? 2 : 3
        const meter = add(card,"span","meter")
        meter.style.setProperty("--ink",(light ? ["#60677a","#bc2637","#965200","#077254"] :
          ["#b9bfce","#ff8792","#ffca70","#68dfb9"])[index])
        meter.style.setProperty("--pct",(valid ? n : 0)+"%")
        add(meter,"small","",key==="week" ? "7d" : label)
        add(meter,"strong","",valid ? (fault?"~":"")+(n>0 && n<1?"<1":Math.floor(n))+"%" : "—")
        const time = !Number.isFinite(at) ? "Geen resettijd" : at<=Date.now() ? "Reset controleren" : "Reset "+fmt.format(at)
        const track = add(detail,"div","track")
        track.style.cssText = meter.style.cssText
        add(track,"span","",key==="week" ? "Week" : "5 uur")
        track.append(meter.lastChild.cloneNode(true))
        add(track,"small","",time)
      }
      card.title = "Toon of verberg resterend quota en resettijden"
    }
    bar.replaceChildren(cards)
    if (expanded) bar.append(details)
    bar.hidden = false
  }
  function dismiss() {
    if (!expanded) return
    expanded=false
    if (!bar.hidden) render()
  }
  document.addEventListener("pointerdown",e=>{if (!bar.contains(e.target)) dismiss()},true)
  document.addEventListener("keydown",e=>{if (e.key==="Escape") dismiss()},true)
  async function load(manual=false) {
    const token = readStoredToken(location.origin)
    if (!token) { bar.hidden=true; providers=[]; last=0; return }
    if (busy || document.hidden || (!manual && Date.now()-last < 55000)) return
    last=Date.now()
    busy=true
    if (!bar.hidden) render()
    try {
      const res = await fetch("/api/rpc/slkiser.opencode-quota/refresh",{
        method:"POST",redirect:"error",credentials:"omit",signal:AbortSignal.timeout(15000),
        headers:{"Content-Type":"application/json",Authorization:authOf(token)},
        body:JSON.stringify({input:{reason:manual?"manual":"poll",providerIds:["openai","anthropic"]}})
      })
      if (res.status===401 || res.status===403) { providers=[]; bar.hidden=true; return }
      const data = (await res.json()).output?.snapshot?.providers
      if (!res.ok || !Array.isArray(data)) throw Error()
      providers=data
      failed=false
    } catch { failed=true }
    finally { busy=false }
    if (readStoredToken(location.origin)===token) render()
  }
  document.addEventListener("runepresent",()=>load(),{once:true})
  document.addEventListener("visibilitychange",()=>load())
  setInterval(()=>load(),5000)
})()
