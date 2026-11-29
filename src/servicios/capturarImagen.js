// US4 – Genera un PNG del contenedor del escenario (el espacio con los adornos colocados).
export async function capturarEscenario(elemento, { fondo = '#FFF8EE', escala = 2 } = {}) {
  if (!elemento) throw new Error('No se encontró el escenario');
  // Se carga solo al guardar, para que la página abra rápido en el iPad.
  const { default: html2canvas } = await import('html2canvas');
  const canvas = await html2canvas(elemento, {
    backgroundColor: fondo,
    scale: escala,
    useCORS: true,
    logging: false,
  });
  if (!canvas.width || !canvas.height) throw new Error('La imagen salió vacía');
  const blob = await new Promise((resolver) => canvas.toBlob(resolver, 'image/png'));
  if (!blob || blob.size === 0) throw new Error('La imagen salió vacía');
  return blob;
}
