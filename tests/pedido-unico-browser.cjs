// Ejecutar con «node tests/pedido-unico-browser.cjs» y el Chromium de Playwright.
// Para probar con Chrome instalado, definir PLAYWRIGHT_CHANNEL=chrome.
// El HTML y el módulo de pedidos son reales. Todo el almacenamiento es efímero
// y las dependencias externas, los PDF y el servidor se simulan en memoria.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const origin = 'https://pedidos.invalid';
const html = fs.readFileSync(path.join(root, 'pedido.html'));
const orders = fs.readFileSync(path.join(root, 'homeeasy-pedidos.js'));
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const mockScripts = new Set([
    'homeeasy-core.js', 'homeeasy-runtime.js', 'homeeasy-runtime-cache.js', 'homeeasy-page-guard.js',
    'homeeasy-whatsapp-doc-actions.js', 'homeeasy-docs.js', 'homeeasy-back.js', 'homeeasy-header.js', 'hommy-loader.js'
]);
const csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'";

async function isolate(context, errors) {
    await context.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        const file = url.pathname.slice(1);
        if (url.origin === origin && req.method() === 'GET') {
            if (file === 'pedido.html') {
                return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html, headers: { 'Content-Security-Policy': csp } });
            }
            if (file === 'homeeasy-pedidos.js') return route.fulfill({ contentType: 'text/javascript', body: orders });
            if (mockScripts.has(file)) return route.fulfill({ contentType: 'text/javascript', body: '' });
            if (['homeeasy-back.css', 'homeeasy-header.css'].includes(file)) return route.fulfill({ contentType: 'text/css', body: '' });
            if (req.resourceType() === 'image') return route.fulfill({ contentType: 'image/png', body: pixel });
            if (file === 'favicon.ico') return route.fulfill({ status: 204, body: '' });
        }
        errors.push('Solicitud bloqueada sin simulación: ' + req.resourceType());
        return route.abort();
    });
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
}

// Dos barreras permiten reproducir la carrera antes del PDF y durante la
// comprobación del historial sin depender de la velocidad del navegador.
function install(test) {
    const qa = window.qa = { posts: [], alerts: [], confirms: [], errors: [], sync: 0, pdf: 0, history: 0 };
    const preparation = new Promise(resolve => { qa.prepare = resolve; });
    const historyReady = new Promise(resolve => { qa.continueHistory = resolve; });
    window.alert = msg => qa.alerts.push(String(msg));
    window.confirm = msg => {
        qa.confirms.push(String(msg));
        return test.similar === 'accept';
    };
    let endpoint;
    window.HomeEasyDocs = {
        async init({ url }) { endpoint = url; },
        async assertSynced() {
            qa.sync++;
            await preparation;
            if (test.retry && qa.sync === 1) throw new Error('Fallo previo al envío');
        }
    };
    window.html2canvas = async () => {
        qa.pdf++;
        const canvas = document.createElement('canvas');
        canvas.width = 80;
        canvas.height = 100;
        return canvas;
    };
    window.jspdf = {
        jsPDF: class {
            internal = { pageSize: { getWidth: () => 215.9, getHeight: () => 279.4 } };
            addImage() {}
            addPage() {}
            output() { return 'data:application/pdf;base64,' + btoa('%PDF-1.4 prueba ' + qa.pdf); }
        }
    };
    const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
    const invalid = msg => {
        qa.errors.push(msg);
        throw new Error(msg);
    };
    window.fetch = async (input, options = {}) => {
        const url = new URL(input.url || input, location.href);
        const method = (options.method || input.method || 'GET').toUpperCase();
        const query = url.searchParams;
        if (url.origin + url.pathname !== endpoint) return invalid('Destino de API inesperado');
        if (method === 'GET') {
            const type = query.get('tipo');
            if (query.get('nextPedido') === '1') return json({ status: 'ok', nextPedido: '7001' });
            if (query.get('init') === 'LOAD') {
                const clientes = [['id', 'nombre']];
                if (test.known || test.cot || test.similar) clientes.push(['9900000000', 'CLIENTE QA', '0000000000', 'prueba@local.invalid', 'DIRECCION QA']);
                return json({ status: 'ok', clientes });
            }
            if (type === 'HISTORIAL_CLIENTE') {
                qa.history++;
                if (query.get('cedula') !== '9900000000') return invalid('Cliente incorrecto');
                if (test.twoTabs) await historyReady;
                if (test.cot === 'offline') throw new TypeError('Consulta interrumpida');
                const estado = test.cot === 'converted' ? 'CONVERTIDA A OP N° 19' : test.cot === 'void' ? 'ANULADA' : 'COTIZACION';
                const cotizaciones = test.cot === 'missing' ? [] : [{ numero_cotizacion: 41, estado }];
                const ordenes = test.similar ? [{
                    numero_op: 19, detalle: '  2 x ARTÍCULO QA', total: 240000, estado: test.similar === 'void' ? 'ANULADA' : 'ACTIVA'
                }] : [];
                return json({ status: 'found', cliente: { cedula: '9900000000', nombre: 'CLIENTE QA' }, cotizaciones, ordenes });
            }
            if ((type === 'EDITAR_OP' && query.get('numero') === '7001') || query.get('convertirCot') === '41') {
                return json({
                    status: 'found', fecha: '2026-01-03', cedula: '9900000000', nombre: 'CLIENTE QA',
                    total: 240000, abono: 40000, itemsJSON: JSON.stringify([{ descripcion: 'Artículo QA', cantidad: 2, precio: 120000 }])
                });
            }
        }
        if (method === 'POST') {
            const data = JSON.parse(options.body || await input.text());
            if (!['pedido', 'edit_pedido'].includes(data.tipo)) return invalid('POST inesperado');
            qa.posts.push(data);
            // La solicitud llegó al servidor simulado. Solo se pierde la respuesta.
            if (test.lost && qa.posts.length === 1) throw new TypeError('Failed to fetch');
            return json({ status: 'success', numero: '7001', numero_pedido: '7001', requestId: data.requestId });
        }
        return invalid('Lectura sin simulación');
    };
}

