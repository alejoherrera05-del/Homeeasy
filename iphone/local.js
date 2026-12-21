;(()=>{
  const day=86400000
  const key='hommy.copia.v1'
  const dispatchKey='hommy.revisar'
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
      bills.push({op:text(row[1]),id,balance:Number(row[17])||0})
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
  const note=t=>{if($('local-sync'))$('local-sync').textContent=t}
  let pulling=false,revision=0
  async function forget(){
    const last=meta()
    revision++
    localStorage.removeItem(key);sessionStorage.removeItem(dispatchKey)
    if(last?.uid)await native(last.uid,'forget')
  }
  const allowed=(s,r)=>s&&s.uid===current()&&s.clients===r.clients&&s.orders===r.orders&&s.write===r.write&&Date.now()-s.time>=0&&Date.now()-s.time<day
  async function sync(force=false){
    const uid=current(), r=rights()
    if(!uid||pulling||!window.HomeEasyCore)return
    pulling=true
    try{
      let old=meta()
      if(old&&!allowed(old,r)){await forget();old=null}
      if(!r.clients&&!r.orders){note('Sin permisos de consulta');return}
      if(old)note('Actualizado '+when(old.time))
      if(!navigator.onLine||(!force&&old&&Date.now()-old.time<300000))return
      note('Actualizando copia…')
      const v=revision
      const raw=await HomeEasyCore.get({init:'LOAD',t:Date.now(),dispositivoId:HomeEasyCore.getDeviceInfo().id,appSessionToken:auth().getAppSessionToken()},{timeoutMs:45000})
      if(v!==revision||current()!==uid||JSON.stringify(r)!==JSON.stringify(rights()))return
      const data=snapshot(raw,r.clients,r.orders)
      await native(uid,'sync',data)
      if(v!==revision||current()!==uid){await native(uid,'forget');return}
      const saved={uid,...r,time:data.time}
      localStorage.setItem(key,JSON.stringify(saved))
      note('Actualizado '+when(data.time))
    }catch{note(meta()?'Copia del '+when(meta().time)+' · Sin actualizar':'No se pudo guardar la copia')}
    finally{pulling=false}
  }
  window.addEventListener('homeeasy:auth-change',e=>{
    if(!e.detail?.user||meta()&&e.detail.user.uid!==meta().uid)forget().catch(()=>{})
  })
  function check(uid){
    if(!uid||uid!==current()||auth().getCurrentProfile()?.estado==='DESACTIVADO'||!allowed(meta(),rights()))throw Error('Para renovar la copia, abre Inicio con conexión y tu misma cuenta. La copia dura 24 horas.')
  }
  async function open(uid){
    check(uid)
    const result=await native(uid,'read')
    check(uid)
    const data=JSON.parse(result.payload),drafts=JSON.parse(result.drafts)
    if(!Array.isArray(drafts)||!data?.time||data.time!==meta().time)throw Error('Actualiza tu copia en Inicio.')
    return {data,drafts}
  }
  const el=(tag,label)=>{const x=document.createElement(tag);x.textContent=label;return x}
  const button=(label,cb)=>{const b=el('button',label);b.type='button';b.onclick=cb;return b}
  function offlinePage(){
    const uid=current(),form=$('local-receipt'),info=$('local-status')
    let data,drafts=[],order,writing=false
    function connection(){$('net').textContent=navigator.onLine?'En línea':'Sin señal';if(data)render()}
    function lock(){
      data=null;drafts=[];order=null;form.reset();form.hidden=true
      $('lookup').value='';$('contents').hidden=true;$('unlock').hidden=false
      $('matches').replaceChildren();$('drafts').replaceChildren();$('balance').textContent=''
      info.textContent='Desbloquea tu copia para continuar.'
      native(uid,'lock').catch(()=>{})
    }
    async function save(rows){
      if(writing)return
      writing=true
      try{check(uid);await native(uid,'save',rows);drafts=rows;render()}
      finally{writing=false}
    }
    function render(){
      const pending=$('drafts')
      pending.replaceChildren()
      $('pending').hidden=!rights().write||!data.orders||!drafts.length
      if(!$('pending').hidden)for(const row of drafts){
        const card=el('article','')
        card.append(el('b','OP '+row.op+' · '+money(row.amount)),el('p',row.name+' · '+row.method+' · '+when(row.time)),el('p',row.note))
        if(row.sending)card.append(el('p','Resultado sin confirmar. Verifica el historial y Caja antes de volver a cobrar.'))
        else if(navigator.onLine)card.append(button('Revisar con conexión',()=>{
          sessionStorage.setItem(dispatchKey,row.id)
          location.assign('abono.html?borrador=1')
        }))
        const del=button('Eliminar borrador',async()=>{
          if(writing||!confirm('¿Eliminar solo esta copia del iPhone?'))return
          try{await save(drafts.filter(d=>d.id!==row.id))}catch(e){info.textContent=e.message}
        })
        del.className='light';card.append(del);pending.append(card)
      }
      const list=$('matches')
      list.replaceChildren()
      for(const c of find(data,$('lookup').value)){
        const card=el('article','')
        card.append(el('b',c.name),el('p',[c.id,c.phone,c.address].filter(Boolean).join(' · ')))
        for(const o of data.bills.filter(o=>o.id===c.id)){
          card.append(el('p','OP '+o.op+' · Saldo guardado '+money(o.balance)))
          if(rights().write&&o.balance>0){
            const existing=drafts.find(d=>d.op===o.op)
            if(existing)card.append(el('p','Ya hay un recibo pendiente para esta orden.'))
            else card.append(button('Preparar recibo',()=>{
              order={...o,name:c.name}
              form.reset();form.hidden=false;$('result').textContent=''
              $('balance').textContent=c.name+' · OP '+o.op+' · Saldo en la copia '+money(o.balance)
              form.scrollIntoView({block:'start'})
            }))
          }
        }
        list.append(card)
      }
      if(!list.childElementCount)list.append(el('p','Sin coincidencias en la copia guardada.'))
    }
    $('unlock').onclick=async()=>{
      $('unlock').disabled=true
      try{
        const copy=await open(uid)
        data=copy.data;drafts=copy.drafts
        $('contents').hidden=false;$('unlock').hidden=true
        info.textContent='Copia del '+when(data.time)+' · '+data.people.length+(data.people.length===1?' cliente.':' clientes.')+' Los saldos pueden cambiar.'
        render()
      }catch(e){info.textContent=e.message}
      finally{$('unlock').disabled=false}
    }
    $('lookup').oninput=render
    $('cancel').onclick=()=>{form.hidden=true;form.reset()}
    form.onsubmit=async e=>{
      e.preventDefault()
      if(writing)return
      const raw=$('amount').value.replace(/[$ ]/g,'')
      const amount=/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(raw)?Number(raw.replace(/\./g,'')):0,method=$('method').value
      if(!rights().write||!valid(order,amount,method)||drafts.some(d=>d.op===order.op)){
        $('result').textContent='Revisa el valor, el saldo disponible y los recibos pendientes.';return
      }
      const draft={...order,ced:order.id,id:crypto.randomUUID(),amount,method,note:$('note').value.trim(),time:Date.now()}
      try{await save([draft,...drafts]);form.hidden=true;form.reset();window.scrollTo(0,0)}
      catch(e){$('result').textContent=e.message}
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&data)lock()})
    window.addEventListener('pagehide',()=>{if(data)lock()})
    setInterval(()=>{if(data&&!allowed(meta(),rights()))lock()},30000)
    window.addEventListener('offline',connection);window.addEventListener('online',connection);connection()
  }
  if(path==='abono.html'&&new URLSearchParams(location.search).get('borrador')==='1'){
    const id=sessionStorage.getItem(dispatchKey)
    let ready=false,rows,copy,draft,uid,busy=false
    const message=s=>{const x=$('review-note');if(x)x.textContent=s}
    async function restore(){
      if(!ready||!rows||busy)return
      busy=true
      try{
        uid=current()
        copy=await open(uid)
        draft=copy.drafts.find(d=>d.id===id&&!d.sending)
        const op=rows.find(o=>text(o.numero)===draft?.op&&text(o.cedula)===draft.ced)
        if(!op||!rights().write||!rights().orders||!valid({balance:Number(op.saldo)},draft.amount,draft.method))throw Error('Comprueba la orden y su saldo. El borrador se conserva en este iPhone.')
        $('numeroOP').value=draft.op
        window.buscarOrden()
        $('valorAbono').value=money(draft.amount)
        $('medioPago').value=draft.method
        $('conceptoAbono').value=draft.note
        window.calcularSaldo()
        message('Borrador del '+when(draft.time)+' · Comprueba el saldo y el historial antes de registrar.')
      }catch(e){draft=null;message(e.message||'Abre de nuevo el borrador.')}
    }
    window.addEventListener('homeeasy:page-auth-ready',()=>{ready=true;restore()})
    window.localOrders=list=>{rows=list;restore()}
    window.localPayment=async(status,op,customer,amount,method,note)=>{
      check(uid)
      if(!draft||!rights().write||!rights().orders)throw Error('Vuelve a abrir el borrador.')
      if(status==='sending'&&(draft.sending||draft.op!==op||draft.ced!==customer||draft.amount!==amount||draft.method!==method||draft.note!==note))throw Error('El pago no coincide con el borrador. Revisa los datos antes de registrar.')
      let next=copy.drafts.filter(d=>d.id!==id)
      if(status!=='done')next.push({...draft,sending:status==='sending'})
      await native(uid,'save',next)
      copy.drafts=next
      draft=next.find(d=>d.id===id)
      if(status==='done')sessionStorage.removeItem(dispatchKey)
    }
  }
  if(path==='index.html'){
    window.addEventListener('homeeasy:index-auth-ready',()=>sync())
    window.addEventListener('online',()=>sync(true))
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
    function route(){
      if(meta()&&!navigator.onLine&&!location.search.includes('online=1'))location.replace('local.html')
    }
    window.addEventListener('offline',route)
    route()
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(path==='local.html')return offlinePage()
    const link=document.querySelector('.local-shortcut')
    if(link){
      const refresh=()=>{link.hidden=navigator.onLine||!meta()}
      window.addEventListener('online',refresh);window.addEventListener('offline',refresh);refresh()
    }
    if($('local-refresh'))$('local-refresh').onclick=()=>sync(true)
    if($('local-login'))$('local-login').hidden=!meta()
    if($('review-note'))$('review-note').hidden=!window.localPayment
  })
})()
