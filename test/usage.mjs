import test from "node:test"
import assert from "node:assert/strict"
import {record,summary,day,windows} from "../usage.mjs"
import ui from "../gui/model.js"

const now=Date.now(),reset=now+day
test("provider windows use duration and distinguish 0 from missing",()=>{
  const rows=windows("openai",{rate_limit:{
    primary_window:{limit_window_seconds:604800,used_percent:100,reset_after_seconds:120},
    secondary_window:{limit_window_seconds:18000,used_percent:8}
  }},now)
  assert.equal(rows[0].window,"week")
  assert.equal(rows[0].percentRemaining,0)
  assert.equal(rows[1].percentRemaining,92)
  assert.throws(()=>windows("openai",{rate_limit:{}},now))
  assert.equal(windows("anthropic",{five_hour:{utilization:0},seven_day:null},now).length,1)
})
test("forecast requires four observations, same reset and material consumption",()=>{
  let pts=[[now-day*8,90,reset]]
  for(let i=0;i<4;i++)pts=record(pts,{resetsAt:new Date(reset).toISOString(),percentRemaining:70-i*10},now-(3-i)*600000)
  assert.equal(pts.length,4)
  assert.equal(summary(pts,now).forecast,now+2400000)
  assert.equal(summary(pts.slice(1),now).forecast,null)
  assert.equal(summary([...pts,[now,95,reset+day]],now).forecast,null)
  assert.deepEqual(summary(pts,now).history,[null,null,null,null,null,null,40])
})
test("threshold alerts once per account and window; no alerts for expired data",()=>{
  const seen={}
  const snapshot={prefs:{language:"auto",alerts:true},providers:[]}
  function update(n,at=reset){
    snapshot.providers=[{providerId:"openai",account:"abc",okAtMs:now,rows:[
      {window:"week",percentRemaining:n,resetsAt:new Date(at).toISOString()}
    ]}]
    const model=ui.model(snapshot,"en-US",now,()=>0,false)
    assert.equal(model.t("main"),"Quota left")
    return ui.alerts(snapshot,model,seen).length
  }
  assert.deepEqual([30,20,19,10,9,5,0].map(n=>update(n)),[0,1,0,1,0,1,0])
  assert.equal(update(0,now-1000),0)
  assert.equal(update(80,reset+day),0)
  assert.equal(update(19,reset+day),1)
})
