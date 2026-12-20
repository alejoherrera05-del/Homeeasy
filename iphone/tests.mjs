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
  assert.match(login,/await window.prepareFaceSession\(\)/)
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
