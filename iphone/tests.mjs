import test from 'node:test'
import assert from 'node:assert/strict'
import notices from './avisos.js'
const {reminders,changes}=notices
const upcoming=(events,now)=>reminders(events,now).map(item=>item.at)
import {readFileSync} from 'node:fs'
const event = (hora,estado='PENDIENTE')=>({hora,estado,fecha:'2030-05-12T00:00:00'})
const at=(h,m)=>new Date(2030,4,12,h,m).getTime()
test('medianoche, mediodía, 24 horas y orden',()=>{
  assert.deepEqual(upcoming([event('18:00'),event('12:00 AM'),event('12:00 PM')],0),[at(0,-15),at(11,45),at(17,45)])
})
test('descarta avisos vencidos, cancelados y horas inválidas',()=>{
  assert.deepEqual(upcoming([event('10:15'),event('28:30'),event('11:00','CANCELADO'),event('11:00 AM')],at(10,0)),[at(10,45)])
  assert.deepEqual(upcoming([],0),[])
})
test('reserva espacio en la cola de iOS',()=>{
  assert.equal(upcoming(Array(72).fill(event('13:00')),0).length,60)
})
test('solo la copia iOS tiene los controles y enlaces de agenda',()=>{
  const read=p=>readFileSync(p,'utf8')
  assert.equal(read('www/calendario.html').match(/window.actualizarAvisos/g).length,6)
  assert.match(read('www/configuracion.html'),/id="iphone-lock"/)
  assert.doesNotMatch(read('../configuracion.html'),/iphone-lock/)
  assert.match(read('www/index.html'),/src="iphone.js"/)
})
test('el formulario de iOS espera un toque antes de mostrar el teclado',()=>{
  const login=readFileSync('www/login.html','utf8')
  const init=login.split('async function initializeLogin()')[1].split('async function handleLogin')[0]
  assert.doesNotMatch(init,/\.focus\(/)
  assert.match(init,/restoreSession/)
})
test('la copia para iPhone enlaza acceso, notificación de prueba y colocación',()=>{
  const login=readFileSync('www/login.html','utf8')
  assert.match(login,/id="iphone-face"/)
  assert.match(login,/protectSession:keep\?window.prepareFaceSession:null/)
  assert.doesNotMatch(login,/await window.prepareFaceSession/)
  const auth=readFileSync('www/homeeasy-auth.js','utf8')
  const signIn=auth.split('async function signIn(')[1].split('async function refreshSession(')[0]
  const protect=signIn.indexOf('await options.protectSession()')
  assert.ok(signIn.indexOf('await requestFirebase(')>=0 && protect>signIn.indexOf('await requestFirebase('))
  assert.ok(signIn.indexOf('sessionFromSignIn(')>protect)
  assert.doesNotMatch(readFileSync('../homeeasy-auth.js','utf8'),/options\.protectSession/)
  assert.match(readFileSync('www/configuracion.html','utf8'),/id="iphone-test"/)
  assert.match(readFileSync('www/ar-homeeasy-v3.html','utf8'),/Colocar en mi ventana/)
})

const account={uid:'u1',nombre:'Alejandro Herrera',email:'alex@example.test'}
const ok=()=>true
function audit(n,props={}) {
  return {id:'a'+n,fecha:new Date(1900000000000+n).toISOString(),estado:'EXITOSO',
    operador:'Daniela Pérez',modulo:'Órdenes',accion:'CREAR',...props}
}
const baseline=changes([audit(1)],account,ok,null).cursor
test('primer arranque sin historial, orden cronológico y relecturas',()=>{
  assert.deepEqual(changes([audit(1)],account,ok,null).messages,[])
  const rows=[audit(4,{modulo:'Cotizaciones'}),audit(3,{modulo:'Abonos',accion:'REGISTRAR'}),audit(2),audit(2),audit(1)]
  const {messages,cursor}=changes(rows,account,ok,baseline)
  assert.deepEqual(messages,['Daniela creó una orden de pedido.','Daniela registró un abono.','Daniela creó una cotización.'])
  assert.deepEqual(changes(rows,account,ok,cursor).messages,[])
  assert.equal(changes([audit(4,{id:'otra'})],account,ok,cursor).messages.length,1)
})
test('sin avisos propios, anulados, fallidos, editados ni fuera de los permisos',()=>{
  const rows=[{operador:' ALEJANDRO  HERRERA '},{operador:account.email},{estado:'FALLIDO'},
    {accion:'EDITAR'},{accion:'ANULAR DOCUMENTO'},{revertida:'SÍ'},{modulo:'Caja'},
    {operador:'Sin identificar'},{modulo:'Abonos',accion:'REGISTRAR'}].map((props,i)=>audit(i+2,props))
  assert.deepEqual(changes(rows,account,key=>key==='pedidos.read',baseline).messages,[])
})
test('el aviso no incluye datos del cliente, correo ni importes',()=>{
  const row=audit(2,{operador:'ana@example.test',resumen:'Cliente privado $500.000'})
  assert.deepEqual(changes([row],account,ok,baseline).messages,['Alguien del equipo creó una orden de pedido.'])
})
test('visita y recordatorio, con cambios, cancelaciones y hora local',()=>{
  const visit={...event('2:30 PM'),categoria:'Visitas técnicas',id:'v1',titulo:'Cliente privado'}
  const payment={...event('16:05'),categoria:'Recordatorios de pago',id:'p1'}
  assert.deepEqual(reminders([visit,visit,payment],at(13,0)),[
    {at:at(14,15),body:'Visita técnica en 15 minutos · 14:30'},
    {at:at(15,50),body:'Recordatorio de pago en 15 minutos · 16:05'}])
  assert.deepEqual(reminders([{...visit,estado:'COMPLETADO'},{...payment,estado:'CANCELADO'}],at(13,0)),[])
  assert.equal(reminders([{...visit,hora:'17:20'}],at(13,0))[0].at,at(17,5))
})

import {runInNewContext} from 'node:vm'
const flush = ()=>new Promise(resolve=>setImmediate(resolve))
function connection() {
  const events={}, pending=[], delivered=[], requests=[], allowed=new Set(['agenda.read','auditoria.read','pedidos.read'])
  const storage=()=>{
    const m=new Map()
    return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}
  }
  const localStorage=storage()
  const state={user:account,enabled:false,rows:[audit(1)],events:[],allowed}
  const plugin={
    async bindAlerts({owner}){if(state.owner!==owner)state.enabled=false;return {alerts:state.enabled}},
    async alerts({enabled,owner}){state.enabled=enabled;state.owner=owner;if(!enabled)pending.length=0;return {alerts:enabled}},
    async schedule({items,owner}){assert.equal(owner,state.owner);pending.splice(0,pending.length,...items)},
    async team({owner,body}){assert.equal(owner,state.owner);delivered.push(body)}
  }
  const addEventListener=(name,callback)=>{events[name]=callback}
  const window={addEventListener,Capacitor:{Plugins:{Hommy:plugin}},
    HomeEasyAuth:{hasPermission:k=>allowed.has(k),getCurrentProfile:()=>state.user,getAppSessionToken:()=>'session'},
    HomeEasyCore:{
      getDeviceInfo:()=>({id:'ios'}),
      async post(args){requests.push(args);return {status:'ok',actividad:await state.rows}},
      async get(args){requests.push(args);return {eventos:await state.events}}
    }}
  const document={hidden:false,addEventListener,getElementById:()=>null}
  runInNewContext(readFileSync('avisos.js','utf8'),{window,document,localStorage,sessionStorage:storage(),
    setInterval:fn=>{events.timer=fn}})
  const emit=async (name,x)=>{events[name](x);await flush()}
  return {state,window,emit,requests,delivered,pending,document,localStorage}
}
const nextVisit={...event('10:00 AM'),categoria:'Visitas técnicas',fecha:'2090-08-16'}
test('sesión → permiso → sincronización al reabrir, sin repetir, y cierre de sesión',async()=>{
  const c=connection()
  await c.emit('homeeasy:index-auth-ready')
  assert.equal(c.requests.length,0)
  c.state.events=[nextVisit]
  await c.window.HommyNotices.setAlerts(true)
  assert.deepEqual(c.requests.map(r=>r.tipo),['GET_AUDITORIA','EVENTOS_TODOS'])
  assert.ok(c.requests.every(r=>r.appSessionToken==='session'))
  assert.equal(c.pending.length,1)
  assert.equal(c.delivered.length,0)
  c.document.hidden=true
  c.state.rows=[audit(2),audit(1)]
  await c.emit('visibilitychange')
  assert.equal(c.requests.length,2)
  c.document.hidden=false
  await c.emit('visibilitychange')
  await c.emit('visibilitychange')
  assert.deepEqual(c.delivered,['Daniela creó una orden de pedido.'])
  await c.emit('homeeasy:auth-change',{detail:{user:null}})
  assert.equal(c.state.enabled,false)
  assert.equal(c.pending.length,0)
  assert.equal(c.localStorage.getItem('hommy.avisos.v1.u1'),null)
})
test('sin auditoría no se pide el historial y una respuesta tardía no restaura una cita borrada',async()=>{
  const c=connection()
  c.state.allowed.delete('auditoria.read')
  await c.emit('homeeasy:page-auth-ready')
  await c.window.HommyNotices.setAlerts(true)
  assert.deepEqual(c.requests.map(r=>r.tipo),['EVENTOS_TODOS'])
  let finish
  c.state.events=new Promise(resolve=>{finish=resolve})
  await c.emit('visibilitychange')
  c.window.actualizarAvisos([])
  finish([nextVisit])
  await flush()
  assert.equal(c.pending.length,0)
})
test('no se entrega una respuesta del usuario anterior tras cambiar de cuenta',async()=>{
  const c=connection()
  await c.emit('homeeasy:page-auth-ready')
  await c.window.HommyNotices.setAlerts(true)
  let finish
  c.state.rows=new Promise(resolve=>{finish=resolve})
  await c.emit('visibilitychange')
  c.state.user={uid:'u2',nombre:'Luis'}
  await c.emit('homeeasy:auth-change',{detail:{user:c.state.user}})
  finish([audit(3)])
  await flush()
  assert.equal(c.state.enabled,false)
  assert.deepEqual(c.delivered,[])
})
test('si falla la red, mantiene visitas y al volver recibe el lote pendiente una sola vez',async()=>{
  const c=connection()
  c.state.events=[nextVisit]
  c.state.allowed.add('abonos.read')
  await c.emit('homeeasy:index-auth-ready')
  await c.window.HommyNotices.setAlerts(true)
  c.state.rows=null
  c.state.events=null
  await c.emit('visibilitychange')
  assert.equal(c.pending.length,1)
  assert.deepEqual(c.delivered,[])
  c.state.rows=[audit(3,{modulo:'Abonos',accion:'REGISTRAR'}),audit(2)]
  c.state.events=[]
  await c.emit('visibilitychange')
  await c.emit('visibilitychange')
  assert.equal(c.pending.length,0)
  assert.deepEqual(c.delivered,['Daniela registró un abono. Daniela creó una orden de pedido.'])
  await c.window.HommyNotices.setAlerts(false)
  assert.equal(c.state.enabled,false)
})

