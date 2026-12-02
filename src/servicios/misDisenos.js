import { get, update } from 'idb-keyval';

// US4 – "Mis diseños" en IndexedDB (idb-keyval).
// Lista guardada bajo la llave "misDisenos": [{ id, espacio, fecha, imagen: Blob, adornos }].
// adornos = [{ adornoId, x, y }] para poder compartir el diseño por enlace (US5).
export const LLAVE = 'misDisenos';

const nuevoId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export async function guardarDiseno({ espacio, imagen, adornos = [] }) {
  if (!espacio) throw new Error('Falta el espacio del diseño');
  if (!(imagen instanceof Blob) || imagen.size === 0) throw new Error('La imagen está vacía');
  const registro = {
    id: nuevoId(),
    espacio,
    fecha: new Date().toISOString(),
    imagen,
    adornos: adornos.map(({ adornoId, x, y }) => ({ adornoId, x, y })),
  };
  // update() lee y escribe en una sola transacción: dos guardados seguidos no se pisan.
  await update(LLAVE, (lista) => [...(lista ?? []), registro]);
  return registro;
}

// Más recientes primero.
export async function listarDisenos() {
  const lista = (await get(LLAVE)) ?? [];
  return [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha));
}
