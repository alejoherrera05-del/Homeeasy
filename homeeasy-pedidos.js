// Una intención de guardado por formulario. El servidor debe proteger la
// conversión concurrente desde dispositivos distintos bajo su propio bloqueo.
(function (global) {
    'use strict';

    const prefix = 'homeeasy:pedido:v1:';
    const minute = 60000;
    const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    const numberKey = value => normalize(value).replace(/^0+(?=\d)/, '');
    const detail = value => normalize(value).replace(/\s*\/$/, '');

    // No persistir cédulas, documentos, datos de sesión ni detalles del pedido.
    async function storageKey(payload) {
        const identity = payload.numeroCotizacion
            ? ['cot', numberKey(payload.numeroCotizacion)]
            : ['op', numberKey(payload.cedula), detail(payload.descripcion), payload.valorTotal];
        const bytes = new TextEncoder().encode(JSON.stringify(identity));
        const hash = await crypto.subtle.digest('SHA-256', bytes);
        return prefix + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    }

    function recent(key) {
        try {
            const now = Date.now();
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const k = localStorage.key(i);
                if (k?.startsWith(prefix) && JSON.parse(localStorage.getItem(k))?.until <= now) {
                    localStorage.removeItem(k);
                }
            }
            const entry = JSON.parse(localStorage.getItem(key));
            return entry?.until > now ? entry : null;
        } catch (_) { return null; }
    }

    function mark(key, requestId, confirmed) {
        try {
            const until = Date.now() + (confirmed ? 2 : 10) * minute;
            localStorage.setItem(key, JSON.stringify({requestId, confirmed, until}));
        } catch (_) { /* La navegación privada puede impedir escribir. */ }
    }

    async function historyFor(url, cedula) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25000);
        try {
            const response = await fetch(url + '?tipo=HISTORIAL_CLIENTE&cedula=' +
                encodeURIComponent(cedula) + '&_=' + Date.now(), {cache: 'no-store', signal: controller.signal});
            const data = await response.json();
            if (response.ok && data.status === 'found' &&
                numberKey(data.cliente?.cedula) === numberKey(cedula)) return data;
        } catch (_) { /* No se ha enviado el pedido. */ }
        finally { clearTimeout(timer); }
        throw new Error('No pude verificar el historial del cliente. No envié la orden. Revisa la conexión e inténtalo de nuevo.');
    }

    function checkHistory(data, payload) {
        if (payload.numeroCotizacion) {
            const id = numberKey(payload.numeroCotizacion);
            const matches = (Array.isArray(data.cotizaciones) ? data.cotizaciones : [])
                .filter(q => numberKey(q.numero_cotizacion || q.numero) === id);
            const state = normalize(matches[0]?.estado);
            if (matches.length !== 1 || !state) {
                throw new Error('No pude verificar la cotización ' + id + ' para este cliente. No envié la orden.');
            }
            if (state.includes('CONVERTIDA')) {
                return 'La cotización ' + id + ' ya está convertida' +
                    (state.match(/\d+$/) ? ' en la OP ' + state.match(/\d+$/)[0] : '') + '.';
            }
            if (!/^COTIZACI[ÓO]N$/.test(state)) {
                return 'La cotización ' + id + ' ya no está disponible para convertir.';
            }
        }
        const similar = (Array.isArray(data.ordenes) ? data.ordenes.slice().reverse() : []).find(order =>
            !normalize(order.estado).includes('ANUL') && Number(order.total) === payload.valorTotal &&
            detail(payload.descripcion) && detail(order.detalle || order.descripcion) === detail(payload.descripcion));
        if (similar) {
            const id = similar.numero_op || similar.numero || similar.numero_orden || '';
            if (!confirm('La OP ' + id + ' ya tiene los mismos productos y total para este cliente. ' +
                'Continuar creará otra orden y registrará su anticipo en Caja. ¿Es una venta distinta?')) {
                return 'No se creó otra orden. Revisa la OP ' + id + ' en Clientes.';
            }
            payload.pedidoSimilarConfirmado = String(id);
        }
        return '';
    }

    async function save(url, payload, knownCustomer) {
        payload.requestId = global.HomeEasyCore?.createRequestId?.() || crypto.randomUUID();
        const submit = async key => {
            // El mismo ID viaja también en la recuperación de sesión del page guard.
            const body = JSON.stringify(payload);
            if (key) mark(key, payload.requestId, false);
            try {
                const response = await fetch(url, {method: 'POST', body});
                const result = await response.json();
                if (response.ok && result.status === 'success') {
                    if (key) mark(key, payload.requestId, true);
                    return {saved: true};
                }
                if (result?.code === 'PEDIDO_DUPLICADO' || result?.code === 'COTIZACION_NO_DISPONIBLE') {
                    return {review: result.msg || 'Revisa las órdenes del cliente antes de continuar.'};
                }
            } catch (_) { /* El servidor pudo registrar la OP antes del corte. */ }
            return {review: 'No pude confirmar el guardado. Puede que la orden ya esté registrada. No la vuelvas a enviar sin revisar Clientes.'};
        };
        if (payload.tipo === 'edit_pedido') return submit(null);

        const key = await storageKey(payload);
        const checkAndSend = async () => {
            const previous = recent(key);
            if (previous) {
                return {review: previous.confirmed ? 'Acabas de guardar esta orden.' :
                    'Ya hay un envío reciente de esta orden pendiente de confirmar. Revisa Clientes antes de repetirlo.'};
            }
            if (payload.numeroCotizacion || knownCustomer) {
                const review = checkHistory(await historyFor(url, payload.cedula), payload);
                if (review) return {review};
            }
            return submit(key);
        };
        if (!navigator.locks?.request) return checkAndSend();
        return navigator.locks.request(key, {ifAvailable: true}, lock => lock
            ? checkAndSend() : {review: 'Se está guardando esta orden en otra pestaña.'});
    }

    global.HomeEasyPedidos = Object.freeze({save});
})(window);
