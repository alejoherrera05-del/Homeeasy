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
 const pages=['index','login','activar-cuenta','clientes','ventas','cotizacion','cotizador-persianas','seguimiento','pedido','reportes','abono','caja','documentos','calendario','perfil','Hommychat','configuracion','ar-homeeasy-v3']
 await wait(name==='index'?4300:1200)
 try{
 switch(name){
 case 'index':
  await frame('00-apertura',0)
  for(let i=0;i<20&&$('#intro-curtain')?.offsetHeight;i++)await wait(300)
  for(let i=0;i<30&&!localStorage.getItem('hommy.copia.v1');i++)await wait(400)
  if(!localStorage.getItem('hommy.copia.v1'))errors.push('Sin copia')
  if(document.querySelector('.local-tile,#local-refresh,[href="local.html"]'))errors.push('Pantalla adicional')
  await frame('01-inicio')
  window.setTestNetwork(false);await frame('01d-sin-red')
  window.setTestNetwork(true)
  click('.bell-container');await frame('01b-recordatorios');click('.notification-close')
  scrollTo(0,document.body.scrollHeight);await frame('01c-operacion')
  scrollTo(0,0);await wait(450);click('[onclick*="openSheet"][onclick*="cotizacion"]');await frame('02-menu-cotizacion')
  window.closeSheet('sheet-cotizacion');await wait(500);click('[onclick*="openSheet"][onclick*="pedido"]');await frame('03-menu-pedido');break
 case 'login':
  await frame('04-acceso');click('#submitButton');await frame('05-validacion');click('#forgotButton');await frame('06-recuperar');break
 case 'activar-cuenta':await frame('06b-invitacion');break
 case 'clientes':
  window.setTestNetwork(false)
  await frame('07-clientes');set('#cedula_busqueda','Demo');await frame('08-busqueda')
  if($('#sugerencias div')){click('#sugerencias div');await frame('08b-ficha')}
  if(!$('.v31-order'))errors.push('Falta pedido')
  break
 case 'ventas':
  await frame('09-ventas');set('#searchInput','8001');click('.detail-trigger');await frame('10-detalle');break
 case 'cotizacion':case 'pedido':
  if($('#n_cot_display button')){
    await frame('11a-sin-numero');click('#n_cot_display button');await wait(500)
  }
  set('#nombre','Cliente Demo');set('#tabla-body .cant','2');set('#tabla-body .precio','135000')
  const total=$(name==='pedido'?'#total_pedido_val':'#total_val')
  if(total?.textContent.replace(/\D/g,'')!=='270000')errors.push('Revisar total '+total?.textContent)
  await frame(name==='pedido'?'15-pedido':'11-cotizacion')
  scrollTo(0,document.body.scrollHeight);await frame(name==='pedido'?'16-totales-pedido':'12-totales-cotizacion');break
 case 'cotizador-persianas':
  click('#add-item');await frame('13-persianas');break
 case 'seguimiento':await frame('14-seguimiento');break
 case 'reportes':await frame('17-reportes');break
 case 'abono':
  set('#numeroOP','8001');click('.btn-search-op');await wait(450)
  set('#valorAbono','120000');set('#medioPago','EFECTIVO');set('#conceptoAbono','Abono de prueba')
  await frame('18-abono')
  click('#btn-confirmar-abono');await frame('18b-pendiente',1500)
  if(!$('#pending-receipts article'))errors.push('Falta recibo')
  window.setTestNetwork(true);await frame('18c-reconexion',1400)
  click('#pending-receipts button:not(.light)')
  if($('#valorAbono').value.replace(/\D/g,'')!=='120000')errors.push('Falta importe')
  await frame('18d-revision',1200);break
 case 'caja':
  for(const control of document.querySelectorAll('#pin-screen button')){
    const rect=control.getBoundingClientRect()
    if(rect.top<0||rect.bottom>innerHeight||rect.left<0||rect.right>innerWidth)errors.push('Teclado de Caja fuera de pantalla')
  }
  await frame('19-caja-pin')
  document.querySelectorAll('.num-key').forEach((b,i)=>{if(i<4)b.click()});click('#pin-submit');await frame('20-caja',1200);break
 case 'documentos':
  for(const [i,tab] of ['billing','package','official','history'].entries()){click('[data-tab="'+tab+'"]'); await frame(21+i+'-doc-'+tab)}break
 case 'calendario':
  await frame('25-agenda');click('.fab');set('#eventType','Visitas técnicas');set('#eventTitle','Medir ventana de sala');await frame('26-nueva-visita')
  click('#eventModal .btn-cancel');click('[onclick="abrirProximos()"]');await frame('27-proximos')
  for(const [id,fn] of [['upcomingModal','cerrarProximos'],['searchModal','cerrarBuscador']]){
    if(id==='searchModal'){
      click('[onclick="abrirBuscador()"]');set('#searchInput','ventana')
      await frame('27b-buscar')
    }
    const button=$('#'+id+' [role="button"]')
    const bounds=button.getBoundingClientRect()
    if(!button.contains(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)))errors.push('Flecha bloqueada '+id)
    button.click()
    if($('#'+id).offsetHeight)errors.push('No se pudo cerrar '+id)
  }
  await frame('27c-volver');break
 case 'perfil':await frame('28-perfil')
  if($('#diag-toggle')){
    $('#diag-toggle').scrollIntoView({block:'center'});click('#diag-toggle');await frame('28b-diagnostico')
  }
  break
 case 'Hommychat':set('#message-input','¿Qué visitas tengo hoy?');await frame('29-chat');break
 case 'configuracion':
  for(const [i,tab] of [...document.querySelectorAll('.mobile-tab')].entries()){
    tab.click();tab.scrollIntoView({block:'nearest',inline:'center'});window.scrollTo(0,0)
    await frame(30+i+'-config-'+tab.dataset.section)
    if(tab.dataset.section==='roles'){
      const panel=$('#panel-roles')
      const box=document.createElement('div')
      box.className='he-users-empty'
      box.textContent='No se pudieron cargar los roles. '+ 'Prueba'.repeat(22)
      panel.replaceChildren(box)
      await frame('42-error-largo')
    }
    if(tab.dataset.section==='seguridad'&&$('#diag-toggle')){
      const amounts=$('#hommy-amounts')
      if(!amounts||amounts.closest('label').hidden)errors.push('Falta la opción de importes')
      else {amounts.click();amounts.scrollIntoView({block:'center'});await frame('34a-importes')}
      if($('#diag-toggle').getAttribute('aria-pressed')==='false')click('#diag-toggle')
      click('#diagnostico summary');$('#diagnostico').scrollIntoView({block:'center'});await frame('49-diagnostico')
      click('#diag-toggle');click('#diag-clear');await frame('49b-borrado')
    }
  }break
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
