'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
const {selftest,main}=require('../agentshare.cjs')

function workspace(t){
  const dir=fs.mkdtempSync(join(process.env.AGENTSHARE_TEST_PARENT || tmpdir(),'agentshare-test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return join(dir,'team')
}
test('workspace lifecycle, messages, malformed and corrupt snapshots',t=>{
  assert.equal(selftest(workspace(t)),'PASS')
})
test('two processes publishing one version yield exactly one winner',async t=>{
  const root=workspace(t)
  main(root,['init','alice','bob'])
  const cli=join(__dirname,'..','agentshare.cjs')
  const publish=()=>promisify(execFile)(process.execPath,[cli,root,'publish','bob','main','result','1'])
  const results=await Promise.allSettled([publish(),publish()])
  const losers=results.filter(r=>r.status==='rejected')
  assert.equal(losers.length,1)
  assert.match(losers[0].reason.stderr,/EEXIST/)
  assert.deepEqual(main(root,['check']),[])
  assert.equal(main(root,['verify','bob','main','result','1']).sha256.length,64)
})
test('a draft symlink may not be published',t=>{
  const root=workspace(t)
  main(root,['init','alice'])
  try{
    fs.symlinkSync(join(root,'team.json'),join(root,'members/alice/agents/main/drafts/link.md'))
  }catch(e){
    if(e.code==='EPERM') return t.skip('Symlinks not permitted')
    throw e
  }
  assert.throws(()=>main(root,['publish','alice','main','link','1']),/Link refused/)
})
