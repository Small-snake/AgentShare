'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const {init,service}=require('../server.cjs')
const {run}=require('../lan.cjs')

test('HTTPS + SQLite: five users, revisions, permissions, replays and offline work',async t=>{
  const base=fs.mkdtempSync(join(tmpdir(),'agentshare-lan-'))
  const cert=join(base,'cert.pem'),key=join(base,'key.pem'),data=join(base,'db')
  const a=join(base,'a'),b=join(base,'b'),c=join(base,'c')
  const prev=process.env.AGENTSHARE_PROFILE
  let server
  t.after(async()=>{
    if(server?.listening) await new Promise(resolve=>server.close(resolve))
    if(prev===undefined) delete process.env.AGENTSHARE_PROFILE
    else process.env.AGENTSHARE_PROFILE=prev
    fs.rmSync(base,{recursive:true,force:true})
  })
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'pipe'})
  init(data,'https://127.0.0.1',cert,'alice','bob','carol','david','eve')
  server=service(data,cert,key)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  function as(name){
    const file=join(data,name+'.main.json')
    const profile=JSON.parse(fs.readFileSync(file,'utf8'))
    profile.url='https://127.0.0.1:'+server.address().port
    fs.writeFileSync(file,JSON.stringify(profile))
    process.env.AGENTSHARE_PROFILE=file
  }
  as('alice')
  await run(a,'connect')
  fs.writeFileSync(join(a,'PROJECT.md'),'Research')
  fs.writeFileSync(join(a,'auto/info.md'),'A')
  fs.writeFileSync(join(a,'drafts/note.md'),'first')
  delete process.env.AGENTSHARE_PROFILE
  await run(a,'publish','note','1')
  await assert.rejects(run(a,'publish','note','1'))
  fs.writeFileSync(join(a,'drafts/note.md'),'private')
  for(let i=0;i<18;i++) await run(a,'send','bob','hello '+i)
  as('alice')
  assert.deepEqual((await run(a,'sync')).errors,[])
  await run(a,'publish','note','1')
  assert.equal((await run(a,'sync')).pending,1)
  as('bob')
  await assert.rejects(run(a,'sync'))
  await run(b,'connect')
  assert.equal(fs.readFileSync(join(b,'team/alice/main/published/note/v1.md'),'utf8'),'first')
  assert.equal(fs.readFileSync(join(b,'shared/PROJECT.md'),'utf8'),'Research')
  assert.equal(fs.readdirSync(join(b,'inbox')).length,18)
  assert.equal((await run(b,'sync')).downloaded,0)
  fs.writeFileSync(join(b,'PROJECT.md'),'unauthorized')
  assert.match((await run(b,'sync')).errors[0],/403/)
  as('carol')
  await run(c,'connect')
  assert.equal(fs.readdirSync(join(c,'inbox')).length,0)
  const file=process.env.AGENTSHARE_PROFILE
  const profile=JSON.parse(fs.readFileSync(file,'utf8'))
  profile.token='0'.repeat(64)
  fs.writeFileSync(file,JSON.stringify(profile))
  await assert.rejects(run(c,'sync'),/401/)
})
