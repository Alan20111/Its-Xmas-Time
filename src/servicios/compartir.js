import { ESPACIOS } from '../data/espacios.js';
import { ADORNOS, MAX_ADORNOS } from '../data/adornos.js';

// Compartir un diseño por enlace, sin servidor: el enlace lleva el espacio y la posición
// de cada adorno, y quien lo abre ve el diseño re-dibujado.
//   https://xmas.alanmendez.dev/?d=arbol_3-50-40.5_7-20-60
//   espacio _ índiceDelAdorno-x-y _ …   (x, y en % del escenario, con un decimal)
export const PARAMETRO = 'd';

const redondear = (n) => Math.round(n * 10) / 10;

export function codificarDiseno(espacio, colocados) {
  const catalogo = ADORNOS[espacio];
  if (!catalogo || !colocados?.length) return null;
  const partes = colocados.map(({ adornoId, x, y }) => {
    const indice = catalogo.findIndex((a) => a.id === adornoId);
    if (indice < 0) throw new Error(`Adorno desconocido: ${adornoId}`);
    return `${indice}-${redondear(x)}-${redondear(y)}`;
  });
  return [espacio, ...partes].join('_');
}

// Devuelve { espacio, adornos: [{ adornoId, x, y }] } o null si el enlace no es válido.
export function decodificarDiseno(texto) {
  if (typeof texto !== 'string' || texto.length > 400) return null;
  const [espacio, ...partes] = texto.split('_');
  const catalogo = ADORNOS[espacio];
  if (!catalogo || !ESPACIOS.some((e) => e.id === espacio)) return null;
  if (partes.length === 0 || partes.length > MAX_ADORNOS) return null;
  const adornos = [];
  for (const parte of partes) {
    const m = /^(\d{1,3})-(\d{1,3}(?:\.\d)?)-(\d{1,3}(?:\.\d)?)$/.exec(parte);
    if (!m) return null;
    const adorno = catalogo[Number(m[1])];
    const x = Number(m[2]);
    const y = Number(m[3]);
    if (!adorno || x > 100 || y > 100) return null;
    adornos.push({ adornoId: adorno.id, x, y });
  }
  return { espacio, adornos };
}

export function enlaceDiseno(espacio, colocados, origen = globalThis.location?.origin ?? '') {
  const codigo = codificarDiseno(espacio, colocados);
  return codigo ? `${origen}/?${PARAMETRO}=${codigo}` : null;
}

export function leerDisenoDeUrl(busqueda = globalThis.location?.search ?? '') {
  const codigo = new URLSearchParams(busqueda).get(PARAMETRO);
  return codigo === null ? undefined : decodificarDiseno(codigo); // undefined = no hay enlace
}
