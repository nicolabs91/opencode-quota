import { Plugin } from "@opencode/plugin/tui"
import { createSignal, onCleanup } from "solid-js"
import { quota } from "./rpc.mjs"

export default Plugin.define({
  id:"opencode-quota.tui",
  setup(ctx) {
    const [label,setLabel]=createSignal("")
    const rpc=ctx.client.rpc(quota)
    let running=false
    async function update(){
      if(running)return
      running=true
      try{
        const {snapshot}=await rpc.refresh({reason:"poll"})
        setLabel(snapshot.providers.map(p=>{
          const value=period=>{
            const r=p.rows.find(row=>row.window===period)
            if(!r || Date.parse(r.resetsAt)<=Date.now())return "—"
            return (p.error || Date.now()-p.okAtMs>720000?"~":"")+Math.floor(r.percentRemaining)+"%"
          }
          return `${p.providerId==="openai"?"OpenAI":"Claude"} 5h ${value("five_hour")} 7d ${value("week")}`
        }).join(" · "))
      }catch{setLabel("Quota —")}
      finally{running=false}
    }
    void update()
    const timer=setInterval(update,60000)
    onCleanup(()=>clearInterval(timer))
    for(const slot of ["home.footer.status","prompt.footer.status"] as const){
      ctx.ui.slot({append:slot,render:()=> <text>{label()}</text>})
    }
  }
})
