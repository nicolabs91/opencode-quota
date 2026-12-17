import { Rpc } from "@opencode/plugin/rpc"

export const quota = Rpc.define({
  id:"nicolabs.quota",
  methods:{refresh:{
    input:{type:"object",additionalProperties:false,properties:{
      reason:{type:"string",enum:["poll","manual"]},
      setting:{type:"string",enum:["language","alerts","palette","openai","anthropic","qwen"]}
    }},
    output:{type:"object",required:["snapshot"],properties:{snapshot:{type:"object"}}}
  }},
  events:{}
})
