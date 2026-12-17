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
    #opencode-quota .cards{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-width:1120px;margin:auto}
    #opencode-quota .card{height:44px;display:flex;align-items:center;text-align:left;gap:14px;padding:0 10px}
    #opencode-quota small{font-size:11px;color:#b9bfce}
    #opencode-quota .meter{flex:1;background:linear-gradient(to right,var(--ink) var(--pct),#41444e 0)
      bottom/100% 3px no-repeat;display:flex;justify-content:space-between;align-items:center;padding-bottom:5px}
    #opencode-quota strong{color:var(--ink)}
    #opencode-quota .detail{padding:7px;line-height:1.6}
    #opencode-quota .refresh{display:block;margin:auto;padding:6px 12px;color:#99cfef}
    @media(max-width:740px){#opencode-quota .card{display:grid;grid-template-columns:1fr 1fr;gap:0 9px;padding:0 4px}
      #opencode-quota .caption{grid-column:span 2;font-size:11px}#opencode-quota .reset{display:none}}
    #opencode-quota.compact .cards{display:flex;justify-content:flex-end;max-width:none;gap:12px;
      padding-right:max(env(safe-area-inset-right),clamp(0px,2vw - 7px,10px))}
    #opencode-quota.compact .card{display:flex;height:22px;gap:7px;padding:0 4px;font-size:11px}
    #opencode-quota.compact .meter{flex:none;gap:3px;background:none;padding:0}
    #opencode-quota.compact small{font-size:10px}
    #opencode-quota.compact .reset{display:none}
    @media(max-width:370px){#opencode-quota.compact .cards{gap:4px}
      #opencode-quota.compact .card{gap:4px;padding:0;font-size:10px}}
    @media(prefers-color-scheme:light){#opencode-quota{background:#f3f5f9;color:#182130}
      #opencode-quota small{color:#525d70}#opencode-quota .meter{background-color:transparent;
      background-image:linear-gradient(to right,var(--ink) var(--pct),#d8dfe8 0)}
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
    const details = cards.cloneNode()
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
      add(card,"b","caption",name + (expanded ? (fault ? " · ! " + fault : " · over") : fault ? " !" : ""))
      const detail = add(details,"div","detail")
      const times = []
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
        add(meter,"small","",!expanded && key==="week" ? "7d" : label)
        add(meter,"strong","",valid ? (fault?"~":"")+(n>0 && n<1?"<1":Math.floor(n))+"%" : "—")
        const time = !Number.isFinite(at) ? "geen resettijd" : at<=Date.now() ? "reset controleren" : fmt.format(at)
        add(detail,"div","",label+" · "+time)
        if (at>Date.now()) times.push({at,label,time,n})
      }
      const next = times.find(t=>t.n===0) || times[0]
      add(card,"small","reset",next ? next.label+" ↻ "+next.time : "")
      add(detail,"small","",fault || (age>0 ? age+" min geleden" : "Zojuist bijgewerkt"))
      card.title = Array.from(detail.children, line=>line.textContent).join("\n")
    }
    bar.classList.toggle("compact",!expanded)
    bar.replaceChildren(cards)
    if (expanded) {
      bar.append(details)
      const button = add(bar,"button","refresh",busy?"Vernieuwen…":"Nu vernieuwen")
      button.onclick = () => load(true)
    }
    bar.hidden = false
  }
  async function load(manual=false) {
    const token = readStoredToken(location.origin)
    if (!token) { bar.hidden=true; providers=[]; last=0; return }
    if (busy || document.hidden || Date.now()-last < (manual?10000:55000)) return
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
