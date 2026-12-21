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
 const pages=['index','login','clientes','ventas','cotizacion','cotizador-persianas','seguimiento','pedido','reportes','abono','caja','documentos','calendario','perfil','Hommychat','configuracion','ar-homeeasy-v3']
 await wait(name==='index'?4300:1200)
 try{
 switch(name){
 case 'index':
  await frame('01-inicio');click('[onclick*="openSheet"][onclick*="cotizacion"]');await frame('02-menu-cotizacion')
  window.closeSheet('sheet-cotizacion');await wait(500);click('[onclick*="openSheet"][onclick*="pedido"]');await frame('03-menu-pedido');break
 case 'login':
  await frame('04-acceso');click('#submitButton');await frame('05-validacion');click('#forgotButton');await frame('06-recuperar');break
 case 'clientes':
  await frame('07-clientes');set('#cedula_busqueda','Demo');await frame('08-busqueda');break
 case 'ventas':
  await frame('09-ventas');set('#searchInput','8001');click('.detail-trigger');await frame('10-detalle');break
 case 'cotizacion':case 'pedido':
  set('#nombre','Cliente Demo');await frame(name==='pedido'?'15-pedido':'11-cotizacion')
  scrollTo(0,document.body.scrollHeight);await frame(name==='pedido'?'16-totales-pedido':'12-totales-cotizacion');break
 case 'cotizador-persianas':
  click('#add-item');await frame('13-persianas');break
 case 'seguimiento':await frame('14-seguimiento');break
 case 'reportes':await frame('17-reportes');break
 case 'abono':
  set('#numeroOP','8001');click('.btn-search-op');await wait(600);set('#valorAbono','120000');await frame('18-abono');break
 case 'caja':
  await frame('19-caja-pin')
  document.querySelectorAll('.num-key').forEach((b,i)=>{if(i<4)b.click()});click('#pin-submit');await frame('20-caja',1200);break
 case 'documentos':
  for(const [i,tab] of ['billing','package','official','history'].entries()){click('[data-tab="'+tab+'"]'); await frame(21+i+'-doc-'+tab)}break
 case 'calendario':
  await frame('25-agenda');click('.fab');set('#eventType','Visitas técnicas');set('#eventTitle','Medir ventana de sala');await frame('26-nueva-visita')
  click('#eventModal .btn-cancel');click('[onclick="abrirProximos()"]');await frame('27-proximos');break
 case 'perfil':await frame('28-perfil');break
 case 'Hommychat':set('#message-input','¿Qué visitas tengo hoy?');await frame('29-chat');break
 case 'configuracion':
  for(const [i,tab] of [...document.querySelectorAll('.mobile-tab')].entries()){
    tab.click();tab.scrollIntoView({block:'nearest',inline:'center'});window.scrollTo(0,0)
    await frame(30+i+'-config-'+tab.dataset.section)
    if(tab.dataset.section==='seguridad'&&$('#diag-toggle')){
      click('#diag-toggle');$('#diag-toggle').scrollIntoView({block:'center'});await frame('49-diagnostico')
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