async function form(context, test) {
    const page = await context.newPage();
    const query = test.edit ? '?edit=7001' : test.cot ? '?cotizacion=41' : '';
    await page.goto(origin + '/pedido.html' + query);
    await page.waitForFunction(() => document.getElementById('n_orden_display').innerText.trim() === '7001');
    if (test.cot || test.edit) await page.waitForFunction(() => document.getElementById('cedula').value === '9900000000');
    await page.evaluate(() => {
        function set(selector, value) { document.querySelector(selector).value = value; }
        set('#cedula', '9900000000');
        set('#nombre', 'CLIENTE QA');
        set('#email', 'prueba@local.invalid');
        set('#direccion', 'DIRECCION QA');
        set('#telefono', '0000000000');
        set('#tabla-body .row-desc', 'Artículo QA');
        set('#tabla-body .cant', '2');
        set('#tabla-body .precio', '120000');
        set('#notas', 'PRUEBA LOCAL');
        set('#abono', '40000');
        calcular();
    });
    return page;
}

async function start(page, double = false) {
    const button = page.locator('#btnProcesar');
    if (double) await button.dblclick();
    else await button.click();
    await page.waitForFunction(() => qa.sync > 0);
    assert.deepEqual(await page.evaluate(() => [qa.sync, qa.posts.length]), [1, 0], 'Se iniciaron varias preparaciones');
    assert(await button.isDisabled(), 'El botón debería bloquearse antes de la primera espera');
    await page.evaluate(() => qa.prepare());
}

async function finish(page) {
    await page.waitForFunction(() => !document.getElementById('btnProcesar').hasAttribute('aria-busy'));
    const state = await page.evaluate(() => ({
        posts: qa.posts, alerts: qa.alerts, confirms: qa.confirms, errors: qa.errors,
        sync: qa.sync, pdf: qa.pdf, history: qa.history, disabled: document.getElementById('btnProcesar').disabled
    }));
    assert.deepEqual(state.errors, []);
    return state;
}

async function review(page) {
    const link = page.locator('#pedido-revision a');
    await link.waitFor({ state: 'visible' });
    assert.equal(await link.getAttribute('href'), 'clientes.html?search=9900000000');
    assert(await page.locator('#btnProcesar').isDisabled());
    assert(!(await page.locator('#success-modal').isVisible()));
}

