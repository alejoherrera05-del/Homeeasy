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
    const measure = document.querySelector('#iphone-depth')
    if (measure) {
      const note = document.querySelector('#iphone-depth-note')
      measure.onclick = async () => {
        measure.disabled = true
        const product = document.querySelector('#product').value
        try {
          const value = await native().measure()
          if (value.cancelled) return
          const inputs = ['width','height'].map(k=>document.getElementById(product+'-'+k))
          const sizes = [value.width,value.height].map(n=>Number(n.toFixed(2)))
          const label = sizes.join(' × ')+' m'
          if (product !== document.querySelector('#product').value) return
          if (sizes.some((v,i)=>!Number.isFinite(v)||v<+inputs[i].min||v>+inputs[i].max)) {
            note.textContent = label+' fuera del rango de este producto. Se conservaron las medidas anteriores.'
            return
          }
          inputs.forEach((el,i)=>{el.value=sizes[i].toFixed(2)})
          inputs[1].dispatchEvent(new Event('input',{bubbles:true}))
          note.textContent = label+' aproximados. Confirma con cinta antes de cotizar o fabricar.'
        } catch (error) { note.textContent = error.message }
        finally { measure.disabled = false }
      }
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
