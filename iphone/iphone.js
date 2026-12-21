(() => {
  const native = () => window.Capacitor?.Plugins?.Hommy
  const validNumber = value => /^\d+$/.test(String(value).trim()) && Number(value)>0
  window.numeroHommy = async (url,key,id) => {
    const field=document.getElementById(id)
    try {
      const res=await fetch(url+'?'+key+'=1')
      const data=await res.json()
      if(!res.ok||data?.status!=='ok'||!validNumber(data[key]))throw Error()
      field.innerText=String(data[key]).trim()
    } catch {
      window.hommyLog('sin número')
      const retry=document.createElement('button')
      retry.textContent='Reintentar'
      retry.type='button'
      retry.onclick=()=>{field.textContent='…';if(key==='nextRecibo'&&window.receiptNumber)window.receiptNumber(url);else window.numeroHommy(url,key,id)}
      field.replaceChildren(retry)
    }
  }
  window.verificarNumeroHommy = id => {
    if(validNumber(document.getElementById(id)?.innerText))return true
    alert('Falta confirmar el número del documento. Revisa la conexión y pulsa Reintentar junto al número.')
    return false
  }
  window.prepareFaceSession = async () => {
    if (!document.querySelector('#iphone-face')?.checked) return false
    const plugin = native()
    if (!plugin) throw Error('Face ID solo está disponible en la app de iPhone.')
    if (!(await plugin.status()).lock) await plugin.lock({enabled:true})
    return true
  }
  document.addEventListener('DOMContentLoaded', async ()=>{
    const face = document.querySelector('#iphone-face')
    if (face) {
      const remember = document.querySelector('#rememberInput')
      const sync = () => {
        remember.closest('.options').querySelector('label').style.display = face.checked ? 'none' : ''
        if (face.checked) remember.checked = false
      }
      face.onchange = sync
      const state = await native()?.status()
      if (state?.lock) { face.checked = true; sync() }
    }
    const place = document.querySelector('#ar-button')
    if (place && native()?.place) {
      const note = document.querySelector('#placement-note')
      place.addEventListener('click', async event => {
        event.stopImmediatePropagation()
        const studio = window.__HOMEEASY_STUDIO__
        if (!studio?.ready || place.disabled) return
        const state = studio.state
        const width = state.fabricWidthM ?? state.widthM
        const height = state.fabricHeightM ?? state.heightM
        const model = studio.controller.current
        const viewer = studio.viewer
        let url
        place.disabled = true
        note.textContent = 'Preparando la vista a escala…'
        try {
          url = await viewer.prepareUSDZ()
          if (!url?.startsWith('blob:')) throw Error('No se pudo preparar la tela seleccionada.')
          const blob = await (await fetch(url)).blob()
          if (blob.size > 24*1024*1024) throw Error('El modelo es demasiado grande para esta vista.')
          const base64 = await new Promise((resolve,reject)=>{
            const reader = new FileReader()
            reader.onload = ()=>resolve(reader.result.split(',')[1])
            reader.onerror = ()=>reject(Error('No se pudo leer el modelo.'))
            reader.readAsDataURL(blob)
          })
          if (studio.controller.current !== model) throw Error('La configuración cambió. Vuelve a abrir la vista.')
          window.hommyLog('AR solicitado')
          await native().place({width,height,base64})
          note.textContent = ''
        } catch (error) { window.hommyLog('error AR'); note.textContent = error.message }
        finally {
          if (url) URL.revokeObjectURL(url)
          if (studio.controller.current === model) place.disabled = false
        }
      }, true)
    }
    const lock = document.querySelector('#iphone-lock')
    if (!lock) return
    const alert = document.querySelector('#iphone-alert')
    const result = document.querySelector('#iphone-result')
    const demo = document.querySelector('#iphone-test')
    demo.onclick = async () => {
      demo.disabled = true
      try {
        await native().testAlert()
        result.textContent = 'Ve a la pantalla de inicio del iPhone. El aviso llegará en 10 segundos.'
      } catch (error) { window.hommyLog('fallo de aviso'); result.textContent = error.message }
      finally { demo.disabled = false }
    }
    async function update(action,kind) {
      lock.disabled = alert.disabled = true
      result.textContent = ''
      try {
        const state = await action()
        for (const [button,key] of [[lock,'lock'],[alert,'alerts']]) {
          button.textContent = state[key] ? 'Desactivar' : 'Activar'
          button.onclick = () => update(async ()=>{
            return key==='alerts' ? window.HommyNotices.setAlerts(!(await native().status()).alerts) : native().lock({enabled:!state.lock})
          },key)
        }
      } catch(e) {
        if(kind)window.hommyLog(kind==='lock'?'fallo de bloqueo':'fallo de aviso')
        result.textContent = e.message
      }
      finally { lock.disabled = alert.disabled = false }
    }
    await update(()=>native().status())
  })
})()
