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
  let data = [], offline = false, busy = false, expanded = false, last = 0

  async function load(manual) {
    const now = clock.Now()
    if (busy || (last && now - last < (manual ? 10000 : 55000))) return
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

  function card(view, pair, width, now) {
    const p = data.find(x => x.providerId === pair[0])
    const age = p && p.okAtMs ? Math.max(0, Math.floor((now - p.okAtMs) / 60000)) : null
    const fault = offline ? "Geen verbinding" : p && p.error ?
      (p.error.code === "login_expired" ? "Opnieuw inloggen" : "Niet bijgewerkt") :
      !p ? (busy ? "Ophalen…" : "Niet gekoppeld") : age === null || age >= 12 ? "Verouderd" : ""
    const short = width < 670
    const a = meter(p, "five_hour", !!fault, now)
    const b = meter(p, "week", !!fault, now)
    const line = (name, m) => ui.col({ grow: 1, gap: 3 }, [
      ui.row({ gap: 4, align: "center", justify: "between" }, [
        text(name, dim, 11), text(m.label, m.tone, 12, "semibold")
      ]),
      ui.row({ w: "full", h: 3, radius: 2, fill: "surface-3", clip: true }, [
        m.pct > 0 && ui.box({ w: Math.max(1, Math.round(m.pct)) + "%", h: 3, radius: 2, fill: m.tone })
      ])
    ])
    const caption = ui.row({ align: "center", gap: 5 }, [
      text(pair[1], "text-strong", 12, "semibold"),
      fault && text("!", "status-warning", 12, "bold")
    ])
    const values = ui.row({ gap: short ? 9 : 16, grow: 1, align: "center" }, [
      line("5u", a), line(short ? "7d" : "Week", b)
    ])
    const helper = pair[1] + " over: 5 uur " + a.label + ", week " + b.label + (fault ? " · " + fault : "")
    if (!expanded) return ui.row({
      h: 22, px: 3, gap: width < 380 ? 3 : 5, align: "center",
      hover: "surface-hover", role: "button", label: helper, help: helper,
      cursor: "pointer", onPress: view.Handler(() => { expanded = true; change.Fire() })
    }, [
      text(pair[1] + (fault ? " !" : ""), fault ? "status-warning" : dim, 11),
      text("5u", dim, 10), text(a.label, a.tone, 11, "semibold"),
      text("7d", dim, 10), text(b.label, b.tone, 11, "semibold")
    ])
    return ui.col({
      w: "49%", gap: 5, px: short ? 6 : 12, py: 6, radius: 7,
      fill: "surface-1", hover: "surface-hover", role: "button", label: helper, help: helper,
      cursor: "pointer", onPress: view.Handler(() => { expanded = !expanded; change.Fire() })
    }, [
      short ? ui.row({ justify: "between", align: "center" }, [caption, text("over", dim, 10)]) : null,
      short ? values : ui.row({ align: "center", gap: 16 }, [
        caption, values, text("over", dim, 11),
        width >= 980 && text(fault || ("Reset  " + resetTime(a.reset, clock, now)), fault ? "status-warning" : dim, 11)
      ]),
      expanded && ui.col({ gap: 3, pt: 4 }, [
        text("5u   " + resetTime(a.reset, clock, now), dim, 11),
        text("7d   " + resetTime(b.reset, clock, now), dim, 11),
        text(fault || (age === 0 ? "Zojuist bijgewerkt" : age + " min geleden"), fault ? "status-warning" : dim, 11)
      ])
    ])
  }
  ctx.AddSlot({
    id: "quotabalk", at: "window.bottom",
    render(view, props) {
      const width = props.width || 390
      return view.Memo("quota", width + ":" + change.Version(), () => {
        const now = clock.Now()
        if (!expanded) return ui.row({w:"full", h:22, justify:"end", pr:width < 380 ? 2 : 10, align:"center", gap:width < 380 ? 4 : 16},
          providers.map(pair => card(view, pair, width, now)))
        return ui.col({ w: "full", px: 6, py: 3, gap: 3, fill: "bg-base" }, [
          ui.row({ w: "full", justify: "between" }, providers.map(pair => card(view, pair, width, now))),
          expanded && ui.row({ justify: "center", gap: 12, align: "center" }, [
            text("Reset in lokale tijd", dim, 11),
            ui.button({ text: busy ? "Vernieuwen…" : "Nu vernieuwen", size: "small",
              onPress: view.Handler(() => task.spawn(() => load(true))) })
          ])
        ])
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
