;window.addEventListener('load',async()=>{
 const $=s=>document.querySelector(s)
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const visit=(name)=>location.assign(name+'.html')
 const name=location.pathname.split('/').pop().replace('.html','')||'index'
 let errors=window.__qaErrors
 const click=selector=>{const el=$(selector);if(!el)errors.push('Ausente '+selector);else el.click()}
 const set=(selector,value)=>{const el=$(selector);if(!el){errors.push('Ausente '+selector);return}
  el.value=value;for(const ev of ['input','change'])el.dispatchEvent(new Event(ev,{bubbles:true}))}
 const frame=async(id,delay=750)=>{
  await wait(delay)
  const report={id,screen:name,overflow:document.documentElement.scrollWidth-innerWidth,errors:errors.splice(0,8),controls:document.querySelectorAll('button,input,a').length,
   visible:document.body.innerText.trim().slice(0,140),broken:[...document.images].filter(el=>el.src&&el.complete&&!el.naturalWidth).length}
  if(window.frameForQA)await window.frameForQA(report)
  else await Capacitor.Plugins.Hommy.qaFrame({data:JSON.stringify(report)})
 }
 const pages=['index','clientes','abono','configuracion','ar-homeeasy-v3']
 await wait(name==='index'?9800:1400)
 try{
 switch(name){
 case 'index':
  for(let i=0;i<30&&!localStorage.getItem('hommy.copia.v1');i++)await wait(400)
  if(!localStorage.getItem('hommy.copia.v1'))errors.push('Sin copia')
  if(document.querySelector('.local-tile,#local-refresh,[href="local.html"]'))errors.push('Pantalla adicional')
  await frame('01-inicio')
  window.setTestNetwork(false);await frame('02-sin-red');break
 case 'clientes':
  window.setTestNetwork(false)
  set('#cedula_busqueda','Demo');await frame('03-buscar')
  click('#sugerencias div');await frame('04-cliente')
  if(!$('.v31-order'))errors.push('Falta pedido')
  break
 case 'abono':
  set('#numeroOP','8001');click('.btn-search-op');await wait(450)
  set('#valorAbono','120000');set('#medioPago','EFECTIVO');set('#conceptoAbono','Abono de prueba')
  await frame('05-recibo')
  click('#btn-confirmar-abono');await frame('06-pendiente',1500)
  if(!$('#pending-receipts article'))errors.push('Falta recibo')
  window.setTestNetwork(true);await frame('07-reconexion',1400)
  click('#pending-receipts button:not(.light)')
  if($('#valorAbono').value.replace(/\D/g,'')!=='120000')errors.push('Falta importe')
  await frame('08-revision',1200);break
 case 'configuracion':
  click('.mobile-tab[data-section="seguridad"]')
  const amounts=$('#hommy-amounts')
  if(!amounts||amounts.closest('label').hidden)errors.push('Falta la opción de importes')
  else {amounts.click();amounts.scrollIntoView({block:'center'})}
  await frame('03-seguridad');break
 case 'ar-homeeasy-v3':
  for(const [i,type] of ['sheer','panel','onda'].entries()){
   set('#product',type);await wait(550);set('#'+type+'-width','2.15');set('#'+type+'-height','2.27')
   for(let n=0;n<15&&!window.__HOMEEASY_STUDIO__?.ready;n++)await wait(500)
   if(!window.__HOMEEASY_STUDIO__?.ready)errors.push('Modelo pendiente')
   await frame(50+i+'-ar-'+type,1400)
  }break
 }
 }catch(e){errors.push(String(e));await frame('error-'+name)}
 const next=pages[pages.indexOf(name)+1]
 if(next)visit(next);else await frame('fin')
},{once:true})