async function exercise(context, test) {
    const page = await form(context, test);
    await start(page, test.double);
    if (test.retry) {
        const failed = await finish(page);
        assert.equal(failed.posts.length, 0);
        assert.equal(failed.alerts.length, 1);
        assert(!failed.disabled);
        await page.locator('#btnProcesar').click();
    }
    if (test.twoTabs) {
        // La primera ya posee el bloqueo y aún no escribe la marca en localStorage.
        await page.waitForFunction(() => qa.history === 1);
        const other = await form(context, test);
        await start(other);
        const second = await finish(other);
        assert.equal(second.posts.length, 0);
        assert.equal(second.history, 0);
        await review(other);
        await page.evaluate(() => qa.continueHistory());
    }
    const result = await finish(page);
    if (test.known || test.cot || test.similar) assert.equal(result.history, 1);
    const asks = test.similar === 'accept' || test.similar === 'cancel';
    assert.equal(result.confirms.length, asks ? 1 : 0);
    if (asks) assert.match(result.confirms[0], /\b19\b/);
    if (test.block) {
        assert.equal(result.posts.length, 0);
        if (test.block === 'review') await review(page);
        else {
            assert.equal(result.alerts.length, 1);
            assert(!result.disabled, 'El error previo al envío debe permitir corregir y reintentar');
        }
        return 0;
    }
    assert.equal(result.posts.length, 1, 'Se esperaba un único POST');
    assert.equal(result.pdf, 1, 'Se esperaba una única generación del PDF');
    const [body] = result.posts;
    assert.equal(body.tipo, test.edit ? 'edit_pedido' : 'pedido');
    assert.equal(body.cedula, '9900000000');
    assert.equal(body.valorTotal, 240000);
    assert.equal(body.abonoInicial, 40000);
    assert.equal(JSON.parse(body.itemsJSON).length, 1);
    assert(body.requestId, 'Falta el identificador de solicitud');
    if (test.edit) assert.equal(body.numero, '7001');
    if (test.cot) assert.equal(String(body.numeroCotizacion), '41');
    if (test.similar === 'accept') assert.equal(String(body.pedidoSimilarConfirmado), '19');
    else assert(!body.pedidoSimilarConfirmado, 'Se envió una autorización de coincidencia injustificada');
    if (test.lost) {
        await review(page);
        await page.locator('#btnProcesar').evaluate(button => button.click());
        assert.deepEqual(await page.evaluate(() => [qa.sync, qa.posts.length]), [1, 1]);
    } else {
        await page.locator('#success-modal').waitFor({ state: 'visible' });
    }
    return result.posts.length;
}

const cases = [
    { name: 'pedido nuevo' },
    { name: 'doble clic durante la preparación', double: true },
    { name: 'edición', edit: true },
    { name: 'recuperación de la preparación', retry: true },
    { name: 'respuesta perdida tras el envío', lost: true },
    { name: 'pedido directo de cliente conocido', known: true },
    { name: 'cotización vigente con doble clic', cot: 'valid', double: true },
    { name: 'cotización convertida', cot: 'converted', block: 'review' },
    { name: 'cotización anulada', cot: 'void', block: 'review' },
    { name: 'cotización ausente', cot: 'missing', block: 'alert' },
    { name: 'fallo al consultar el historial', cot: 'offline', block: 'alert' },
    { name: 'coincidencia cancelada', similar: 'cancel', block: 'review' },
    { name: 'venta distinta confirmada con doble clic', similar: 'accept', double: true },
    { name: 'coincidencia con pedido anulado', similar: 'void' },
    { name: 'dos pestañas y una cotización', cot: 'valid', twoTabs: true }
];

async function main() {
    const channel = process.env.PLAYWRIGHT_CHANNEL;
    const browser = await chromium.launch({
        headless: true, ...(channel ? { channel } : {}),
        args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']
    });
    try {
        for (const test of cases) {
            const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1200, height: 900 } });
            context.setDefaultTimeout(8000);
            const errors = [];
            try {
                await isolate(context, errors);
                await context.addInitScript(install, test);
                const count = await exercise(context, test);
                assert.deepEqual(errors, []);
                console.log('OK', test.name, 'POST:', count);
            } catch (error) {
                process.exitCode = 1;
                console.error('FALLO', test.name, error, errors);
            } finally {
                await context.close();
            }
        }
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
