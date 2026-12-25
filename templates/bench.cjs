const {argon2Sync,pbkdf2Sync,randomBytes}=require('node:crypto')
const nonce=randomBytes(16),message=Buffer.from('local test password')
for(const [name,fn] of Object.entries({
 argon2id:()=>argon2Sync('argon2id',{message,nonce,memory:7168,passes:5,parallelism:1,tagLength:32}),
 pbkdf2:()=>pbkdf2Sync(message,nonce,210000,32,'sha512')
})){
 fn()
 const times=[]
 for(let i=0;i<31;i++){
   const start=performance.now()
   fn()
   times.push(performance.now()-start)
 }
 console.log(name,times.sort((a,b)=>a-b)[15].toFixed(2),'ms')
}
