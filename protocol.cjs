'use strict'
const {id,ensure}=require('./agentshare.cjs')

// The server derives the owner from the credential. Clients never supply a storage path.
function parts(key){
  ensure(typeof key==='string' && key.length<=128,'Invalid key')
  if(key==='STATUS.md'||key==='PROJECT.md') return [key]
  const [kind,name,v,...extra]=key.split('/')
  if(kind==='auto' && v===undefined && name?.endsWith('.md')){
    id(name.slice(0,-3))
    return [kind,name]
  }
  if(kind==='published' && !extra.length && /^v[1-9][0-9]{0,7}$/.test(v))
    return [kind,id(name),v+'.md']
  if(kind==='message' && v===undefined && /^[0-9a-f-]{36}$/.test(name))
    return [kind,name]
  throw Error('Invalid key')
}
module.exports={parts}
