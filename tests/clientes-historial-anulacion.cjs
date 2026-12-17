// node tests/clientes-historial-anulacion.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

async function test() {
    const html = fs.readFileSync(path.join(__dirname, '../clientes.html'), 'utf8');
    const script = html.match(/<script id="clientes-connected-v31-script">([\s\S]*?)<\/script>/);
    assert.ok(script, 'No se encontró el módulo de Clientes');
    const browser = await chromium.launch({channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
    try {
        const page = await browser.newPage();
        await page.route('**/*', route => route.abort());
        await page.setContent('<div id="clientes-v31-connected"></div>');
        await page.addScriptTag({content: script[1]});
        const initial = {recibo:'INICIAL', estado:'CORREGIDO_ADMINISTRATIVO', valor:30000};
        const corrected = {estado:'ANULADA', saldo:0, tratamiento_financiero:'CORRECCION_ADMINISTRATIVA'};
        const cases = [
            [{...corrected, abonos_detalle:[initial]}, '$0'],
            [corrected, '$0'],
            [{estado:'ANULADA', saldo:0, abonos_detalle:[initial]}, '$0'],
            [{estado:'ACTIVO', saldo:70000}, '$30.000'],
            [{estado:'ACTIVO', saldo:100000}, '$0'],
            [{estado:'COMPLETADO', saldo:0}, '$100.000']
        ];
        await page.evaluate(items => window.__HomeEasyClientes31.render({
            cliente: {nombre:'Cliente de prueba'}, cotizaciones:[],
            ordenes: items.map((item, i) => ({...item, numero_op:i+1, total:100000}))
        }), cases.map(([item]) => item));
        const cards = page.locator('.v31-order');
        assert.equal(await cards.count(), cases.length);
        for (const [index, [, expected]] of cases.entries()) {
            const card = cards.nth(index);
            await card.locator('.v31-history-toggle').click();
            assert.equal(await card.locator('.v31-payment-total strong').textContent(), expected);
            assert.equal(await card.locator('.v31-paid-head strong').textContent(), 'Abonado ' + expected);
        }
        assert.equal(await cards.first().locator('.v31-payment-state').textContent(), 'CORREGIDO ADMINISTRATIVO');
        assert.equal(await cards.first().locator('.v31-payment-amount').textContent(), '$30.000');
        console.log('OK · historial de clientes y tarjeta de pedido en seis escenarios');
    } finally {
        await browser.close();
    }
}
test().catch(error => {console.error(error); process.exitCode = 1;});
