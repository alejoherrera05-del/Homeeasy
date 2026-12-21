// Only the iOS bundle loads this file. Never persist audit rows, profiles or tokens.
(() => {
  const rules = new Map([
    ['ordenes:crear', ['pedidos.read', 'creó una orden de pedido']],
    ['pedidos:crear', ['pedidos.read', 'creó una orden de pedido']],
    ['abonos:registrar', ['abonos.read', 'registró un abono']],
    ['cotizaciones:crear', ['cotizaciones.read', 'creó una cotización']]
  ])
  const norm = value => String(value || '').trim().replace(/\s+/g,' ').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')

  function changes(rows, profile, allowed, cursor) {
    const own = new Set([profile.uid, profile.nombre, profile.email].map(norm))
    const entries = rows.map(row=>({row, stamp:Date.parse(row?.fecha), id:String(row?.id || '')}))
      .filter(x=>x.id && Number.isFinite(x.stamp)).sort((a,b)=>a.stamp-b.stamp)
    if (rows.length && !entries.length) throw Error('Formato de actividad no reconocido.')
    const messages = []
    let stamp = cursor?.stamp || 0
    const ids = new Set(cursor?.ids || [])
    for (const {row, stamp:time, id} of entries) {
      if (time < stamp || ids.has(id)) continue
      if (time > stamp) { stamp=time; ids.clear() }
      ids.add(id)
      if (!cursor || norm(row.estado)!=='exitoso' || ['si','true','1'].includes(norm(row.revertida))) continue
      const rule = rules.get(norm(row.modulo)+':'+norm(row.accion))
      const operator = norm(row.operador)
      if (!rule || !allowed(rule[0]) || !operator || own.has(operator) || operator==='sin identificar') continue
      const name = String(row.operador).trim().split(/\s/)[0]
      const actor = /^[\p{L}'’-]{2,30}$/u.test(name) ? name : 'Alguien del equipo'
      messages.push(actor+' '+rule[1]+'.')
    }
    return {cursor:{stamp,ids:[...ids]}, messages}
  }

  function reminders(events, now = Date.now()) {
    const items = new Map()
    for (const event of events) {
      if (norm(event?.estado)!=='pendiente') continue
      const date = /^(\d{4})-(\d\d)-(\d\d)(?:T|$)/.exec(event.fecha)
      const time = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM)?$/i.exec(String(event.hora).trim())
      if (!date || !time) continue
      let h = Number(time[1])
      if (time[3]) {
        if (h < 1 || h > 12) continue
        h = h % 12 + (time[3].toUpperCase() === 'PM' ? 12 : 0)
      }
      if (h > 23) continue
      const d = new Date(+date[1], +date[2]-1, +date[3], h, +time[2])
      if (d.getDate() !== +date[3] || d.getMonth() !== +date[2]-1) continue
      const at = d.getTime() - 900000
      if (at <= now) continue
      const cat = norm(event.categoria)
      const label = cat.includes('visita') ? 'Visita técnica' : cat.includes('instalaci') ? 'Instalación'
        : cat.includes('pago') ? 'Recordatorio de pago' : cat.includes('garant') ? 'Garantía'
        : cat.includes('tributaria') ? 'Obligación tributaria' : 'Recordatorio'
      const clock = String(h).padStart(2,'0')+':'+time[2]
      items.set(event.id || Symbol(), {at, body:label+' en 15 minutos · '+clock})
    }
    return [...items.values()].sort((a,b)=>a.at-b.at).slice(0,60)
  }

  function salesSummary(report,goal,now=new Date()) {
    const rows=report?.data?.ordenes??report?.ordenes
    if(!Array.isArray(rows)||[report,goal].some(x=>['error','failed','unauthorized'].includes(norm(x?.status))))throw Error('Informe no disponible.')
    const target=Number(goal?.meta??goal?.valor??goal?.data?.meta)
    if(!Number.isFinite(target)||target<=0)throw Error('Meta sin configurar.')
    const month=d=>d.getFullYear()*12+d.getMonth()
    let total=0,previous=0
    for(const order of rows){
      if(norm(order?.estado)==='anulada')continue
      const date=new Date(order?.fecha)
      const value=Number(order?.total)
      if(!order?.fecha||isNaN(date.getTime())||order.total==null||!Number.isFinite(value))throw Error('Informe incompleto.')
      const age=month(now)-month(date)
      if(age===0)total+=value
      if(age===1)previous+=value
    }
    return {month:month(now),day:now.getDate(),total,previous,target}
  }

  function milestone({month,day,total,previous,target},before,amounts){
    const state=before?.month===month?{...before}:{month}
    const money=n=>'$'+Math.round(n).toLocaleString('es-CO')
    const notes=[]
    if(total>=target && state.goal!==target){
      state.goal=target
      notes.push('¡Cumplimos la meta de ventas del mes!')
    }
    if(previous>0 && total>previous && !state.record){
      state.record=true
      notes.push('¡Superamos las ventas del mes pasado!')
    }
    if(!notes.length && state.day!==day && amounts){
      if(previous>0 && total<=previous){
        const gap=Math.floor(previous-total)+1
        notes.push('Nos falta vender '+money(gap)+' para superar el mes pasado.')
      }else if(total<target)notes.push('Faltan '+money(Math.ceil(target-total))+' para cumplir la meta del mes.')
    }
    if(notes.length)state.day=day
    return {state,body:notes.join(' ')}
  }

  if (typeof window==='undefined') { module.exports={changes,reminders,salesSummary,milestone}; return }

  const plugin = () => window.Capacitor?.Plugins?.Hommy
  const profile = () => window.HomeEasyAuth?.getCurrentProfile()
  const can = permission => !!window.HomeEasyAuth?.hasPermission(permission)
  const canReadTeam = () => can('auditoria.read') && [...rules.values()].some(([key])=>can(key))
  const key = uid => 'hommy.avisos.v1.'+uid
  let owner, revision=0, enabled=false, busy=false, agendaVersion=0
  const current = v => enabled && revision===v && owner===profile()?.uid
  const report = text => {
    const el = document.getElementById('iphone-sync')
    if (el) el.textContent=text
  }
  const salesKey=uid=>'hommy.ventas.v1.'+uid
  const option=uid=>'hommy.importes.v1.'+uid
  const canSell=()=>can('reportes.read')
  async function sales(v,auth,api){
    if(!canSell())return
    const uid=owner,key=salesKey(uid)
    let last
    try{last=JSON.parse(localStorage.getItem(key))}catch{}
    const age=Date.now()-Number(last?.checked)
    if(age>=0&&age<300000)return
    const get=tipo=>api.get({tipo,t:Date.now(),dispositivoId:api.getDeviceInfo().id,appSessionToken:auth.getAppSessionToken()},{timeoutMs:30000})
    const [rows,goal]=await Promise.all([get('GET_REPORTES'),get('GET_META')])
    if(!current(v)||!canSell())return
    const {state,body}=milestone(salesSummary(rows,goal),last,localStorage.getItem(option(uid))==='1')
    if(body)await plugin().team({owner,body})
    if(current(v))localStorage.setItem(key,JSON.stringify({...state,checked:Date.now()}))
  }
  async function activity(v, auth, api) {
    if (!canReadTeam()) { localStorage.removeItem(key(owner)); return }
    const data=await api.post({tipo:'GET_AUDITORIA',pin:'AUTH_SESSION',limite:200,
      appSessionToken:auth.getAppSessionToken()},{timeoutMs:30000})
    if (!current(v) || !canReadTeam()) return
    if (data?.status!=='ok' || !Array.isArray(data.actividad)) throw Error('Actividad no disponible.')
    let saved
    try { saved=JSON.parse(localStorage.getItem(key(owner))) } catch { saved=null }
    if (!Number.isFinite(saved?.stamp) || !Array.isArray(saved?.ids)) saved=null
    const {cursor,messages}=changes(data.actividad,profile(),can,saved)
    if (messages.length) {
      const visible=messages.slice(-2).reverse()
      const extra=messages.length-visible.length
      const body=visible.join(" ")+(extra ? ' Y '+extra+(extra===1?' movimiento más.':' movimientos más.') : '')
      await plugin().team({owner,body})
    }
    if (current(v)) localStorage.setItem(key(owner),JSON.stringify(cursor))
  }
  async function schedule(events,v) {
    if (!current(v)) return
    await plugin().schedule({owner,items:can('agenda.read')?reminders(events):[]})
  }
  async function agenda(v,auth,api) {
    if (!can('agenda.read')) return schedule([],v)
    const version=agendaVersion
    const data=await api.get({tipo:'EVENTOS_TODOS',appSessionToken:auth.getAppSessionToken(),
      dispositivoId:api.getDeviceInfo().id},{timeoutMs:30000})
    if (version!==agendaVersion || !current(v)) return
    if (!Array.isArray(data?.eventos) || data.requiresLogin || data.status==='error') throw Error('Agenda no disponible.')
    await schedule(data.eventos,v)
  }
  window.actualizarAvisos=events=>{
    agendaVersion++
    schedule(events,revision).catch(()=>report('No se pudieron actualizar los recordatorios.'))
  }
  async function refresh(force=false) {
    const v=revision
    if (!current(v) || busy || document.hidden || !window.HomeEasyAuth.getAppSessionToken()) return
    const started=Date.now()
    const last=Number(sessionStorage.getItem(key(owner)))
    if (!force && last && started-last<55000) return
    busy=true
    report('Sincronizando avisos…')
    const args=[v,window.HomeEasyAuth,window.HomeEasyCore]
    const results=await Promise.allSettled([activity(...args),agenda(...args),sales(...args)])
    if (revision!==v) return
    busy=false
    if (!current(v)) return
    const failed=results.flatMap((r,i)=>r.status==='rejected'?[['actividad','agenda','ventas'][i]]:[])
    if (!canSell() && !canReadTeam() && !can('agenda.read')) { report('Tu rol no tiene acceso a estos avisos.'); return }
    if (failed.includes('actividad')) window.hommyLog?.('error actividad')
    if (failed.includes('agenda')) window.hommyLog?.('error agenda')
    if (!failed.length) sessionStorage.setItem(key(owner),String(started))
    report(failed.length ? 'No se actualizó '+failed.join(' ni ')+'. Se reintentará automáticamente.' :
      [canReadTeam()?'Actividad del equipo':'',can('agenda.read')?'Agenda':'',canSell()?'Ventas':''].filter(Boolean).join(' · ')+' al día.')
  }
  function stop() {
    revision++
    enabled=busy=false
    if(owner) {
      localStorage.removeItem(key(owner))
      sessionStorage.removeItem(key(owner))
    }
    report('')
  }
  async function ready() {
    const uid=profile()?.uid
    if (!uid || !plugin()) return
    const v=++revision
    busy=enabled=false
    owner=uid
    const state=await plugin().bindAlerts({owner})
    // A cached session and a fast native callback can precede the settings markup.
    if (document.readyState==='loading') {
      await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
    }
    if (revision!==v || profile()?.uid!==uid) return
    enabled=state.alerts
    const button=document.getElementById('iphone-alert')
    if (button) button.textContent=enabled?'Desactivar':'Activar'
    const amounts=document.getElementById('hommy-amounts')
    if(amounts&&canSell()){
      amounts.closest('label').hidden=false
      amounts.checked=localStorage.getItem(option(uid))==='1'
      amounts.onchange=()=>{
        if(uid!==profile()?.uid||!canSell())return
        localStorage.setItem(option(uid),amounts.checked?'1':'0')
        const k=salesKey(uid)
        let old
        try{old=JSON.parse(localStorage.getItem(k))}catch{}
        localStorage.setItem(k,JSON.stringify({...old,checked:0}))
        refresh(true)
      }
    }
    if (enabled) await refresh()
    else stop()
  }
  async function setAlerts(on) {
    const uid=profile()?.uid
    if (!uid || uid!==owner) throw Error('Espera a que se valide tu sesión.')
    if (on && !canSell() && !can('agenda.read') && !canReadTeam()) throw Error('Tu rol no permite consultar estos avisos.')
    stop()
    const state=await plugin().alerts({owner,enabled:on})
    if (state.alerts && profile()?.uid===uid) { enabled=true; await refresh(true) }
    return state
  }
  window.HommyNotices={setAlerts,changes,reminders}
  for (const event of ['homeeasy:index-auth-ready','homeeasy:page-auth-ready'])
    window.addEventListener(event,()=>ready().catch(()=>report('No se pudieron iniciar los avisos.')))
  window.addEventListener('homeeasy:auth-change',({detail})=>{
    if (!detail.user || (owner && detail.user.uid!==owner)) {
      if(owner)localStorage.removeItem(option(owner))
      stop()
      owner=null
      plugin()?.alerts({enabled:false}).catch(()=>{})
    }
  })
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(true) })
  window.addEventListener('pageshow',event=>{ if(event.persisted) ready().catch(()=>{}) })
  window.addEventListener('pagehide',()=>{revision++; enabled=busy=false})
  setInterval(()=>refresh(),60000)
})()
