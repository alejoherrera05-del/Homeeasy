import test from 'node:test'
import assert from 'node:assert/strict'
import upcoming from './iphone.js'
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
