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
 const pages=['index','local','configuracion','ar-homeeasy-v3']
 await wait(name==='index'?9800:1400)
 try{
 switch(name){
 case 'index':
  click('#local-refresh')
  for(let i=0;i<30&&!$('#local-sync')?.textContent.includes('Actualizado');i++)await wait(400)
  if(!$('#local-sync')?.textContent.includes('Actualizado'))errors.push('Sin copia')
  await frame('01-inicio');break
 case 'local':
  await frame('02-apertura');break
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