test('la capa de iOS incluye diagnóstico en perfil y seguridad y carga el estilo sin tocar la web',()=>{
  for(const name of ['perfil','configuracion']){
    const html=readFileSync('www/'+name+'.html','utf8')
    assert.equal(html.match(/id="diag-toggle"/g)?.length,1)
    assert.ok(html.indexOf('diagnostico.js')<html.indexOf('iphone.js'))
    assert.match(html,/href="iphone.css"/)
    assert.doesNotMatch(readFileSync('../'+name+'.html','utf8'),/diag-toggle/)
  }
})
test('diagnóstico voluntario con límite y borrado al salir, sin URL, datos de campos ni errores literales',async()=>{
  const map=new Map(),ev={}
  const localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
  const addEventListener=(k,f)=>{ev[k]=f}
  const window={addEventListener,fetch:async()=>({ok:false,status:502})}
  const document={addEventListener,getElementById:()=>null,documentElement:{dataset:{}}}
  runInNewContext(readFileSync('diagnostico.js','utf8'),{window,document,location:{pathname:'/perfil.html'},performance:{now:()=>450},localStorage})
  ev.error({target:window,message:'privado'})
  assert.equal(map.size,0)
  map.set('hommy.diagnostico.v1.activo','1')
  for(let i=0;i<130;i++)ev.error({target:window,message:'privado',lineno:i})
  ev.unhandledrejection({reason:'teléfono privado'})
  await window.fetch('https://example.test/privado?password=oculta',{body:'datos del cliente'})
  window.hommyLog('privado')
  const log=map.get('hommy.diagnostico.v1')
  assert.equal(JSON.parse(log).length,120)
  assert.match(log,/respuesta HTTP",502/)
  assert.doesNotMatch(log,/privado|oculta|cliente|example/)
  ev['homeeasy:auth-change']({detail:{user:null}})
  assert.equal(map.size,0)
})
test('documentos con número ausente se bloquean sin inventar el consecutivo y permiten reintentar',async()=>{
 const field={innerText:'...',replaceChildren(child){this.child=child;this.innerText=child.textContent}}
 const document={addEventListener:()=>{},getElementById:()=>field,createElement:()=>({})}
 const window={hommyLog:()=>{}}
 let value
 runInNewContext(readFileSync('iphone.js','utf8'),{window,document,alert:()=>{},fetch:async()=>({ok:true,json:async()=>({status:'ok',nextPedido:value})})})
 for(value of [undefined,0,'...',null,'-1','undefined']){
   await window.numeroHommy('local','nextPedido','num')
   assert.equal(field.innerText,'Reintentar')
   assert.equal(window.verificarNumeroHommy('num'),false)
 }
 value='0081';field.child.onclick();await flush()
 assert.equal(field.innerText,'0081')
 assert.equal(window.verificarNumeroHommy('num'),true)
 for(const page of ['pedido','abono','cotizacion']){
   const html=readFileSync('www/'+page+'.html','utf8')
   assert.match(html,page==='abono'?/window.receiptNumber\(URL_G\)/:/window.numeroHommy\(URL_G,/)
   assert.match(html,/if \(!window.verificarNumeroHommy/)
 }
})
test('Agenda coloca los controles de cierre por encima del encabezado y admite toques de 44 puntos',()=>{
  const css=readFileSync('www/iphone.css','utf8')
  const page=readFileSync('www/calendario.html','utf8')
  const header=Number(css.match(/#homeeasy-app-header\{z-index:(\d+)/)?.[1])
  for(const selector of ['.fullscreen-modal','.modal']){
    const layer=Number(page.split(selector+' {')[1]?.split('}')[0].match(/z-index:\s*(\d+)/)?.[1])
    assert.ok(header>0 && layer>header)
  }
  assert.match(css,/\.fs-header \[role="button"\].*min-height:44px;min-width:44px/)
})

import offline from './local.js'
const now=new Date(2031,0,17)
const sales=rows=>notices.salesSummary({data:{ordenes:rows}},{meta:5000000},now)
const order=(m,total,estado='ACTIVO')=>({fecha:new Date(2031,m,5).toISOString(),total,estado})
test('ventas · respeta la meta, descarta anuladas y compara enero con diciembre anterior',()=>{
 const stats=sales([order(-1,4200000),order(0,3000000),order(0,9000000,'ANULADA'),order(-2,8800000)])
 assert.equal(stats.previous,4200000);assert.equal(stats.total,3000000)
 assert.equal(notices.milestone(stats,null,false).body,'')
 const a=notices.milestone(stats,null,true)
 assert.match(a.body,/1.200.001/)
 assert.equal(notices.milestone(stats,a.state,true).body,'')
 assert.match(notices.milestone({...stats,day:18},a.state,true).body,/superar/)
 assert.match(notices.milestone({...stats,total:4200000},null,true).body,/\$1 /)
})
test('ventas · meta y récord una vez por mes, sin revelar cifras por defecto',()=>{
 const stats=sales([order(-1,4900000),order(0,5000000)])
 const hit=notices.milestone(stats,null,false)
 assert.match(hit.body,/Cumplimos/);assert.match(hit.body,/Superamos/);assert.doesNotMatch(hit.body,/\d/)
 assert.equal(notices.milestone(stats,hit.state,false).body,'')
 assert.match(notices.milestone({...stats,month:stats.month+1},hit.state,false).body,/Cumplimos/)
 assert.throws(()=>notices.salesSummary({ordenes:[]},{},now))
 assert.throws(()=>sales([{total:100}]))
})
test('ventas · se limita a reportes.read y no se vuelve a avisar al reabrir la misma sesión',async()=>{
 const c=connection()
 c.state.allowed.clear();c.state.allowed.add('reportes.read')
 c.window.HomeEasyCore.get=async({tipo})=>tipo==='GET_META'?{meta:2000}:{ordenes:[{fecha:new Date().toISOString(),total:2300}]}
 await c.emit('homeeasy:index-auth-ready')
 await c.window.HommyNotices.setAlerts(true)
 assert.equal(c.delivered.length,1);assert.match(c.delivered[0],/Cumplimos/)
 await c.emit('visibilitychange')
 assert.equal(c.delivered.length,1)
 c.state.allowed.clear()
 await c.emit('visibilitychange')
 assert.equal(c.delivered.length,1)
})
const demo={status:'ok',clientes:[['ID','Cliente'],['9002','María','312','privado@example.test','Sala']],ordenes:[['Fecha','OP','ID','Nombre','Estado'],['','114','9002','María','ACTIVO',...Array(12),180000],['','115','9002','María','ANULADA',...Array(12),3000]]}
test('copia · busca por nombre, identificación, teléfono y orden y descarta anuladas',()=>{
 const s=offline.snapshot(demo,true,true)
 for(const q of ['maria','9002','312','114'])assert.equal(offline.find(s,q)[0].name,'María')
 assert.equal(offline.find(s,'115').length,0)
 assert.equal(s.bills.length,1)
 assert.doesNotMatch(JSON.stringify(s),/privado/)
 assert.throws(()=>offline.snapshot({},true,true))
})
test('copia · respeta permisos de clientes y pedidos y limita el abono al saldo',()=>{
 const s=offline.snapshot(demo,false,true)
 assert.equal(s.people[0].phone,undefined)
 assert.equal(offline.snapshot(demo,true,false).bills.length,0)
 for(const n of [0,-1,1.1,180001])assert.equal(offline.valid(s.bills[0],n,'EFECTIVO'),false)
 assert.equal(offline.valid(s.bills[0],180000,'TARJETA'),true)
 assert.equal(offline.valid(s.bills[0],1000,'OTRO'),false)
})
test('Inicio, Clientes y Abonos usan recursos incluidos y los controles de siempre sin ruta de descarga',()=>{
 for(const name of ['index','clientes','abono']){
   const page=readFileSync('www/'+name+'.html','utf8')
   assert.doesNotMatch(page,/local\.html|id="local-refresh"|<script[^>]*src="https?:|<link[^>]*href="https?:/)
   assert.match(page,/ui\/bootstrap/)
   assert.match(page,/src="local.js"/)
 }
 const form=readFileSync('www/abono.html','utf8')
 for(const hook of ['VERIFICAR_SALDO','obtenerIntentoAbono',"localPayment('sending'","requestId: requestIdAbono","localPayment('done')",'handleSavedReceipt(ordenActual)'])assert.ok(form.includes(hook))
 assert.match(readFileSync('ios/App/App/SceneDelegate.swift','utf8'),/completeFileProtection/)
 assert.doesNotMatch(readFileSync('local.js','utf8'),/location[.](replace|assign)|local-sync|local-refresh/)
})
test('Caja y acceso de iPhone incluyen recursos locales y un teclado adaptable',()=>{
  for(const page of ['caja','login','calendario','configuracion','cotizacion','pedido']){
    const html=readFileSync('www/'+page+'.html','utf8')
    assert.doesNotMatch(html,/(?:href|src)="https:\/\/[^"]*(?:font-awesome\/6\.4\.0|bootstrap@5\.3\.0|sweetalert2@11)/)
  }
  const css=readFileSync('www/iphone.css','utf8')
  assert.match(css,/#pin-screen\s*\{[^}]*overflow-y:auto/)
  assert.match(css,/@media \(orientation:landscape\)[\s\S]*#pin-screen \.pin-pad \{grid-area:/)
})
test('Seguridad muestra importes aunque se valide la cuenta antes de cargar la pantalla',async()=>{
  const c=connection()
  c.state.allowed.add('reportes.read')
  c.document.readyState='loading'
  await c.emit('homeeasy:page-auth-ready')
  const label={hidden:true}
  const box={closest:()=>label}
  c.document.getElementById=id=>id==='hommy-amounts'?box:null
  c.document.readyState='interactive'
  await c.emit('DOMContentLoaded')
  assert.equal(label.hidden,false)
  assert.equal(box.checked,false)
})
test('visor · al cambiar de modelo cancela la espera anterior sin bloquear el nuevo',async()=>{
  const source=readFileSync('www/production/studio-core.js','utf8')
  const {HomeEasyStudioController}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
  const viewer=Object.assign(new EventTarget(),{dataset:{},removeAttribute(){}})
  const arButton=Object.assign(new EventTarget(),{dataset:{}})
  const controller=new HomeEasyStudioController({viewer,arButton})
  controller.callbacks.onDebug=()=>{}
  const first=controller._waitForViewer(0,'blob:old')
  controller.invalidateActive()
  const next=controller._waitForViewer(controller.buildToken,'blob:new')
  viewer.dispatchEvent(new Event('load'))
  await Promise.all([first,next])
  assert.equal(controller.cancelViewerWait,null)
  assert.equal(viewer.src,'blob:new')
})
