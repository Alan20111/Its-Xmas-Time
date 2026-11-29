// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clear, createStore, get } from 'idb-keyval';
import { LLAVE, guardarDiseno, listarDisenos } from './misDisenos.js';

const png = () => new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], { type: 'image/png' });

describe('US4 – Mis diseños en IndexedDB', () => {
  beforeEach(() => clear());

  it('guarda {id, espacio, fecha, imagen} en la lista "misDisenos"', async () => {
    const r = await guardarDiseno({ espacio: 'arbol', imagen: png() });
    expect(r).toMatchObject({ espacio: 'arbol' });
    expect(r.id).toBeTruthy();
    expect(Number.isNaN(Date.parse(r.fecha))).toBe(false);
    const lista = await get(LLAVE);
    expect(lista).toHaveLength(1);
    // En jsdom la copia del Blob pierde su contenido; en el navegador real se guarda completo (prueba E2E).
    expect(lista[0].imagen).toBeTruthy();
  });

  it('no guarda imágenes vacías', async () => {
    await expect(guardarDiseno({ espacio: 'casa', imagen: new Blob([]) })).rejects.toThrow('vacía');
    await expect(guardarDiseno({ espacio: 'casa', imagen: null })).rejects.toThrow('vacía');
    expect(await listarDisenos()).toEqual([]);
  });

  it('dos guardados al mismo tiempo no se pisan', async () => {
    await Promise.all([guardarDiseno({ espacio: 'arbol', imagen: png() }), guardarDiseno({ espacio: 'casa', imagen: png() })]);
    expect(await listarDisenos()).toHaveLength(2);
  });

  it('se conserva en la base de datos (otra conexión la sigue leyendo)', async () => {
    await guardarDiseno({ espacio: 'chimenea', imagen: png() });
    const otraConexion = createStore('keyval-store', 'keyval');
    const lista = await get(LLAVE, otraConexion);
    expect(lista.map((d) => d.espacio)).toEqual(['chimenea']);
  });
});
