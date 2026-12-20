// Simulator workflow only. No production accounts or writes.
;document.addEventListener('DOMContentLoaded', () => {
  if (!location.pathname.endsWith('login.html')) return
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  setTimeout(async()=>{
    const {changes,reminders}=window.HommyNotices
    const plugin=window.Capacitor.Plugins.Hommy
    const owner='simulated-user'
    const profile={uid:owner,nombre:'Alejandro'}
    await plugin.alerts({enabled:true,owner})
    let cursor=changes([],profile,()=>true,null).cursor
    for (const [modulo,accion] of [['Órdenes','CREAR'],['Abonos','REGISTRAR'],['Cotizaciones','CREAR']]) {
      await wait(12000)
      const row={id:modulo,fecha:new Date().toISOString(),operador:'Daniela',estado:'EXITOSO',modulo,accion}
      const result=changes([row],profile,()=>true,cursor)
      cursor=result.cursor
      await plugin.team({owner,body:result.messages[0]})
    }
    const d=new Date(Date.now()+16*60000)
    const fecha=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')
    const hora=d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')
    const items=reminders([{fecha,hora,estado:'PENDIENTE',categoria:'Visitas técnicas'}],Date.now()-60000)
    // Shorten the wait in the simulator to keep the test independent of the wall clock.
    items[0].at=Date.now()+45000
    await plugin.schedule({owner,items})
  },24000)
})
