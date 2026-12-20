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
  window.actualizarAvisos = events => {
    native()?.schedule({times:upcoming(events)}).catch(console.warn)
  }
  window.addEventListener('homeeasy:auth-change', ({detail})=>{
    if (!detail.user) native()?.alerts({enabled:false}).catch(console.warn)
  })
  document.addEventListener('DOMContentLoaded', async ()=>{
    const lock = document.querySelector('#iphone-lock')
    if (!lock) return
    const alert = document.querySelector('#iphone-alert')
    const result = document.querySelector('#iphone-result')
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
