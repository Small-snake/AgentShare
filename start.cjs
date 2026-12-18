#!/usr/bin/env node
'use strict'
const fs=require('node:fs')
const os=require('node:os')
const {join,resolve}=require('node:path')
const {randomUUID}=require('node:crypto')
const {execFile}=require('node:child_process')
const {createInterface}=require('node:readline/promises')
const {once}=require('node:events')
const {isIPv4}=require('node:net')
const {ensure,id,json}=require('./agentshare.cjs')
const {atomic}=require('./local.cjs')
const {certificate}=require('./certificate.cjs')
const lan=require('./lan.cjs')
const {init,service}=require('./server.cjs')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const save=(f,obj)=>fs.writeFileSync(f,json(obj),{flag:'wx',mode:0o600})
const home=join(process.env.LOCALAPPDATA||os.homedir(),'.AgentShare')
const work=join(os.homedir(),'AgentShare')
function addresses(){
  return [...new Set(Object.values(os.networkInterfaces()).flat().filter(n=>n.family==='IPv4' && !n.internal && !n.address.startsWith('169.254.')).map(n=>n.address))]
}
function validate(p){
  const url=new URL(p.url)
  ensure(url.protocol==='https:' && url.origin===p.url && typeof p.ca==='string' && p.ca.includes('BEGIN CERTIFICATE') &&
    typeof p.token==='string' && /^[0-9a-f]{64}$/.test(p.token) && /^[0-9a-f-]{36}$/.test(p.team),'无效的邀请文件')
  const parts=p.owner.split('/')
  ensure(parts.length===2,'无效的成员标识')
  parts.forEach(id)
  return p
}
function createHost(dir,ip,names,port=8800){
  ensure(isIPv4(ip) && names.length>0 && new Set(names.map(id)).size===names.length,'检查 IP、成员 ID 和重复项')
  fs.mkdirSync(dir,{mode:0o700})
  certificate(dir,ip)
  const data=join(dir,'private')
  init(data,'https://'+ip+':'+port,join(dir,'cert.pem'),...names)
  fs.mkdirSync(join(dir,'invites'),{mode:0o700})
  for(const [i,user] of names.entries()){
    const file=join(data,user+'.main.json')
    fs.renameSync(file,i===0?join(dir,'profile.json'):join(dir,'invites',user+'.agentshare'))
  }
  return read(join(dir,'profile.json'))
}
async function listen(dir,profile){
  const url=new URL(profile.url)
  const server=service(join(dir,'private'),join(dir,'cert.pem'),join(dir,'key.pem'))
  server.listen(Number(url.port||443),url.hostname)
  await once(server,'listening')
  return server
}
function seed(folder,lead){
  for(const [file,content] of [
    ['STATUS.md','# 进度\n\n- 当前任务\n- 已完成\n- 待确认\n'],
    ['drafts/result.md','# 研究结论\n\n## 证据\n\n## 局限\n'],
    ...(lead?[['PROJECT.md','# 团队研究项目\n\n## 目标\n\n## 分工与交付时间\n']]:[])
  ]){
    const f=join(folder,file)
    if(!fs.existsSync(f)) fs.writeFileSync(f,content,{flag:'wx'})
  }
}
function openFolder(dir){
  console.log(dir)
  if(process.platform==='win32') execFile(join(process.env.SystemRoot,'explorer.exe'),[dir],()=>{})
}
function hint(e){
  const msg=String(e.message)
  if(/EADDRINUSE/.test(msg)) return '端口已占用。请检查是否已启动另一个负责人窗口。'
  if(/EADDRNOTAVAIL/.test(msg)) return '本机地址已变化，请恢复建组时的网卡和 IP。'
  if(/ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|Timeout/.test(msg)) return '连接失败。请检查负责人窗口、局域网地址以及 TCP 8800 的入站权限。'
  if(/401/.test(msg)) return '邀请无效或凭据已撤销。'
  if(/EEXIST/.test(msg)) return '文件已存在。请检查重复发布、已有目录或同步锁。'
  return msg
}
async function start(){
  fs.mkdirSync(home,{recursive:true,mode:0o700})
  const input=createInterface({input:process.stdin,output:process.stdout})
  const ask=async(q,d='')=>(await input.question(q)).trim()||d
  const settings=join(home,'last.json')
  const recent=fs.existsSync(settings)?read(settings):null
  let dir,lead=false,profile
  console.log('\n  AgentShare 1.3   |   局域网研究协作\n')
  const arg=process.argv[2]
  const action=arg?'2':await ask('1 建组   2 加入   '+(recent?'回车继续上次工作区 ['+recent.owner+']':'')+' > ')
  if(action==='1'){
    const ips=addresses()
    ensure(ips.length,'未检测到局域网 IPv4 地址')
    ips.forEach((ip,i)=>console.log('  '+(i+1)+'  '+ip))
    const ip=ips[Number(await ask('选择其他成员能访问的网卡 [1] > ','1'))-1]
    ensure(ip,'无效的网卡编号')
    const names=(await ask('成员 ID，首位是你，英文逗号分隔 [lead,bob,carol,david,eve] > ','lead,bob,carol,david,eve')).split(/[,，\s]+/).filter(Boolean)
    dir=join(home,randomUUID())
    profile=createHost(dir,ip,names)
    lead=true
  }else if(action==='2'){
    const file=(arg||await ask('拖入本人邀请文件或粘贴路径 > ')).replace(/^"|"$/g,'')
    profile=validate(read(resolve(file)))
    console.log('加入 '+profile.url+'  身份 '+profile.owner)
    ensure((await ask('确认由负责人私下提供此邀请？[y/N] > ')).toLowerCase()==='y','已取消')
    dir=join(home,profile.team+'-'+profile.owner.replace('/','-'))
    fs.mkdirSync(dir,{recursive:true,mode:0o700})
    const f=join(dir,'profile.json')
    if(!fs.existsSync(f)) save(f,profile)
    else ensure(read(f).token===profile.token,'已保存不同的凭据，请检查邀请')
  }else{
    ensure(!action && recent,'请选择 1 或 2')
    dir=recent.dir
    lead=recent.lead
    profile=validate(read(join(dir,'profile.json')))
  }
  const root=join(work,profile.team.slice(0,12),...profile.owner.split('/'))
  fs.mkdirSync(join(root,'..'),{recursive:true,mode:0o700})
  process.env.AGENTSHARE_PROFILE=join(dir,'profile.json')
  atomic(settings,json({dir,lead,owner:profile.owner}))
  if(lead){
    await listen(dir,profile)
    console.log('服务已启动 '+profile.url+'。请保持本窗口开启。')
    if(action==='1'){
      console.log('仅私发对应的个人邀请，切勿共享整个目录。')
      openFolder(join(dir,'invites'))
    }
  }
  if(!fs.existsSync(join(root,'.agentshare','lan.json'))) await lan.run(root,'connect')
  seed(root,lead)
  console.log('Cline 打开此目录，输入「阅读 START.md，开始工作」')
  openFolder(root)
  console.log('STATUS.md 和 auto/ 笔记自动共享，私稿放 drafts/。每 10 秒同步。')
  let last='',active
  async function refresh(force=false){
    if(active) return active
    active=(async()=>{
      try{
        const r=await lan.run(root,'sync')
        const msg=r.errors.length?r.errors.join(' | '):'已同步 · 版本 '+r.cursor+' · 待发 '+r.pending
        if(force||msg!==last) console.log('\n'+msg)
        last=msg
      }catch(e){
        const msg=hint(e)+' 10 秒后重试'
        if(force||msg!==last) console.log('\n'+msg)
        last=msg
      }
    })()
    try{await active}finally{active=null}
  }
  await refresh(true)
  const timer=setInterval(()=>refresh(),10000)
  for(;;){
    const cmd=await ask('\n1 发布  2 发消息  3 看状态  4 打开目录  '+(lead?'5 邀请文件  ':'')+'0 退出 > ')
    if(cmd==='0') break
    try{
      if(cmd==='1'){
        const topic=await ask('草稿名，不含 .md [result] > ','result')
        const version=await ask('版本号 [1] > ','1')
        if(await ask('确认向全组发布 drafts/'+topic+'.md v'+version+'？[y/N] > ')==='y')
          await lan.run(root,'publish',topic,version)
      }else if(cmd==='2'){
        const to=await ask('收件人 ID > ')
        await lan.run(root,'send',to,await ask('消息（团队全员可读） > '))
      }else if(cmd==='4') openFolder(root)
      else if(cmd==='5'&&lead) openFolder(join(dir,'invites'))
      await refresh(true)
    }catch(e){console.log(hint(e))}
  }
  clearInterval(timer)
  if(active) await active
  input.close()
  process.exit(0)
}
if(require.main===module) start().catch(e=>{console.error(hint(e));process.exit(1)})
module.exports={createHost,listen,validate,seed}
