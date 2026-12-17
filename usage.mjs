export const day = 86400000
export function windows(id, data, now) {
  const rows=[]
  function add(window,used,reset) {
    if(!Number.isFinite(used) || used<0 || rows.some(r=>r.window===window)) return
    const time=typeof reset==="number"?reset:Date.parse(reset)
    rows.push({window,percentRemaining:Math.max(0,100-used),
      resetsAt:Number.isFinite(time) && time>0?new Date(time).toISOString():null})
  }
  if(id==="openai") {
    for(const w of [data.rate_limit?.primary_window,data.rate_limit?.secondary_window]){
      if(!w) continue
      const period=({18000:"five_hour",604800:"week"})[w.limit_window_seconds]
      if(period) add(period,w.used_percent,w.reset_at>0?w.reset_at*1000:
        Number.isFinite(w.reset_after_seconds)?now+w.reset_after_seconds*1000:null)
    }
  } else {
    add("five_hour",data.five_hour?.utilization,data.five_hour?.resets_at)
    add("week",data.seven_day?.utilization,data.seven_day?.resets_at)
  }
  if(!rows.length) throw Error("unavailable")
  return rows
}

// Each point is [UTC milliseconds, remaining percentage, reset timestamp].
export function record(points,row,now) {
  const reset=Date.parse(row.resetsAt)||0
  const keep=points.filter(p=>p[0]>=now-7*day && p[0]<=now)
  const last=keep.at(-1)
  if(last && last[2]===reset && now-last[0]<300000) keep.pop()
  keep.push([now,row.percentRemaining,reset])
  return keep.slice(-2100)
}

export function summary(points,now) {
  const last=points.at(-1)
  const history=Array(7).fill(null)
  for(const [at,n] of points){
    const index=6-Math.floor((now-at)/day)
    if(index>=0 && index<7) history[index]=n
  }
  let forecast=null
  if(last && last[1]>0 && last[2]>now && now-last[0]<720000){
    const recent=points.filter(p=>p[2]===last[2] && now-p[0]<=day)
    const first=recent[0]
    if(recent.length>=4 && last[0]-first[0]>=1800000 && first[1]-last[1]>=2 &&
      recent.every((p,i)=>!i || p[1]<=recent[i-1][1])){
      const eta=last[0]+last[1]*(last[0]-first[0])/(first[1]-last[1])
      if(eta>now && eta<last[2]) forecast=Math.round(eta)
    }
  }
  return {history,forecast}
}
