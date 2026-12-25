import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
function Schedule(){
 const [data,set]=useState(null), [msg,note]=useState('')
 async function load(method='GET',body){
   try{
     const r=await fetch('/api/bookings',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
     if(r.status===401){set(null);note('Войдите для просмотра расписания.');return}
     if(method!=='GET'){
       await load()
       note(({403:'Недостаточно прав',409:'Это время уже занято'})[r.status] || (r.ok?'Бронь обновлена':'Проверьте состояние брони'))
     }else if(r.ok){set(await r.json());note('')}
     else throw Error()
   }catch{note('Нет связи с сервером. Обновите расписание.')}
 }
 useEffect(()=>{load()},[])
 return <><header><h1>Аудитории</h1>{data?.auth&&<form method="post" action="/api/logout"><button>Выйти</button></form>}</header>
 <p role="status">{msg}</p>
 {!data&&msg.startsWith('Войдите')?<a href="/api/login">Войти через Keycloak</a>:<button onClick={()=>load()}>Обновить</button>}
 {data&&<><p>Учебный день · {data.name} {data.manager?'(диспетчер)':''} · БД {data.host}</p>
 <table><thead><tr><th>Время</th>{['301','302','303'].map(x=><th key={x}>Ауд. {x}</th>)}</tr></thead>
 <tbody>{['09:30','11:10','13:00','14:40'].map(slot=><tr key={slot}><th>{slot}</th>{['301','302','303'].map(room=>{
 const b=data.rows.find(x=>x.room===room&&x.slot===slot)
 return <td key={room}>{!b?<button onClick={()=>load('POST',{slot,room})}>Занять</button>:
 b.mine||data.manager?<button className="cancel" onClick={()=>load('DELETE',{id:b.id})}>{b.mine?'Моя · ':''}Отменить</button>:'Занято'}</td>
 })}</tr>)}</tbody></table><p><small>Расписание на один день. Для отмены выберите занятую пару.</small></p></>}</>
}
createRoot(document.getElementById('root')).render(<Schedule/>)
