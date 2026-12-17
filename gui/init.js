const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")

const providers = [["openai", "OpenAI"], ["anthropic", "Claude"]]
const dim = "text-weak"
const text = (value, color, size, weight) =>
  ui.text(value, { color: color || "text-base", size: size || 12, weight: weight || "medium", tabular: true, noWrap: true })

function resetTime(value, clock, now) {
  if (!value) return "Nog geen reset"
  const ms = Date.parse(value)
  if (!Number.isFinite(ms)) return "Onbekend"
  if (ms <= now) return "Reset controleren"
  const local = ms + clock.UtcOffset(ms) * 1000
  const today = now + clock.UtcOffset(now) * 1000
  const day = Math.floor(local / 86400000)
  const name = day === Math.floor(today / 86400000) ? "Vandaag" :
    ["zo", "ma", "di", "wo", "do", "vr", "za"][(day + 4) % 7]
  const min = Math.floor(local / 60000)
  return name + " " + String(Math.floor(min / 60) % 24).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0")
}

function meter(provider, period, stale, now) {
  const row = provider && provider.rows.find(r => r.window === period)
  const pct = row && row.percentRemaining
  const expired = row && row.resetsAt && Date.parse(row.resetsAt) <= now
  const known = Number.isFinite(pct) && pct >= 0 && pct <= 100 && !expired
  const tone = !known || stale ? dim : pct <= 10 ? "status-danger" : pct <= 25 ? "status-warning" : "status-success"
  const label = !known ? "—" : (stale ? "~" : "") + (pct > 0 && pct < 1 ? "<1" : Math.floor(pct)) + "%"
  return { label, tone, pct: known ? pct : 0, reset: row && row.resetsAt }
}

module.exports = plugin.defineWindow(ctx => {
  const server = ctx.GetService("Server")
  const clock = ctx.GetService("System")
  const change = ctx.CreateSignal()
  let expanded = false
  function toggleDetails() {
    expanded = !expanded
    change.Fire()
  }
  let data = [], offline = false, busy = false, last = 0

  async function load(manual) {
    const now = clock.Now()
    if (busy || (!manual && last && now - last < 55000)) return
    last = now
    busy = true
    change.Fire()
    try {
      const result = await server.RpcAsync("slkiser.opencode-quota", "refresh",
        { reason: manual ? "manual" : "poll", providerIds: ["openai", "anthropic"] })
      const body = result.json
      const snapshot = body && (body.output || body).snapshot
      if (!result.ok || !snapshot || !Array.isArray(snapshot.providers)) throw Error("Geen quota")
      data = snapshot.providers
      offline = false
    } catch (_) {
      offline = true
    } finally {
      busy = false
      change.Fire()
    }
  }

  function card(view, pair, width, now, details) {
    const p = data.find(x => x.providerId === pair[0])
    const age = p && p.okAtMs ? Math.max(0, Math.floor((now - p.okAtMs) / 60000)) : null
    const fault = offline ? "Geen verbinding" : p && p.error ?
      (p.error.code === "login_expired" ? "Opnieuw inloggen" : "Niet bijgewerkt") :
      !p ? (busy ? "Ophalen…" : "Niet gekoppeld") : age === null || age >= 12 ? "Verouderd" : ""
    const a = meter(p, "five_hour", !!fault, now)
    const b = meter(p, "week", !!fault, now)
    const line = (name, m) => ui.col({ w: "full", gap: 3 }, [
      ui.row({ w:"full", align: "center", justify: "between" }, [
        ui.row({gap:8,align:"center"},[text(name, dim, 11), text(m.label, m.tone, 12, "semibold")]),
        text(resetTime(m.reset,clock,now),dim,11)
      ]),
      ui.row({ w: "full", h: 3, radius: 2, fill: "surface-3", clip: true }, [
        m.pct > 0 && ui.box({ w: Math.max(1, Math.round(m.pct)) + "%", h: 3, radius: 2, fill: m.tone })
      ])
    ])
    const helper = pair[1] + " over: 5 uur " + a.label + ", week " + b.label + (fault ? " · " + fault : "")
    if (!details) return ui.row({
      key:pair[0],
      h: 22, px: 3, gap: width < 380 ? 3 : 5, align: "center",
      hover: "surface-hover", role: "button", label: helper, help: helper,
      cursor: "pointer", onPress: view.Handler(toggleDetails)
    }, [
      text(pair[1] + (fault ? " !" : ""), fault ? "status-warning" : dim, 11),
      text("5u", dim, 10), text(a.label, a.tone, 11, "semibold"),
      text("7d", dim, 10), text(b.label, b.tone, 11, "semibold")
    ])
    return ui.col({w:"full",gap:6},[
      ui.row({w:"full",align:"center",justify:"between"},[
        text(pair[1],"text-strong",12,"semibold"),
        text(fault || (age === 0 ? "Zojuist bijgewerkt" : age + " min geleden"), fault ? "status-warning" : dim, 10)
      ]),
      line("5 uur",a),line("Week",b)
    ])
  }
  ctx.AddSlot({
    id:"details",at:"window.overlay",
    render(view) {
      // Keep the anchor in place between clicks, even when the panel is closed.
      return view.Memo("details",String(change.Version()),()=>ui.box({
        key:"quota-anchor",pin:{right:8,bottom:28},w:244,h:244,
        layout:false,enter:"none",exit:"none",origin:{x:1,y:1}
      }, !expanded ? [] : [ui.col({
        key:"quota-details",w:244,h:244,pad:12,justify:"between",
        layout:false,enter:"none",exit:"none",origin:{x:1,y:1},
        fill:"surface-1",radius:12,shadow:"floating",role:"group",label:"Resterend quota"
      },[
        ui.row({w:"full",align:"center",justify:"between"},[
          text("Resterend quota","text-strong",12,"semibold"),
          ui.row({gap:2},[
            ui.button({text:"↻",variant:"ghost",size:"small",label:"Vernieuwen",help:"Vernieuwen",
              loading:busy,onPress:view.Handler(()=>task.spawn(()=>load(true)))}),
            ui.button({text:"×",variant:"ghost",size:"small",label:"Sluiten",onPress:view.Handler(toggleDetails)})
          ])
        ]),
        card(view,providers[0],244,clock.Now(),true),
        card(view,providers[1],244,clock.Now(),true)
      ])]))
    }
  })
  ctx.AddSlot({
    id: "quotabalk", at: "window.bottom",
    render(view, props) {
      const width = props.width || 390
      return view.Memo("quota", width + ":" + change.Version(), () => {
        const now = clock.Now()
        return ui.row({w:"full", h:22, justify:"end", pr:width < 380 ? 2 : 10, align:"center", gap:width < 380 ? 4 : 16},
          providers.map(pair => card(view, pair, width, now)))
      })
    }
  })
  server.Connected.Connect(connected => {
    data = []
    offline = !connected
    last = 0
    change.Fire()
    if (connected) task.spawn(() => load(false))
  })
  task.spawn(() => load(false))
  setInterval(() => task.spawn(() => load(false)), 60000)
})
