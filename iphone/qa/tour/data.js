// Loaded only into the isolated simulator copy. No real accounts, messages or saves.
(()=>{
let online=!['clientes.html','abono.html'].some(f=>location.pathname.endsWith(f))
Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>online})
window.setTestNetwork=value=>{online=value;window.dispatchEvent(new Event(value?'online':'offline'))}
const who={uid:'qa-local',nombre:'Andrea Demo',email:'demo@example.test',rol:'ADMINISTRADOR',estado:'ACTIVO'}
const login=location.pathname.endsWith('login.html')
window.HOMEEASY_AUTH_CONFIG={enabled:true}
window.HomeEasyAuth={
 requestBackend:async()=>({status:'success',roles:[{rol:'ADMINISTRADOR',protegido:true}],configuracion:{},catalogo:[{id:'agenda.read',nombre:'Consultar agenda'}],usuarios:[who]}),
 isConfigured:()=>true,safeReturnUrl:()=> 'index.html', getAppSessionToken:()=> 'local-fixture',
 restoreSession:async()=>null, getCurrentProfile:()=>who,getCurrentUser:()=>who,
 getCachedHomeEasySession:()=>login?null:{profile:who,permissions:['*']},
 restoreHomeEasySession:async()=>({profile:who,permissions:['*']}),getPermissions:()=>['*'],
 getHomeEasyProfile:()=>who,hasPermission:()=>true,shouldRevalidateAppSession:()=>false,
 isTransientError:()=>false,buildMeta:()=>({}),signOut:async()=>{},onAuthChange:()=>()=>{}
}
window.__qaErrors=[]
window.addEventListener('error',e=>{if(e.message)__qaErrors.push(e.message.slice(0,110))})
window.addEventListener('unhandledrejection',e=>__qaErrors.push(String(e.reason).slice(0,110)))
const original=window.fetch.bind(window)
const today=new Date().toISOString().slice(0,10)
const order=[today,'8001','800001','Cliente Demo','','',780000,'ACTIVO',0,'','','','','','','','',560000]
const orders=[['Fecha','Numero_OP','Cedula','Nombre_Cliente','Telefono','Direccion','Valor_Total','Estado','Abono_Inicial','','','','','','','','','Saldo_Pendiente'],order]
const client={nombre:'Cliente Demo',cedula:'800001',telefono:'',direccion:'Sala de muestra'}
const event={id:'prueba1',fecha:today,hora:'11:55 PM',titulo:'Medir ventana de sala',categoria:'Visitas técnicas',cliente:'Cliente Demo',estado:'PENDIENTE'}
const data={status:'ok',configuracion:{empresa:{nombre:'HomeEasy'}},version:1, clientes:[['Cedula','Nombre'],['800001','Cliente Demo']],cliente:client,ordenes:orders,abonos:[],historial:[],actividad:[],eventos:[event],cotizaciones:[],totalOrden:780000,abonoInicial:220000,saldo:560000,feed:[],usuarios:[],permisos:[],roles:[],documentos:[],items:[],anulaciones:[],meta:5000000}
window.fetch=async(input,options={})=>{
 const u=new URL(input.url||input,location.href)
 if(!/^https?:$/.test(u.protocol)||u.host===location.host||['cdn.jsdelivr.net','cdnjs.cloudflare.com','fonts.gstatic.com','unpkg.com'].includes(u.hostname))return original(input,options)
 if(!online)throw new TypeError('QA fuera de línea')
 let p={}
 try{p=JSON.parse(options.body||'{}')}catch{}
 const type=p.tipo||u.searchParams.get('tipo')
 let result={...data,nextRecibo:'850',nextPedido:'8002',nextCotizacion:'8050'}
 if(type==='COSTOS_OPCIONES')result={status:'ok',version:'Demo',validThrough:'2030-10-15',currency:'COP',products:[{id:'onda-demo',name:'Velo de prueba',family:'onda',method:'area',configurations:[],addons:[]}]}
 if(type==='COSTOS_COTIZAR')result={status:'ok',quote:{ok:false,items:[],products:0,error:'Faltan medidas'}}
 if(u.searchParams.has('listaClientes'))result={status:'ok',clientes:[client]}
 if(type==='HISTORIAL_CLIENTE')result={status:'found',cliente:client,ordenes:[],cotizaciones:[]}
 if(u.searchParams.has('nextCotizacion')&&sessionStorage.getItem('qa-retried')!=='yes'){
   result=data;sessionStorage.setItem('qa-retried','yes')
 }
 if(type==='VALIDAR_PIN_CAJA')result={status:'success',valido:true,sessionToken:'fixture'}
 if(type==='GET_REPORTES')result={...data,ordenes:[]}
 if(u.searchParams.has('buscarCliente'))result={...data,...client}
 return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}})
}
navigator.sendBeacon=()=>false
})()
