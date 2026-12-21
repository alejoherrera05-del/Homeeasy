;(()=>{
  const day=86400000
  const key='hommy.copia.v1'
  const text=v=>String(v??'').trim()
  const norm=v=>text(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  function snapshot(data,clients,orders,now=Date.now()){
    if(data?.status!=='ok'||(clients&&!Array.isArray(data.clientes?.[0]))||(orders&&!Array.isArray(data.ordenes?.[0])))throw Error('Copia incompleta')
    const people=new Map()
    if(clients)for(const row of data.clientes.slice(1)){
      if(!Array.isArray(row)||!text(row[0])||!text(row[1]))continue
      people.set(text(row[0]),{id:text(row[0]),name:text(row[1]),phone:text(row[2]),address:text(row[4])})
    }
    const bills=[]
    const statusColumn=orders?data.ordenes[0].findIndex(x=>norm(x)==='estado'):-1
    if(orders)for(const row of data.ordenes.slice(1)){
      if(!Array.isArray(row)||!text(row[1])||!text(row[2])||!text(row[3]))continue
      const status=norm(row[statusColumn])
      if(status.startsWith('anulad')||status.startsWith('cancelad'))continue
      const id=text(row[2])
      if(!people.has(id))people.set(id,{id,name:text(row[3])})
      bills.push({op:text(row[1]),id,date:text(row[0]),total:Number(row[6])||0,balance:Number(row[17])||0})
    }
    return {time:now,clients,orders,people:[...people.values()],bills}
  }
  function find(data,input){
    const query=norm(input)
    const matches=new Set(query?data.bills.filter(o=>norm(o.op).includes(query)).map(o=>o.id):[])
    return data.people.filter(c=>matches.has(c.id)||norm(c.name+' '+c.id+' '+(c.phone||'')).includes(query)).slice(0,30)
  }
  function valid(order,amount,method){
    return !!order&&Number.isSafeInteger(amount)&&amount>0&&amount<=order.balance&&['EFECTIVO','TARJETA','TRANSFERENCIA'].includes(method)
  }
  if(typeof window==='undefined'){module.exports={snapshot,find,valid};return}
  const $=id=>document.getElementById(id)
  const auth=()=>window.HomeEasyAuth
  const current=()=>auth()?.getCurrentProfile()?.uid
  const can=p=>!!auth()?.hasPermission(p)
  const rights=()=>({clients:can('clientes.read'),orders:can('pedidos.read')&&can('abonos.read'),write:can('abonos.write')})
  const path=location.pathname.split('/').pop()||'index.html'
  const native=(uid,action,value)=>window.Capacitor.Plugins.Hommy.offline({uid,action,payload:JSON.stringify(value??null)})
  const money=n=>'$'+n.toLocaleString('es-CO')
  const when=n=>new Date(n).toLocaleString('es-CO',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  const meta=()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
  const clientsPage=path==='clientes.html',receiptPage=path==='abono.html',home=path==='index.html'
  let revision=0,copy=null,drafts=[],loaded=false,serverRows=null,pulling=false,selected=null,endpoint=null,authorized=false
  let release
  const initialized=new Promise(r=>{release=r})
  const currentRights=(uid,r)=>authorized&&uid===current()&&JSON.stringify(r)===JSON.stringify(rights())
  const validMeta=(m,r)=>m&&m.uid===current()&&auth()?.getCurrentProfile()?.estado!=='DESACTIVADO'&&m.clients===r.clients&&m.orders===r.orders&&m.write===r.write&&Date.now()>=m.time&&Date.now()-m.time<day
  const usable=()=>copy&&validMeta(meta(),rights())&&copy.time===meta().time&&authorized
  function clear(){
    revision++
    copy=null;drafts=[];selected=null;loaded=false
    const old=meta()
    localStorage.removeItem(key)
    if(old?.uid)native(old.uid,'forget').catch(()=>{})
    $('pending-receipts')?.replaceChildren()
  }
  window.addEventListener('homeeasy:auth-change',({detail})=>{
    if(!detail?.user||meta()&&detail.user.uid!==meta().uid){authorized=false;clear()}
  })
  function customers(){
    return copy.people.map(c=>({cedula:c.id,nombre:c.name,telefono:c.phone||'',direccion:c.address||''}))
  }
  function hydrate(){
    if(!usable())return
    if(clientsPage&&copy.clients)window.applyHommyClients?.(customers())
    if(receiptPage&&copy.orders){
      if(!serverRows&&window.setOrdenesCache){
        const names=new Map(copy.people.map(p=>[p.id,p.name]))
        window.setOrdenesCache(copy.bills.map(o=>({numero:o.op,cedula:o.id,nombre:names.get(o.id),total:o.total,saldo:o.balance,guardado:true})))
      }
      render()
    }
  }
  async function read(uid,r){
    const saved=await native(uid,'read')
    if(!currentRights(uid,r)||!validMeta(meta(),r))return
    const data=JSON.parse(saved.payload),pending=JSON.parse(saved.drafts)
    if(!Array.isArray(pending)||data?.time!==meta().time)return
    copy=data;drafts=pending;loaded=true
    hydrate()
  }
  async function sync(force=false){
    const uid=current(),r=rights(),v=revision
    if(!authorized||!uid||pulling||!navigator.onLine||!window.HomeEasyCore||(!r.clients&&!r.orders))return
    if(!force&&validMeta(meta(),r)&&Date.now()-meta().time<300000)return
    pulling=true
    try{
      const raw=await HomeEasyCore.get({init:'LOAD',t:Date.now(),dispositivoId:HomeEasyCore.getDeviceInfo().id,appSessionToken:auth().getAppSessionToken()},{timeoutMs:45000})
      if(v!==revision||!currentRights(uid,r))return
      if(raw?.requiresLogin||raw?.status==='denied'){clear();return}
      const data=snapshot(raw,r.clients,r.orders)
      await native(uid,'sync',data)
      if(v!==revision||!currentRights(uid,r)){await native(uid,'forget');return}
      localStorage.setItem(key,JSON.stringify({uid,...r,time:data.time}))
      if(!home){
        if(!loaded)await read(uid,r)
        else{copy=data;hydrate()}
      }
    }catch{window.hommyLog?.('fallo de red')}
    finally{pulling=false}
  }
  if(!home&&!clientsPage&&!receiptPage)return
  async function ready(){
    const uid=current(),r=rights()
    if(!uid||auth()?.getCurrentProfile()?.estado==='DESACTIVADO')return
    authorized=true
    if(meta()&&!validMeta(meta(),r))clear()
    try{
      if(!home&&validMeta(meta(),r))await read(uid,r)
    }catch{window.hommyLog?.('recurso fallido')}
    finally{release()}
    sync()
  }
  window.addEventListener(home?'homeeasy:index-auth-ready':'homeeasy:page-auth-ready',ready)
  document.addEventListener('DOMContentLoaded',hydrate)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
  window.addEventListener('online',()=>{sync(true);if(receiptPage)reconnect()})
  window.addEventListener('offline',()=>{if(receiptPage){serverRows=null;hydrate();updateButton()}})
  setInterval(()=>{if(!document.hidden)sync()},5*60000)
  const waitForRead=()=>Promise.race([initialized,new Promise(r=>setTimeout(r,4500))])
  window.hommyOpMatch=(id,term)=>!!(usable()&&copy.bills.some(o=>o.id===text(id)&&norm(o.op).includes(term)))
  window.hommyClients=async(url,ced)=>{
    if(navigator.onLine){
      try{
        const response=await fetch(url+(ced?'?tipo=HISTORIAL_CLIENTE&cedula='+encodeURIComponent(ced):'?listaClientes=1'))
        if(ced)delete document.documentElement.dataset.cachedClient
        return response
      }catch(e){if(e?.name==='AbortError')throw e}
    }
    await waitForRead()
    if(!usable()||!copy.clients)throw Error('Sin datos guardados')
    const people=customers()
    if(!ced)return Response.json({status:'ok',clientes:people})
    const cliente=people.find(c=>c.cedula===text(ced))
    if(!cliente)return Response.json({status:'missing'})
    const ordenes=copy.bills.filter(o=>o.id===text(ced)).map(o=>({numero_op:o.op,total:o.total,saldo:o.balance,fecha:o.date,estado:o.balance>0?'ACTIVO':'COMPLETADO'}))
    const data={status:'found',guardado:true,cliente,ordenes,cotizaciones:[]}
    document.documentElement.dataset.cachedClient='true'
    window.__HomeEasyClientes31.render(data)
    return Response.json(data)
  }
  if(!receiptPage)return
  const el=(tag,label)=>{const x=document.createElement(tag);x.textContent=label;return x}
  const button=(title,cb)=>{const b=el('button',title);b.type='button';b.onclick=cb;return b}
  const pending=()=>!navigator.onLine||!serverRows||!/^\d+$/.test(text($('n_recibo_display')?.innerText))
  function updateButton(){
    const b=$('btn-confirmar-abono')
    if(!b)return
    if(!navigator.onLine)$('n_recibo_display').textContent='Pendiente'
    b.innerHTML=pending()?'<i class="fas fa-clock me-2"></i> Guardar abono pendiente':'<i class="fas fa-cloud-upload-alt me-2"></i> Confirmar y sincronizar'
  }
  window.receiptNumber=async url=>{
    endpoint=url
    if(navigator.onLine)await window.numeroHommy(url,'nextRecibo','n_recibo_display')
    updateButton()
  }
  window.localOrders=rows=>{serverRows=rows;updateButton();render()}
  window.clearStoredHistory=()=>{
    $('tbody_pagos').replaceChildren()
    $('seccion_historial').style.display='none'
  }
  window.usingStoredOrder=o=>!navigator.onLine||o?.guardado
  async function reconnect(){
    if(!endpoint||!authorized)return
    try{
      const result=await fetch(endpoint+'?init=LOAD').then(r=>r.json())
      if(result.status!=='ok'||!Array.isArray(result.ordenes)||!navigator.onLine)return
      const rows=result.ordenes.slice(1).filter(Boolean).map(o=>({numero:o[1],cedula:o[2],nombre:o[3],total:o[6],saldo:o[17]}))
      window.setOrdenesCache(rows)
      window.localOrders(rows)
      if(window.HomeEasyDocs)window.__homeeasyDocsReady=window.HomeEasyDocs.init({url:endpoint,documentType:'recibo'})
      await window.receiptNumber(endpoint)
      const op=text($('numeroOP').value)
      if(op&&rows.some(o=>text(o.numero)===op&&text(o.cedula)===text($('cedula').value)))window.buscarOrden()
    }catch{updateButton()}
  }
  async function save(next){
    const uid=current()
    if(!usable()||!loaded||!rights().orders||!rights().write)throw Error('No hay una copia vigente para esta cuenta.')
    await native(uid,'save',next)
    if(uid!==current())return
    drafts=next
    render()
  }
  function render(){
    const block=$('pending-receipts')
    if(!block)return
    block.replaceChildren()
    block.hidden=!usable()||!rights().write||!rights().orders||!drafts.length
    if(block.hidden)return
    for(const row of drafts){
      const card=el('article','')
      card.append(el('b','Abono pendiente · '+money(row.amount)),el('p',row.name+' · OP '+row.op+' · '+when(row.time)))
      if(row.sending)card.append(el('p','Resultado sin confirmar. Revisa el historial y Caja antes de volver a cobrar.'))
      else if(serverRows&&navigator.onLine){
        card.append(button('Revisar',()=>{
          const o=serverRows.find(o=>text(o.numero)===row.op&&text(o.cedula)===row.ced)
          if(!o||!valid({balance:Number(o.saldo)},row.amount,row.method))return alert('El saldo o la orden cambiaron. Revisa el historial antes de cobrar.')
          selected=row.id
          $('numeroOP').value=row.op
          window.buscarOrden()
          $('valorAbono').value=money(row.amount)
          $('medioPago').value=row.method
          $('conceptoAbono').value=row.note
          window.calcularSaldo()
          $('valorAbono').scrollIntoView({block:'center'})
        }))
      }
      const remove=button('Descartar',async()=>{
        if(!confirm('¿Eliminar este borrador del iPhone?'))return
        try{await save(drafts.filter(d=>d.id!==row.id));if(selected===row.id)selected=null}
        catch(e){alert(e.message)}
      })
      remove.className='light';card.append(remove);block.append(card)
    }
  }
  window.handleSavedReceipt=async order=>{
    await waitForRead()
    const op=text($('numeroOP').value),ced=text($('cedula').value)
    const amount=Number($('valorAbono').value.replace(/\D/g,'')),method=$('medioPago').value
    const previous=drafts.find(d=>d.op===op)
    try{
      if(previous&&(previous.id!==selected||previous.sending||pending()))throw Error('Ya tienes un abono pendiente para esta orden. Revísalo antes de continuar.')
      if(selected&&!previous)throw Error('La orden no corresponde al abono que estás revisando.')
      if(!pending()){
        if(!serverRows.some(r=>text(r.numero)===op&&text(r.cedula)===ced)||text(order?.numero)!==op)throw Error('Vuelve a buscar la orden para confirmar el saldo.')
        return false
      }
      if(!usable()||!rights().orders||!rights().write)throw Error('No hay una copia vigente. Recupera la conexión antes de cobrar.')
      const bill=copy.bills.find(o=>o.op===op&&o.id===ced)
      if(!valid(bill,amount,method)||text(order?.numero)!==op)throw Error('Revisa la orden, el valor, el saldo y el medio de pago.')
      const row={op,ced,name:text(order.nombre),amount,method,note:text($('conceptoAbono').value),id:crypto.randomUUID(),time:Date.now()}
      await save([row,...drafts])
      $('valorAbono').value='';$('medioPago').value='';$('conceptoAbono').value=''
      window.calcularSaldo()
      $('pending-receipts').scrollIntoView({block:'center'})
    }catch(e){alert(e.message||'No se pudo guardar el abono.')}
    return true
  }
  window.localPayment=async(status,op,customer,amount,method,note)=>{
    if(!selected){if(status==='done')sync(true);return}
    const draft=drafts.find(d=>d.id===selected)
    if(!draft)throw Error('Revisa el abono pendiente.')
    if(status==='sending'&&(draft.sending||draft.op!==op||draft.ced!==customer||draft.amount!==amount||draft.method!==method||draft.note!==note))throw Error('El pago no coincide con el borrador. Revisa los datos antes de registrar.')
    const next=drafts.filter(d=>d.id!==selected)
    if(status!=='done')next.push({...draft,sending:status==='sending'})
    await save(next)
    if(status==='done'){selected=null;sync(true)}
  }
})()
