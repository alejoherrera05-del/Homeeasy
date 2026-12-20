
// Appended to the simulator build only. Trigger the real native permission request.
;document.addEventListener('DOMContentLoaded', () => {
  if (location.pathname.endsWith('login.html')) {
    setTimeout(()=>window.Capacitor.Plugins.Hommy.testAlert().catch(console.warn), 24000)
  }
})
