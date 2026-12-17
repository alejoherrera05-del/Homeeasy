// Ejecutar dentro del ScriptLock de alta, antes de cualquier escritura.
function validarAltaPedidoUnica_(ss, data) {
  const texto = v => String(v == null ? "" : v).trim().replace(/\s+/g, " ").toUpperCase();
  const numero = v => texto(v).replace(/^0+(?=\d)/, "");
  const detalle = v => texto(v).replace(/\s*\/$/, "");
  const negar = (code, msg) => ({status: "error", code: code, msg: msg});
  const cliente = texto(data.cedula);
  const cot = numero(data.numeroCotizacion);
  if (cot) {
    const filas = ss.getSheetByName("Cotizaciones").getDataRange().getValues().slice(1);
    const origen = filas.filter(r => numero(r[0]) === cot);
    if (origen.length !== 1 || texto(origen[0][2]) !== cliente) {
      return negar("COTIZACION_NO_DISPONIBLE", "No se pudo verificar la cotización para este cliente.");
    }
    const estado = texto(origen[0][9]);
    if (estado && !/^COTIZACI[OÓ]N$/.test(estado)) {
      const op = estado.match(/CONVERTIDA.*?(\d+)$/);
      return negar("COTIZACION_NO_DISPONIBLE", op
        ? "Esta cotización ya se convirtió en la OP " + op[1] + "."
        : "La cotización ya no está disponible para convertir.");
    }
    data.numeroCotizacion = String(origen[0][0]).trim();
  }
  const solicitud = texto(data.requestId);
  if (solicitud) {
    const versiones = ss.getSheetByName("Versiones_Documentos");
    const n = versiones.getLastRow() - 1;
    if (n > 0 && versiones.getRange(2, 31, n, 1).getValues().some(r => texto(r[0]) === solicitud)) {
      return negar("PEDIDO_DUPLICADO", "Esta solicitud ya tiene un documento registrado. Revisa Clientes.");
    }
  }
  // La confirmación identifica el pedido visto, no autoriza un alta concurrente posterior.
  const hoja = ss.getSheetByName("Ordenes_Pedido");
  const n = hoja.getLastRow() - 1;
  if (n > 0 && cliente && detalle(data.descripcion)) {
    const limite = Date.now() - 10 * 60 * 1000;
    const filas = hoja.getRange(2, 1, n, 19).getValues();
    const similar = filas.reverse().find(r => r[1] && r[0] instanceof Date && r[0].getTime() >= limite &&
      texto(r[18]) !== "ANULADA" && texto(r[2]) === cliente && Number(r[6]) === Number(data.valorTotal) &&
      detalle(r[4]) === detalle(data.descripcion));
    if (similar && numero(similar[1]) !== numero(data.pedidoSimilarConfirmado)) {
      return negar("PEDIDO_DUPLICADO", "Ya existe una orden reciente con los mismos productos y total. Revisa la OP " + similar[1] + " en Clientes.");
    }
  }
  return null;
}
