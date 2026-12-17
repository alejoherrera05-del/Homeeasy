// node tests/pedido-unico.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../apps-script/PEDIDO_UNICO.gs'), 'utf8');
const validate = vm.runInNewContext(source + '\nvalidarAltaPedidoUnica_', {Date});
const quote = [41, '', 'QA', '', '', '', '', '', '', 'COTIZACION'];
const sheets = {Cotizaciones: [[], quote], Ordenes_Pedido: [[]], Versiones_Documentos: [[]]};
const db = {getSheetByName(name) {
  const rows = sheets[name];
  return {
    getLastRow: () => rows.length,
    getDataRange: () => ({getValues: () => rows.slice()}),
    getRange: (r,c,h,w) => ({getValues: () => rows.slice(r-1,r-1+h).map(row => row.slice(c-1,c-1+w))})
  };
}};
const payload = {cedula:'QA', numeroCotizacion:'041', requestId:'qa-1', descripcion:'1 x Visillo / ', valorTotal:20000};
const run = extra => validate(db, {...payload,...extra})?.code || 'ok';
const direct = extra => run({numeroCotizacion:null,...extra});
assert.equal(run(), 'ok');
assert.equal(run({cedula:'OTRO'}),'COTIZACION_NO_DISPONIBLE');
assert.equal(run({numeroCotizacion:42}),'COTIZACION_NO_DISPONIBLE');
sheets.Cotizaciones.push(quote);
assert.equal(run(),'COTIZACION_NO_DISPONIBLE');
sheets.Cotizaciones.pop();
for (const state of ['ARCHIVADA','ANULADA','CONVERTIDA A OP N° 177']) {
  quote[9] = state;
  assert.equal(run({requestId:'qa-2',pedidoSimilarConfirmado:'177'}),'COTIZACION_NO_DISPONIBLE');
}
quote[9] = '';
assert.equal(run(),'ok');
const v = [];
v[30]='qa-1';
sheets.Versiones_Documentos.push(v);
assert.equal(direct(),'PEDIDO_DUPLICADO');
const order = [new Date(),177,'QA','','1 x  Visillo','',20000,10000];
order[18]='ACTIVO';
sheets.Ordenes_Pedido.push(order);
const newer = {requestId:'qa-2'};
assert.equal(direct(newer),'PEDIDO_DUPLICADO');
assert.equal(direct({...newer,cedula:'OTRO'}),'ok');
assert.equal(direct({...newer,valorTotal:20001}),'ok');
assert.equal(direct({...newer,descripcion:'2 x Visillo'}),'ok');
assert.equal(direct({...newer,pedidoSimilarConfirmado:'177'}),'ok');
const concurrent = order.slice();
concurrent[1]=178;
sheets.Ordenes_Pedido.push(concurrent);
assert.equal(direct({...newer,pedidoSimilarConfirmado:'177'}),'PEDIDO_DUPLICADO');
concurrent[18]='ANULADA';
order[0]=new Date(Date.now()-11*60*1000);
assert.equal(direct(newer),'ok');
console.log('OK · validación de conversiones, reenvíos y ventas distintas');
