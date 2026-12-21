import {cpSync, readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync} from 'node:fs'
rmSync('www',{recursive:true,force:true})
mkdirSync('www')
for (const dir of ['assets','hommy-frames','production','products','clientes-prueba'])
  cpSync('../'+dir,'www/'+dir,{recursive:true,filter:path=>!path.split('/').at(-1).startsWith('.')})
for(const name of readdirSync('..')){
  if (/\.(js|css|png|jpe?g|webmanifest)$/i.test(name)) cpSync('../'+name,'www/'+name)
  if (!name.endsWith('.html')) continue
  let html=readFileSync('../'+name,'utf8')
  if (name==='login.html'){
    // Deja que el usuario decida cuándo abrir el teclado del iPhone.
    html=html.replace('setTimeout(()=>passwordInput.focus(),120)','')
    .replace('<div class="options">', `<label class="remember iphone-face-option"><input type="checkbox" id="iphone-face">Mantener mi sesión con Face ID</label><div class="options">`)
    .replace('await auth.signIn(email,password,{remember:rememberInput.checked});', 'const keep=await window.prepareFaceSession();await auth.signIn(email,password,{remember:keep||rememberInput.checked});')
  }
  if(name==='ar-homeeasy-v3.html'){
    html=html.replace(/Cuando el modelo esté listo,[^<]+/,'Apunta al marco para colocar la cortina a escala.')
      .replace('id="ar-button"', 'id="ar-button" aria-describedby="placement-note"')
      .replace('Ver en mi espacio','Colocar en mi ventana')
      .replace('<div class="viewer-footer">','<div class="viewer-footer"><p id="placement-note" role="status"></p>')
      .replace('id="viewer"', 'id="viewer" ar-usdz-max-texture-size="1024"')
  }
  if (name==='calendario.html'){
    const saves=/localStorage\.setItem\(["']CACHE_EVENTOS["'], JSON\.stringify\(eventosGlobales\)\);/g
    if (html.match(saves)?.length !== 6) throw Error('Revisar la integración de agenda')
    html=html.replace(saves,'$& window.actualizarAvisos?.(eventosGlobales);')
  }
  if(name==='configuracion.html'){
    const anchor='id="panel-seguridad" data-panel="seguridad">'
    if(!html.includes(anchor)) throw Error('Revisar el panel de seguridad')
    html=html.replace(anchor,anchor+readFileSync('settings.html','utf8'))
  }
  const docs={
    'pedido.html':['n_orden_display','nextPedido','finalizar'],
    'cotizacion.html':['n_cot_display','nextCotizacion','finalizar'],
    'abono.html':['n_recibo_display','nextRecibo','ejecutarRegistroAbono']
  }
  if(docs[name]){
    const [field,key,fn]=docs[name]
    const line=html.indexOf('?'+key+'=1')
    const first=html.lastIndexOf('fetch(',line)
    const last=html.indexOf('\n',html.indexOf('});',line))
    const head='async function '+fn+'() {'
    if(line<0||first<0||last<0||!html.includes(head))throw Error('Revisar numeración de '+name)
    html=html.slice(0,first)+'window.numeroHommy(URL_G,"'+key+'","'+field+'");'+html.slice(last)
    html=html.replace(head,head+'\n        if (!window.verificarNumeroHommy("'+field+'")) return;')
  }
  if(name==='index.html')html=html.replace('<div class="nav-groups">',`
    <section class="local-tile">
      <a href="local.html"><b>En este iPhone</b><span id="local-sync">Clientes y recibos sin conexión</span></a>
      <button type="button" id="local-refresh" aria-label="Actualizar copia del iPhone">↻</button>
    </section><div class="nav-groups">`)
  if(name==='login.html')html=html.replace('</form>','</form><a href="local.html" id="local-login" hidden>Abrir mi copia sin conexión</a>')
  if(name==='abono.html'){
    const patch=(before,after)=>{
      if(!html.includes(before))throw Error('Revisar recibos sin conexión '+before)
      html=html.replace(before,after)
    }
    patch('<div id="area-pdf">','<div id="review-note" role="status" hidden>Actualizando órdenes para revisar el borrador…</div><div id="area-pdf">')
    patch('setOrdenesCache(ordenesArr);','setOrdenesCache(ordenesArr); window.localOrders?.(ordenesArr);')
    patch('ordenActual.totalPagadoPrevio = totalPagado;','ordenActual.totalPagadoPrevio = totalPagado; if(window.localPayment)calcularSaldo();')
    patch("var requestIdAbono = abonoIntento.requestId;",`await window.localPayment?.('sending',numOP,ced,valAbono,mPago,concepto);
            var requestIdAbono = abonoIntento.requestId;`)
    patch("abonoRegistroEstado = 'registrado';",`abonoRegistroEstado = 'registrado';
                if(window.localPayment)await window.localPayment('done').catch(()=>alert('Pago confirmado. Revisa y elimina el borrador local.'));`)
    patch('if (json.definitive === true) {',`if (json.definitive === true) {
                    if(window.localPayment)await window.localPayment('reset');`)
  }
  if(['abono.html','clientes.html'].includes(name)){
    html=html.replace('</body>','<a class="local-shortcut" href="local.html" hidden>Sin señal · Abrir copia</a></body>')
  }
  const diag=readFileSync('diagnostico.html','utf8')
  if(name==='perfil.html')html=html.replace('<div class="security-strip">',diag+'<div class="security-strip">')
  if(name==='configuracion.html')html=html.replace(readFileSync('settings.html','utf8'),'$&'+diag)
  html=html.replace('</head>','<link rel="stylesheet" href="iphone.css"></head>')
  writeFileSync('www/'+name,html.replace(/<head[^>]*>/i,'$&<script src="diagnostico.js"></script><script src="local.js"></script><script src="avisos.js"></script><script src="iphone.js"></script>'))
}
cpSync('iphone.js','www/iphone.js')
cpSync('avisos.js','www/avisos.js')
for (const file of ['diagnostico.js','iphone.css','local.js','local.html']) cpSync(file,'www/'+file)
