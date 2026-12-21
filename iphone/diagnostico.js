;(()=>{
  const pages=['index','login','activar-cuenta','clientes','ventas','cotizacion','cotizador-persianas','seguimiento','pedido','reportes','abono','caja','documentos','calendario','perfil','Hommychat','configuracion','ar-homeeasy-v3']
  const page=location.pathname.split('/').pop().replace(/\.html$/,'')||'index'
  const screen=pages.includes(page)?page:'otra'
  document.documentElement.dataset.iphone=screen
  const storage='hommy.diagnostico.v1',flag=storage+'.activo'
  const codes=['inicio','carga','error JS','promesa rechazada','recurso fallido','red lenta','fallo de red','respuesta HTTP','sin conexión','conexión recuperada','AR solicitado','error AR','fallo de aviso','fallo de bloqueo','error agenda','error actividad','sin número','salida','activado','desactivado','desborde horizontal']
  const enabled=()=>{try{return localStorage.getItem(flag)==='1'}catch{return false}}
  function rows(){
    try {
      const arr=JSON.parse(localStorage.getItem(storage))
      return arr.slice(-120).filter(x=>Array.isArray(x)&&x.length===4&&Number.isSafeInteger(x[0])&&x[0]>0&&x[0]<8640000000000000&&[...pages,'otra'].includes(x[1])&&codes.includes(x[2])&&Number.isInteger(x[3]))
    }catch{return []}
  }
  function record(code,value=0){
    if(!enabled()||!codes.includes(code))return
    const next=rows()
    next.push([Date.now(),screen,code,Math.min(600000,Math.max(0,Math.round(value)||0))])
    try{localStorage.setItem(storage,JSON.stringify(next.slice(-120)))}catch{}
  }
  window.hommyLog=record
  window.addEventListener('error',e=>record(e.target===window?'error JS':'recurso fallido',e.lineno),true)
  window.addEventListener('unhandledrejection',()=>record('promesa rechazada'))
  window.addEventListener('offline',()=>record('sin conexión'))
  window.addEventListener('online',()=>record('conexión recuperada'))
  window.addEventListener('pagehide',()=>record('salida'))
  window.addEventListener('load',()=>{
    record('carga',performance.now())
    const dx=document.documentElement.scrollWidth-innerWidth
    if(dx>2)record('desborde horizontal',dx)
  })
  record('inicio')
  const original=window.fetch.bind(window)
  window.fetch=function(...args){
    if(!enabled())return original(...args)
    const start=performance.now()
    return original(...args).then(response=>{
      if(!response.ok)record('respuesta HTTP',response.status)
      if(performance.now()-start>4000)record('red lenta',performance.now()-start)
      return response
    },err=>{if(err?.name!=='AbortError')record('fallo de red');throw err})
  }
  const clear=()=>localStorage.removeItem(storage)
  window.addEventListener('homeeasy:auth-change',({detail})=>{
    if(!detail?.user){clear();localStorage.removeItem(flag);document.getElementById('diag-text')?.replaceChildren()}
  })
  document.addEventListener('DOMContentLoaded',()=>{
    const el=id=>document.getElementById('diag-'+id)
    if(!el('toggle'))return
    let summary=''
    function render(){
      const on=enabled(), list=rows()
      el('toggle').textContent=on?'Pausar':'Activar'
      el('toggle').setAttribute('aria-pressed',String(on))
      el('details').hidden=!list.length&&!on
      el('count').textContent=(on?'Activo':'En pausa')+' · '+list.length+' de 120 registros'
      el('text').textContent=['Hommy · Informe de diagnóstico',summary,'',...list.map(([ms,area,code,n])=>
        [new Date(ms).toISOString(),area,code,n?String(n)+(['carga','red lenta'].includes(code)?' ms':code==='desborde horizontal'?' px':''):''].join(' '))].join('\n')
    }
    async function update(){
      render()
      if(!enabled()&&!rows().length)return
      try {summary=(await window.Capacitor.Plugins.Hommy.diagnostics()).summary}
      catch {summary='Información de iOS no disponible'}
      render()
    }
    el('toggle').onclick=()=>{
      try{
        if(enabled()){record('desactivado');localStorage.removeItem(flag)}
        else {localStorage.setItem(flag,'1');record('activado')}
        el('note').textContent=''
        update()
      }catch{el('note').textContent='No hay espacio para el registro.'}
    }
    el('clear').onclick=()=>{clear();render();el('note').textContent='Informe borrado.'}
    el('share').onclick=async()=>{
      render()
      try {await window.Capacitor.Plugins.Hommy.shareReport({text:el('text').textContent})}
      catch{el('text').parentElement.open=true;el('note').textContent='Puedes copiar el informe aquí.'}
    }
    el('text').parentElement.addEventListener('toggle',render)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()})
    update()
  })
})()
