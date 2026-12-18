'use strict'
const {test}=require('node:test')
const {strict:assert}=require('node:assert')
const fs=require('node:fs')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {createHost,listen,validate,seed}=require('../start.cjs')
const {run}=require('../lan.cjs')
test('portable host, invitation, join, publish and reconnect',async t=>{
  const base=fs.mkdtempSync(join(tmpdir(),'AgentShare 便携 '))
  const host=join(base,'host'),lead=join(base,'lead'),member=join(base,'bob')
  const prev=process.env.AGENTSHARE_PROFILE
  let srv
  t.after(async()=>{
    if(srv?.listening) await new Promise(r=>srv.close(r))
    if(prev===undefined) delete process.env.AGENTSHARE_PROFILE
    else process.env.AGENTSHARE_PROFILE=prev
    fs.rmSync(base,{recursive:true,force:true})
  })
  const me=createHost(host,'127.0.0.1',['lead','bob','carol','david','eve'],18983)
  assert.equal(fs.readdirSync(join(host,'invites')).length,4)
  const file=join(host,'invites','bob.agentshare')
  const bob=validate(JSON.parse(fs.readFileSync(file,'utf8')))
  assert.equal(bob.owner,'bob/main')
  assert.throws(()=>validate({...bob,url:'http://localhost'}))
  srv=await listen(host,me)
  process.env.AGENTSHARE_PROFILE=join(host,'profile.json')
  await run(lead,'connect')
  seed(lead,true)
  fs.writeFileSync(join(lead,'PROJECT.md'),'Team')
  seed(lead,true)
  assert.deepEqual((await run(lead,'sync')).errors,[])
  process.env.AGENTSHARE_PROFILE=file
  await run(member,'connect')
  seed(member,false)
  assert.equal(fs.readFileSync(join(member,'shared/PROJECT.md'),'utf8'),'Team')
  await run(member,'publish','result','1')
  assert.equal((await run(member,'sync')).pending,0)
  await new Promise(r=>srv.close(r))
  srv=await listen(host,me)
  process.env.AGENTSHARE_PROFILE=join(host,'profile.json')
  assert.deepEqual((await run(lead,'sync')).errors,[])
  assert.ok(fs.existsSync(join(lead,'team/bob/main/published/result/v1.md')))
})
