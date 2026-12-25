import express from 'express'
import pg from 'pg'
import {randomBytes,createHash} from 'node:crypto'
import {createRemoteJWKSet,jwtVerify} from 'jose'

const app=express()
app.use(express.json())
const auth=process.env.MODE==='auth'
const origin='http://localhost:8082'
const realm='/realms/rooms'
const path=realm+'/protocol/openid-connect'
const keys=createRemoteJWKSet(new URL('http://web'+path+'/certs'))
const redirect_uri=origin+'/api/callback', client_id='rooms-web'
const sessions=new Map(), id=()=>randomBytes(32).toString('base64url')
setInterval(()=>{for(const [k,v] of sessions) if(v.end<Date.now()) sessions.delete(k)},30000)
app.use((req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(!['GET','HEAD'].includes(req.method) && req.get('Origin')!==(auth?origin:'http://localhost:8081')) return res.sendStatus(403)
  const sid=req.headers.cookie?.match(/(?:^|; *)roomsid=([^;]+)/)?.[1]
  const item=sessions.get(sid)
  if(item?.end>Date.now()) req.session=item
  req.replace=data=>{
    sessions.delete(sid)
    const key=id()
    sessions.set(key,data)
    res.cookie('roomsid',key,{httpOnly:true,sameSite:'lax',path:'/'})
  }
  next()
})
if(auth){
  app.get('/api/login',(req,res)=>{
    const state=id(),nonce=id(),verifier=id()
    req.replace({state,nonce,verifier,end:Date.now()+180000})
    const code_challenge=createHash('sha256').update(verifier).digest('base64url')
    res.redirect(origin+path+'/auth?'+new URLSearchParams({client_id,redirect_uri,response_type:'code',
      scope:'openid profile',state,nonce,code_challenge,code_challenge_method:'S256'}))
  })
  app.get('/api/callback',async(req,res)=>{
    const s=req.session
    if(!s?.state || s.state!==req.query.state || !req.query.code) return res.sendStatus(400)
    const r=await fetch('http://web'+path+'/token',{method:'POST',body:new URLSearchParams({
      code:req.query.code,client_id,redirect_uri,grant_type:'authorization_code',
      client_secret:'@@CLIENT@@',code_verifier:s.verifier})})
    if(!r.ok) return res.sendStatus(401)
    const token=await r.json()
    const options={issuer:origin+realm,algorithms:['RS256']}
    const {payload:user}=await jwtVerify(token.id_token,keys,{...options,audience:client_id})
    const {payload:access}=await jwtVerify(token.access_token,keys,options)
    if(user.nonce!==s.nonce || access.azp!==client_id || user.sub!==access.sub) return res.sendStatus(403)
    req.replace({uid:user.sub,name:user.preferred_username,manager:!!access.realm_access?.roles.includes('dispatcher'),
      end:1000*Math.min(user.exp,access.exp),hint:token.id_token})
    res.redirect('/')
  })
  app.post('/api/logout',(req,res)=>{
    const hint=req.session?.hint
    req.replace({end:0})
    res.redirect(303,hint?origin+path+'/logout?'+new URLSearchParams({id_token_hint:hint,post_logout_redirect_uri:origin+'/'}):'/')
  })
}
app.use((req,res,next)=>{
  req.actor=auth?req.session:{uid:'demo',name:'demo',manager:false}
  if(!req.actor?.uid) return res.sendStatus(401)
  next()
})
// При каждом запросе проверяем роль узла. Повторно INSERT при обрыве связи не отправляем.
let preferred='db'
async function primary(){
  for(const host of auth?['db']:[preferred,preferred==='db'?'standby':'db']){
    const c=new pg.Client({host,user:'booking',database:'rooms',password:'@@APP@@',connectionTimeoutMillis:1300,query_timeout:4000})
    c.on('error',()=>{})
    try{
      await c.connect()
      if(!(await c.query('select pg_is_in_recovery() as replica')).rows[0].replica){ preferred=host; return {c,host} }
    }catch(err){console.warn(host,err.message)}
    await c.end().catch(()=>{})
  }
  throw Error('Нет основного узла')
}
app.all('/api/bookings',async(req,res)=>{
  const {uid,name,manager}=req.actor
  const {c,host}=await primary()
  try{
    if(req.method==='GET'){
      const {rows}=await c.query('SELECT id,room,slot,owner_id=$1 AS mine FROM bookings ORDER BY slot,room',[uid])
      return res.json({name,manager,auth,host,rows})
    }
    const {room,slot,id}=req.body
    if(req.method==='POST'){
      if(!['301','302','303'].includes(room)||!['09:30','11:10','13:00','14:40'].includes(slot)) return res.sendStatus(400)
      const r=await c.query('INSERT INTO bookings VALUES(gen_random_uuid(),$1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',[room,slot,uid])
      return r.rowCount?res.status(201).json(r.rows[0]):res.sendStatus(409)
    }
    if(req.method==='DELETE'){
      const r=await c.query('DELETE FROM bookings WHERE id::text=$1 AND (owner_id=$2 OR $3)',[id,uid,manager])
      return res.sendStatus(r.rowCount?204:403)
    }
    res.sendStatus(405)
  }finally{await c.end()}
})
app.use((err,req,res,next)=>{console.error(err.message);res.sendStatus(503)})
app.listen(3000)

