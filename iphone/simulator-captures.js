// Simulator workflow only. No production accounts or writes.
;document.addEventListener('DOMContentLoaded', () => {
  if (!location.pathname.endsWith('login.html')) return
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  setTimeout(async()=>{
    const {salesSummary,milestone,reminders}=window.HommyNotices
    const plugin=window.Capacitor.Plugins.Hommy
    const owner='simulated-user'
    const profile={uid:owner,nombre:'Alejandro'}
    await plugin.alerts({enabled:true,owner})
    let before
    const today=new Date()
    for(const total of [2000000,5500000,8500000]){
      await wait(10500)
      const data={ordenes:[{fecha:new Date(today.getFullYear(),today.getMonth()-1,8),total:8000000},{fecha:today,total}]}
      const update=milestone(salesSummary(data,{meta:5000000},today),before,true)
      before=update.state
      await plugin.team({owner,body:update.body})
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
