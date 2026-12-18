#!/usr/bin/env node
'use strict'
const fs=require('node:fs')
const https=require('node:https')
const {join,resolve}=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {randomBytes,randomUUID}=require('node:crypto')
const {hash,id,ensure,json}=require('./agentshare.cjs')
const {parts}=require('./protocol.cjs')

function init(root,url,cert,...names){
  const endpoint=new URL(url)
  ensure(endpoint.protocol==='https:' && endpoint.origin+'/'===endpoint.href,'HTTPS origin required')
  const members=names.map(n=>{
    const [user,agent='main',...rest]=n.split('/')
    ensure(!rest.length,'Expected user or user/agent')
    return id(user)+'/'+id(agent)
  })
  ensure(members.length && new Set(members).size===members.length,'Unique agents required')
  const ca=fs.readFileSync(cert,'utf8')
  ensure(ca.includes('BEGIN CERTIFICATE') && !ca.includes('PRIVATE KEY'),'Expected public CA certificate')
  fs.mkdirSync(root,{mode:0o700})
  const team=randomUUID(),auth={}
  const save=(file,data)=>fs.writeFileSync(join(root,file),json(data),{mode:0o600,flag:'wx'})
  for(const owner of members){
    const token=randomBytes(32).toString('hex')
    auth[hash(token)]=owner
    save(owner.replace('/','.')+'.json',{url:endpoint.origin,ca,team,owner,token})
  }
  save('server.json',{team,auth,members})
  const db=new DatabaseSync(join(root,'team.db'))
  try{
    db.exec(`CREATE TABLE events (
      rev INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL,
      key TEXT NOT NULL, body TEXT NOT NULL, sha TEXT NOT NULL,
      recipient TEXT NOT NULL, time TEXT NOT NULL);
      CREATE INDEX latest ON events(owner,key,rev);
      CREATE TABLE identity (team TEXT PRIMARY KEY);`)
    db.prepare('INSERT INTO identity VALUES (?)').run(team)
  }finally{db.close()}
}
function service(root,cert,key){
  const cfg=JSON.parse(fs.readFileSync(join(root,'server.json'),'utf8'))
  const db=new DatabaseSync(join(root,'team.db'))
  ensure(db.prepare('SELECT team FROM identity').get()?.team===cfg.team,'Database mismatch')
  const last=db.prepare('SELECT rev,sha,recipient FROM events WHERE owner=? AND key=? ORDER BY rev DESC LIMIT 1')
  const add=db.prepare('INSERT INTO events(owner,key,body,sha,recipient,time) VALUES(?,?,?,?,?,?)')
  const feed=db.prepare('SELECT * FROM events WHERE rev>? ORDER BY rev LIMIT 16')
  const server=https.createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key),minVersion:'TLSv1.2'},async(req,res)=>{
    function reply(code,value){
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(json(value))
    }
    try{
      const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')
      const owner=token && cfg.auth[hash(token[1])]
      if(!owner || req.headers['x-team']!==cfg.team) return reply(401,{error:'Unauthorized'})
      const route=new URL(req.url,'https://localhost')
      if(req.method==='GET' && route.pathname==='/changes'){
        const cursor=Number(route.searchParams.get('after'))
        ensure(Number.isSafeInteger(cursor)&&cursor>=0,'Invalid cursor')
        const rows=feed.all(cursor)
        return reply(200,{owner,members:cfg.members,rows,more:rows.length===16})
      }
      if(req.method!=='POST'||route.pathname!=='/write') return reply(404,{error:'Route'})
      let size=0
      const chunks=[]
      for await(const chunk of req){
        size+=chunk.length
        if(size>2*1024*1024) return reply(413,{error:'Too large'})
        chunks.push(chunk)
      }
      const {key,body,base=0,recipient=''}=JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const [kind]=parts(key)
      ensure(typeof body==='string' && Buffer.byteLength(body)<=256*1024 && !body.includes('\0'),'Invalid body')
      if(kind==='PROJECT.md' && owner!==cfg.members[0]) return reply(403,{error:'Lead only'})
      if(kind==='message') ensure(cfg.members.some(x=>x.split('/')[0]===recipient),'Unknown recipient')
      else ensure(recipient==='','Unexpected recipient')
      const sha=hash(body)
      let answer
      // Compare and append under one SQLite write lock, without awaiting network I/O.
      db.exec('BEGIN IMMEDIATE')
      try{
        const old=last.get(owner,key)
        if(old && old.sha===sha && old.recipient===recipient) answer={rev:old.rev}
        else if((old && ['published','message'].includes(kind)) || base!==(old?.rev??0))
          answer={error:'Conflict',current:old?.rev??0}
        else answer={rev:Number(add.run(owner,key,body,sha,recipient,new Date().toISOString()).lastInsertRowid)}
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
      reply(answer.error?409:200,answer)
    }catch(e){
      if(e.code?.startsWith('ERR_SQLITE')) console.error(e.message)
      if(!res.headersSent) reply(400,{error:'Request failed'})
    }
  })
  server.on('close',()=>db.close())
  return server
}
if(require.main===module){
  const [cmd,dir,...args]=process.argv.slice(2)
  ensure(dir && ['init','serve'].includes(cmd),'node server.cjs init|serve <data-dir> ...')
  if(cmd==='init') init(resolve(dir),...args)
  else{
    const [cert,key,host='127.0.0.1',port='8800']=args
    service(resolve(dir),cert,key).listen(Number(port),host,()=>console.log('AgentShare listening',host,port))
  }
}
module.exports={init,service}
