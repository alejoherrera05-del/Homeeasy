(() => {
  function upcoming(events, now = Date.now()) {
    const times = []
    for (const event of events) {
      if (event?.estado !== 'PENDIENTE') continue
      const date = /^(\d{4})-(\d\d)-(\d\d)(?:T|$)/.exec(event.fecha)
      const time = /^(\d{1,2}):([0-5]\d)(?::\d\d)?\s*(AM|PM)?$/i.exec(String(event.hora).trim())
      if (!date || !time) continue
      let h = Number(time[1])
      if (time[3]) {
        if (h < 1 || h > 12) continue
        h = h % 12 + (time[3].toUpperCase() === 'PM' ? 12 : 0)
      }
      if (h > 23) continue
      const d = new Date(+date[1], +date[2]-1, +date[3], h, +time[2])
      if (d.getDate() !== +date[3] || d.getMonth() !== +date[2]-1) continue
      const at = d.getTime() - 900000
      if (at > now) times.push(at)
    }
    return times.sort((a,b)=>a-b).slice(0,60)
  }
  if (typeof window === 'undefined') { module.exports = upcoming; return }
  const native = () => window.Capacitor?.Plugins?.Hommy
  window.prepareFaceSession = async () => {
    if (!document.querySelector('#iphone-face')?.checked) return false
    const plugin = native()
    if (!plugin) throw Error('Face ID solo está disponible en la app de iPhone.')
    if (!(await plugin.status()).lock) await plugin.lock({enabled:true})
    return true
  }
  window.actualizarAvisos = events => {
    native()?.schedule({times:upcoming(events)}).catch(console.warn)
  }
  window.addEventListener('homeeasy:auth-change', ({detail})=>{
    if (!detail.user) native()?.alerts({enabled:false}).catch(console.warn)
  })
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
            const next = await native()[key]({enabled:!state[key]})
            if (key === 'alerts' && next.alerts) location.assign('calendario.html')
            return next
          })
        }
      } catch(e) { result.textContent = e.message }
      finally { lock.disabled = alert.disabled = false }
    }
    await update(()=>native().status())
  })
})()
