(() => {
  const native = () => window.Capacitor?.Plugins?.Hommy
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
          await native().place({width,height,base64})
          note.textContent = ''
        } catch (error) { note.textContent = error.message }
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
      } catch (error) { result.textContent = error.message }
      finally { demo.disabled = false }
    }
    async function update(action) {
      lock.disabled = alert.disabled = true
      result.textContent = ''
      try {
        const state = await action()
        for (const [button,key] of [[lock,'lock'],[alert,'alerts']]) {
          button.textContent = state[key] ? 'Desactivar' : 'Activar'
          button.onclick = () => update(async ()=>{
            return key==='alerts' ? window.HommyNotices.setAlerts(!(await native().status()).alerts) : native().lock({enabled:!state.lock})
          })
        }
      } catch(e) { result.textContent = e.message }
      finally { lock.disabled = alert.disabled = false }
    }
    await update(()=>native().status())
  })
})()
