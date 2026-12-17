const plugin=require("@opencode/plugin")
const ui=require("@opencode/ui")
const quota=require("./model.js")
const dim="text-weak"
const text=(value,color,size,weight)=>ui.text(value,{color:color||"text-base",size:size||11,
  weight:weight||"medium",tabular:true,noWrap:true})
const row=children=>ui.row({w:"full",align:"center",justify:"between"},children)
const tones=[dim,"status-danger","status-warning","status-success"]

module.exports=plugin.defineWindow(ctx=>{
  const server=ctx.GetService("Server")
  const clock=ctx.GetService("System")
  const i18n=ctx.GetService("I18n")
  const toast=ctx.GetService("Toast")
  const change=ctx.CreateSignal()
  const seen={}
  let snapshot={},offline=false,page="",busy=false,generation=0
  const open=name=>{page=name;change.Fire()}
  const toggle=()=>open(page?"":"main")
  const current=()=>quota.model(snapshot,i18n.Locale().tag,clock.Now(),at=>clock.UtcOffset(at),offline)
  async function load(reason,setting){
    if(busy)return
    const run=generation
    busy=true
    change.Fire()
    try {
      const input=setting?{reason,setting}:{reason}
      const result=await server.RpcAsync("nicolabs.quota","refresh",input)
      if(run!==generation)return
      const body=result.json
      const next=body && (body.output||body).snapshot
      if(!result.ok || !next || !Array.isArray(next.providers))throw Error("quota")
      snapshot=next
      offline=false
      const messages=quota.alerts(snapshot,current(),seen)
      if(messages.length)toast.Info("OpenCode Quota",messages.join(" · "))
    }catch(_){if(run===generation)offline=true}
    finally{if(run===generation){busy=false;change.Fire()}}
  }
  function ink(m,r,dark){
    if(!r.tone)return dim
    if(m.palette==="mono")return "text-strong"
    if(m.palette==="contrast")return ui.hex((dark?["","#ffadce","#ffe48a","#93d8ff"]:["","#a9074c","#774400","#00599a"])[r.tone])
    return tones[r.tone]
  }
  function compact(view,p,m,width){
    const label=p.name+" · "+p.rows.map(r=>r.title+" "+r.label).join(" · ")+" · "+p.status
    const parts=[text(p.name+(p.fault?" !":""),p.fault?"status-warning":dim)]
    for(const r of p.rows)parts.push(text(r.short,dim,10),text(r.label,ink(m,r,view.dark),11,"semibold"))
    return ui.row({key:p.id,h:22,px:3,gap:width<380?3:5,align:"center",hover:"surface-hover",
      role:"button",label,help:label,cursor:"pointer",onPress:view.Handler(toggle)},parts)
  }
  function detail(view,p,m){
    const lines=[row([text(p.name,"text-strong",12,"semibold"),text(p.status,p.fault?"status-warning":dim,10)])]
    for(const r of p.rows){
      const color=ink(m,r,view.dark)
      if(page==="history"){
        const bars=r.history.map((v,i)=>ui.box({w:7,h:v===null?2:Math.max(3,Math.round(v*.17)),
          radius:1,fill:v===null?"surface-3":"accent",help:v===null?"—":Math.floor(v)+"%"}))
        lines.push(row([text(r.short,dim,10),ui.row({gap:2,align:"end",h:18},bars),text(r.forecast,dim,10)]))
      }else{
        lines.push(ui.col({w:"full",gap:2},[
          row([ui.row({gap:6,align:"center"},[text(r.title,dim),text(r.label,color,11,"semibold")]),
            text((r.countdown?r.countdown+" · ":"")+r.time,dim,10)]),
          ui.row({w:"full",h:3,radius:2,fill:"surface-3",clip:true},[
            r.pct>0 && ui.box({w:Math.max(1,Math.round(r.pct))+"%",h:3,fill:color,radius:2})
          ])
        ]))
      }
    }
    return ui.col({w:"full",gap:5},lines)
  }
  function panel(view,m){
    const t=m.t
    const btn=(symbol,key,action)=>ui.button({text:symbol,label:t(key),help:t(key),size:"small",
      variant:"ghost",loading:key==="refresh" && busy,onPress:view.Handler(action)})
    const tools=page==="main"?[
      btn("▥","history",()=>open("history")),btn("⚙","settings",()=>open("settings")),
      btn("↻","refresh",()=>task.spawn(()=>load("manual")))
    ]:[btn("‹","back",()=>open("main"))]
    tools.push(btn("×","close",()=>open("")))
    const children=[row([text(t(page),"text-strong",11,"semibold"),ui.row({gap:0},tools)])]
    if(page==="settings"){
      for(const s of m.settings)children.push(ui.row({w:"full",h:26,align:"center",justify:"between",
        hover:"surface-hover",cursor:"pointer",role:"button",label:s.title+" "+s.value,
        onPress:view.Handler(()=>task.spawn(()=>load("poll",s.key)))},[text(s.title),text(s.value+" ›","text-interactive")]))
    }else{
      for(const p of m.list)children.push(detail(view,p,m))
      if(page==="history")children.push(text(t("legend"),dim,10))
      else if(m.qwen)children.push(row([text(t("local"),dim),text(m.qwen,m.qwen===t("online")?"status-success":dim)]))
    }
    return ui.col({key:"quota-details",w:244,h:244,pad:12,justify:"between",
      layout:false,enter:"none",exit:"none",origin:{x:1,y:1},fill:"surface-1",radius:12,
      shadow:"floating",role:"group",label:t(page)},children)
  }
  const version=view=>change.Version()+":"+i18n.Locale().tag+":"+view.dark
  ctx.AddSlot({id:"details",at:"window.overlay",render(view){
    return view.Memo("details",version(view),()=>ui.box({
      key:"quota-anchor",pin:{right:8,bottom:28},w:244,h:244,layout:false,enter:"none",exit:"none",origin:{x:1,y:1}
    },page?[panel(view,current())]:[]))
  }})
  ctx.AddSlot({id:"quotabalk",at:"window.bottom",render(view,props){
    const width=props.width||390
    return view.Memo("quota",width+":"+version(view),()=>{
      const m=current()
      return ui.row({w:"full",h:22,justify:"end",pr:width<380?2:10,align:"center",gap:width<380?4:16},
        m.list.map(p=>compact(view,p,m,width)))
    })
  }})
  server.Connected.Connect(connected=>{
    generation++
    snapshot={}
    offline=!connected
    busy=false
    change.Fire()
    if(connected)task.spawn(()=>load("poll"))
  })
  task.spawn(()=>load("poll"))
  setInterval(()=>task.spawn(()=>load("poll")),60000)
  setInterval(()=>{if(page==="main")change.Fire()},15000)
})
