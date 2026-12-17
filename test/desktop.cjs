const test = require("node:test")
const assert = require("node:assert/strict")
const vm = require("node:vm")
const fs = require("node:fs")

test("both providers toggle a fixed detail panel and the close button dismisses it", async () => {
  const slots = {}
  const ui = {text: (value,props)=>({value,props})}
  for (const tag of ["col","row","box","button"]) ui[tag]=(props,children=[])=>({tag,props,children})
  const mod = {}
  const tasks = []
  vm.runInNewContext(fs.readFileSync(require.resolve("../gui/init.js"),"utf8"),{
    module:mod,require:id=>id==="@opencode/ui"?ui:id==="./model.js"?require("../gui/model.js"):{defineWindow:fn=>fn},
    task:{spawn:fn=>tasks.push(fn())},setInterval:()=>{}
  })
  const server = {
    Connected:{Connect:()=>{}},
    RpcAsync:async()=>({ok:true,json:{output:{snapshot:{prefs:{language:"nl",palette:"standard"},providers:["openai","anthropic"].map(providerId=>({
      providerId,okAtMs:Date.now(),rows:[{window:"five_hour",percentRemaining:64,resetsAt:"2099-01-01T10:00:00Z"},
        {window:"week",percentRemaining:0}]
    }))}}}})
  }
  let version = 0
  mod.exports({
    GetService:name=>name==="Server"?server:{Now:Date.now,UtcOffset:()=>3600,Locale:()=>({tag:"nl-NL"})},
    CreateSignal:()=>({Fire:()=>version++,Version:()=>version}),
    AddSlot:s=>slots[s.at]=s
  })
  await Promise.all(tasks)
  const view={Memo:(_,v,fn)=>fn(),Handler:fn=>fn}
  const anchor=()=>slots["window.overlay"].render(view,{})
  const panel=()=>anchor().children[0] ?? null
  const bar=()=>slots["window.bottom"].render(view,{width:1080})
  for(const provider of bar().children){
    assert.equal(panel(),null)
    const closed=anchor().props
    assert.equal(closed.pin.right,8)
    assert.equal(closed.pin.bottom,28)
    assert.equal(closed.layout,false)
    assert.equal(closed.enter,"none")
    provider.props.onPress()
    const open=panel()
    assert.deepEqual(anchor().props,closed)
    assert.equal(open.props.layout,false)
    assert.equal(open.props.enter,"none")
    assert.equal(open.props.exit,"none")
    assert.equal(open.props.w,244)
    assert.equal(open.props.h,244)
    assert.equal(bar().props.h,22)
    assert.match(JSON.stringify(open),/64%/)
    const controls=open.children[0].children[1].children
    controls[0].props.onPress()
    assert.match(JSON.stringify(panel()),/Laatste 7 dagen/)
    panel().children[0].children[1].children[0].props.onPress()
    controls[1].props.onPress()
    assert.match(JSON.stringify(panel()),/Instellingen/)
    panel().children[0].children[1].children[0].props.onPress()
    controls[2].props.onPress()
    await Promise.all(tasks)
    assert.ok(panel())
    controls[3].props.onPress()
    assert.equal(panel(),null)
    provider.props.onPress()
    provider.props.onPress()
    assert.equal(panel(),null)
  }
})
