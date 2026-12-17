import { Plugin } from "@opencode/plugin"
import { quota } from "./rpc.mjs"
import { windows, record, summary, day } from "./usage.mjs"
import { homedir } from "node:os"
import { join } from "node:path"
import { readFile,mkdir,writeFile,rename,rm,stat } from "node:fs/promises"
import { createHash,randomUUID } from "node:crypto"
import { execFile } from "node:child_process"
import { promisify } from "node:util"

const home=homedir()
const root=join(home,".config","opencode-quota-v2")
const statePath=join(root,"usage.json")
const digest=value=>createHash("sha256").update(value).digest("hex").slice(0,24)
const read=async path=>JSON.parse(await readFile(path,"utf8"))
const defaults={language:"auto",palette:"standard",alerts:true,openai:true,anthropic:true,qwen:true}
const codes=["login_expired","missing","limited","unavailable"]
const endpoints={openai:"https://chatgpt.com/backend-api/wham/usage",anthropic:"https://api.anthropic.com/api/oauth/usage"}

async function credentials(ctx,id,local) {
  if(id==="openai"){
    const links=ctx.integration.connection
    const link=await links.active("openai")
    if(!link || link.type!=="credential") throw Error("missing")
    const key=digest(id+link.id)
    return {key,headers:async()=>{
      const token=await links.resolve(link)
      if(!token?.access || token.type!=="oauth") throw Error("login_expired")
      const account=token.metadata?.accountID ?? token.metadata?.accountId
      return {Authorization:`Bearer ${token.access}`,...(account?{"ChatGPT-Account-Id":account}:{})}
    }}
  }
  const dir=process.env.CLAUDE_CONFIG_DIR || join(home,".claude")
  const load=async()=> (await read(join(dir,".credentials.json"))).claudeAiOauth
  let token=await load().catch(()=>null)
  if(!token?.accessToken) throw Error("missing")
  const identity=await read(join(home,".claude.json")).then(c=>c.oauthAccount?.accountUuid).catch(()=>null)
  const key=digest(id+(identity||token.accessToken))
  return {key,headers:async()=>{
    if(token.expiresAt<=Date.now()+60000 && local.claudeStatus){
      // Only the official CLI manages its own refresh credentials.
      const exe=join(home,".local","bin",process.platform==="win32"?"claude.exe":"claude")
      await promisify(execFile)(exe,["--safe-mode","--init-only","--no-session-persistence","-p"],
        {cwd:root,timeout:6500,windowsHide:true,env:{...process.env,DISABLE_AUTOUPDATER:"1"}}).catch(()=>{})
      token=await load()
    }
    if(!token?.accessToken || token.expiresAt<=Date.now()) throw Error("login_expired")
    return {Authorization:`Bearer ${token.accessToken}`,"anthropic-beta":"oauth-2025-04-20"}
  }}
}

async function check(ctx,id,state,local,force) {
  let account
  try {account=await credentials(ctx,id,local)}
  catch(e){return {providerId:id,rows:[],error:{code:e.message==="missing"?"missing":"unavailable"}}}
  const now=Date.now()
  const item=state.accounts[account.key]??={rows:[],series:{}}
  if(now>=(item.pause||0) && (!item.checked || now-item.checked>=(force?10000:300000))){
    item.checked=now
    try {
      const headers=await account.headers()
      const res=await fetch(endpoints[id],{headers,signal:AbortSignal.timeout(6500),redirect:"error"})
      if(res.status===401 || res.status===403) throw Error("login_expired")
      if(res.status===429){
        item.pause=now+Math.min(86400,Math.max(300,Number(res.headers.get("retry-after"))||900))*1000
        throw Error("limited")
      }
      if(!res.ok) throw Error("unavailable")
      item.rows=windows(id,await res.json(),now)
      for(const row of item.rows){
        item.series[row.window]=record(item.series[row.window]||[],row,now)
      }
      item.ok=now
      delete item.error
    }catch(e){item.error={code:codes.includes(e.message)?e.message:"unavailable"}}
  }
  return {providerId:id,account:account.key,okAtMs:item.ok||null,error:item.error||null,
    rows:item.rows.map(row=>({...row,...summary(item.series[row.window]||[],now)}))}
}

async function localAI(state,force) {
  if(state.qwen && !force && Date.now()-state.qwen.at<55000) return state.qwen
  try {
    const secret=(await readFile(join(home,".secrets","qwen_local"),"utf8")).trim()
    const res=await fetch("http://127.0.0.1:18082/v1/models",{headers:{Authorization:`Bearer ${secret}`},
      redirect:"error",signal:AbortSignal.timeout(2000)})
    const online=res.ok && (await res.json()).data.some(m=>/^qwen/i.test(m.id))
    return {at:Date.now(),online}
  } catch {return {at:Date.now(),online:false}}
}

async function refresh(ctx,input){
  await mkdir(root,{recursive:true,mode:0o700})
  const local=await read(join(root,"local.json")).catch(()=>({}))
  const lock=join(root,"write.lock")
  if(await stat(lock).then(s=>Date.now()-s.mtimeMs>60000).catch(()=>false)) await rm(lock,{recursive:true,force:true})
  for(let i=0;;i++){
    try {await mkdir(lock);break}
    catch(e){if(e.code!=="EEXIST"||i>=140)throw Error("Quota busy");await new Promise(r=>setTimeout(r,100))}
  }
  try{
    const state=await read(statePath).catch(e=>{if(e.code==="ENOENT")return {accounts:{}};throw e})
    const prefs=state.prefs={...defaults,...state.prefs}
    const k=input.setting
    if(k && Object.hasOwn(defaults,k)){
      const cycle=k==="language"?["auto","nl","en"]:k==="palette"?["standard","contrast","mono"]:null
      prefs[k]=cycle?cycle[(cycle.indexOf(prefs[k])+1)%cycle.length]:!prefs[k]
      if(!prefs.openai && !prefs.anthropic) prefs[k]=true
    }
    const force=input.reason==="manual"
    const before=JSON.stringify(state.accounts)
    const [providers,qwen]=await Promise.all([
      Promise.all(["openai","anthropic"].filter(id=>prefs[id]).map(id=>check(ctx,id,state,local,force))),
      local.qwen && prefs.qwen?localAI(state,force):null
    ])
    for(const [key,item] of Object.entries(state.accounts)) if(item.checked<Date.now()-7*day) delete state.accounts[key]
    if(k || qwen!==state.qwen || JSON.stringify(state.accounts)!==before){
      state.qwen=qwen
      const tmp=statePath+"."+randomUUID()
      await writeFile(tmp,JSON.stringify(state),{mode:0o600})
      await rename(tmp,statePath)
    }
    return {snapshot:{providers,prefs,qwen,hasQwen:!!local.qwen,version:2}}
  }finally{await rm(lock,{recursive:true,force:true})}
}

export default Plugin.define({
  id:"opencode-quota",
  async setup(ctx){
    await ctx.rpc.register(quota,{refresh:input=>refresh(ctx,input||{})})
  }
})
