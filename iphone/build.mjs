import {cpSync, readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync} from 'node:fs'
rmSync('www',{recursive:true,force:true})
mkdirSync('www')
for (const dir of ['assets','hommy-frames','production','products','clientes-prueba'])
  cpSync('../'+dir,'www/'+dir,{recursive:true,filter:path=>!path.split('/').at(-1).startsWith('.')})
for(const name of readdirSync('..')){
  if(name==='homeeasy-auth.js'){
    // Only the phone build requests device protection, after Firebase accepts
    // the password and before the session or refresh token can be persisted.
    const auth=readFileSync('../'+name,'utf8')
    const marker='const session = sessionFromSignIn(payload, persistence, {'
    if(auth.split(marker).length!==2) throw Error('Revisar el inicio de sesión de iOS')
    writeFileSync('www/'+name,auth.replace(marker,'if (options?.protectSession) await options.protectSession();\n        '+marker))
    continue
  }
  if (/\.(js|css|png|jpe?g|webmanifest)$/i.test(name)) cpSync('../'+name,'www/'+name)
  if (!name.endsWith('.html')) continue
  let html=readFileSync('../'+name,'utf8')
  if (name==='login.html'){
    // Deja que el usuario decida cuándo abrir el teclado del iPhone.
    html=html.replace('setTimeout(()=>passwordInput.focus(),120)','')
    .replace('<div class="options">', `<label class="remember iphone-face-option"><input type="checkbox" id="iphone-face">Mantener mi sesión con Face ID</label><div class="options">`)
    .replace('await auth.signIn(email,password,{remember:rememberInput.checked});', 'const keep=document.getElementById("iphone-face").checked;await auth.signIn(email,password,{remember:keep||rememberInput.checked,protectSession:keep?window.prepareFaceSession:null});')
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
  if(name!=='clientes-modelo-v31.html'){
    html=html.replace(/<link [^>]*rel="preconnect"[^>]*>/g,'')
      .replaceAll('https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/','ui/bootstrap/dist/')
      .replaceAll('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css','ui/icons/css/all.min.css')
      .replaceAll('https://cdn.jsdelivr.net/npm/sweetalert2@11','ui/sweetalert2.all.min.js')
      .replaceAll('https://fonts.googleapis.com/icon?family=Material+Icons+Round','ui/round.css')
      .replace(/https:\/\/fonts.googleapis.com\/css2\?family=Montserrat[^"]+/g,'ui/text.css')
  }
  const patch=(before,after)=>{
    if(!html.includes(before))throw Error('Revisar '+name+': '+before)
    html=html.replace(before,after)
  }
  if(name==='clientes.html'){
    patch('fetch(`${URL_G}?listaClientes=1`)','window.hommyClients(URL_G)')
    patch('fetch(`${URL_G}?tipo=HISTORIAL_CLIENTE&cedula=${cedula}`)','window.hommyClients(URL_G,cedula)')
    patch('let CLIENTES_CACHE = [];','let CLIENTES_CACHE = []; window.applyHommyClients = list=>{CLIENTES_CACHE=list}')
    patch('renderLista(data.ordenes,', 'if(!data.guardado)renderLista(data.ordenes,')
    patch('item.innerHTML = `${antes}<strong style="color:var(--brand-wine);">${match}</strong>${despues} <br><small style="color:#999">${cliente.cedula}</small>`;',`const bold=document.createElement('strong'), sub=document.createElement('small');
      bold.style.color='var(--brand-wine)';bold.textContent=match;sub.textContent=cliente.cedula;
      item.append(antes,bold,despues,document.createElement('br'),sub);`)
    patch('return (nombre.includes(valor) || cedula.includes(valor) || telefono.includes(valor));','return nombre.includes(valor) || cedula.includes(valor) || telefono.includes(valor) || window.hommyOpMatch(cliente.cedula,valor);')
  }
  if(name==='abono.html'){
    patch('<div id="area-pdf">','<aside id="pending-receipts" hidden></aside><div id="area-pdf">')
    patch('setOrdenesCache(ordenesArr);','setOrdenesCache(ordenesArr); window.localOrders(ordenesArr);')
    patch("try { localStorage.setItem('CACHE_ORDENES', JSON.stringify(ordenesCacheMem)); } catch (e) {}",'')
    patch("try { return setOrdenesCache(JSON.parse(localStorage.getItem('CACHE_ORDENES') || '[]')); }", "try { return setOrdenesCache([]); }")
    patch('window.numeroHommy(URL_G,"nextRecibo","n_recibo_display");','window.receiptNumber(URL_G);')
    patch('fetch(URL_G + \'?init=LOAD\')', 'if(navigator.onLine)fetch(URL_G + \'?init=LOAD\')')
    patch('precalentarLibreriasPdf();','if(navigator.onLine)precalentarLibreriasPdf();')
    patch('window.HomeEasyDocs ? window.HomeEasyDocs.init','navigator.onLine && window.HomeEasyDocs ? window.HomeEasyDocs.init')
    patch('// CARGAR HISTORIAL REAL DESDE EL SERVIDOR',`
        if(window.usingStoredOrder(orden)){
          historialAbonos=[];
          window.clearStoredHistory();
          calcularSaldo();
          return;
        }`)
    patch('console.error("Error cargando historial:", err);','window.clearStoredHistory(); console.error("Error cargando historial:", err);')
    patch('ordenActual.totalPagadoPrevio = totalPagado;','ordenActual.totalPagadoPrevio = totalPagado; calcularSaldo();')
    patch('if (!window.verificarNumeroHommy("n_recibo_display")) return;',`
        if(await window.handleSavedReceipt(ordenActual))return;
        if (!window.verificarNumeroHommy("n_recibo_display")) return;`)
    patch("var requestIdAbono = abonoIntento.requestId;",`await window.localPayment('sending',numOP,ced,valAbono,mPago,concepto);
            var requestIdAbono = abonoIntento.requestId;`)
    patch("abonoRegistroEstado = 'registrado';",`abonoRegistroEstado = 'registrado';
                await window.localPayment('done').catch(()=>alert('Pago confirmado. Revisa y elimina el borrador local.'));`)
    patch('if (json.definitive === true) {',`if (json.definitive === true) {
                    await window.localPayment('reset');`)
  }
  const diag=readFileSync('diagnostico.html','utf8')
  if(name==='perfil.html')html=html.replace('<div class="security-strip">',diag+'<div class="security-strip">')
  if(name==='configuracion.html')html=html.replace(readFileSync('settings.html','utf8'),'$&'+diag)
  html=html.replace('</head>','<link rel="stylesheet" href="iphone.css"></head>')
  writeFileSync('www/'+name,html.replace(/<head[^>]*>/i,'$&<script src="diagnostico.js"></script><script src="local.js"></script><script src="avisos.js"></script><script src="iphone.js"></script>'))
}
cpSync('iphone.js','www/iphone.js')
cpSync('avisos.js','www/avisos.js')
for (const file of ['diagnostico.js','iphone.css','local.js']) cpSync(file,'www/'+file)
// Bundle shared UI resources so a slow network cannot block the first render.
const ship=(file,dest=file)=>cpSync('node_modules/'+file,'www/ui/'+dest,{recursive:true})
for(const file of ['dist/css/bootstrap.min.css','dist/js/bootstrap.bundle.min.js','LICENSE'])ship('bootstrap/'+file)
for(const file of ['css/all.min.css','webfonts','LICENSE.txt'])ship('@fortawesome/fontawesome-free/'+file,'icons/'+file)
for(const file of ['round.css','material-icons-round.woff2','material-icons-round.woff'])ship('material-icons/iconfont/'+file,file)
ship('material-icons/LICENSE','material-icons-LICENSE')
ship('sweetalert2/dist/sweetalert2.all.min.js','sweetalert2.all.min.js')
ship('sweetalert2/LICENSE','sweetalert2-LICENSE')
ship('@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2','montserrat.woff2')
ship('@fontsource-variable/montserrat/LICENSE','montserrat-LICENSE')
writeFileSync('www/ui/text.css','@font-face{font-family:Montserrat;font-style:normal;font-weight:100 900;font-display:swap;src:url(montserrat.woff2) format("woff2")}')

// Cancel an obsolete viewer load immediately. Otherwise its timeout reaches
// the product selector after another curtain is ready and disables placement.
const studio='www/production/studio-core.js'
let core=readFileSync(studio,'utf8')
for(const [before,after] of [
  ['this.buildToken+=1;', 'this.buildToken+=1;this.cancelViewerWait?.();'],
  ['const finish=error=>{clearTimeout(timeout);','const finish=error=>{this.cancelViewerWait=null;clearTimeout(timeout);'],
  ['this.viewer.addEventListener("load",onLoad);','this.cancelViewerWait=()=>finish();this.viewer.addEventListener("load",onLoad);'],
  ['const failure=studioError(error,"BUILD_FAILED",','if(token!==this.buildToken){this._revoke(result);return null;}const failure=studioError(error,"BUILD_FAILED",']
]){
  if(core.split(before).length!==2)throw Error('Revisar el ciclo del visor 3D de iPhone')
  core=core.replace(before,after)
}
writeFileSync(studio,core)
