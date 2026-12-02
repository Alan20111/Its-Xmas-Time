import { describe, expect, it } from 'vitest';
import { codificarDiseno, decodificarDiseno, enlaceDiseno, leerDisenoDeUrl } from './compartir.js';
import { ADORNOS } from '../data/adornos.js';

const colocados = [
  { uid: 1, adornoId: 'arb-esfera-roja', x: 50.234, y: 40 },
  { uid: 2, adornoId: 'arb-mono', x: 20, y: 61.27 },
];

describe('US5 – enlace para compartir', () => {
  it('codifica espacio y adornos en un texto corto', () => {
    const codigo = codificarDiseno('arbol', colocados);
    expect(codigo).toMatch(/^arbol_\d+-50\.2-40_\d+-20-61\.3$/);
    expect(enlaceDiseno('arbol', colocados, 'https://xmas.alanmendez.dev')).toBe(`https://xmas.alanmendez.dev/?d=${codigo}`);
  });

  it('decodificar devuelve el mismo diseño (ida y vuelta)', () => {
    const d = decodificarDiseno(codificarDiseno('arbol', colocados));
    expect(d).toEqual({
      espacio: 'arbol',
      adornos: [
        { adornoId: 'arb-esfera-roja', x: 50.2, y: 40 },
        { adornoId: 'arb-mono', x: 20, y: 61.3 },
      ],
    });
  });

  it('funciona con todos los adornos de los 3 espacios', () => {
    for (const [espacio, lista] of Object.entries(ADORNOS)) {
      const todos = lista.slice(0, 10).map((a, i) => ({ adornoId: a.id, x: i * 10, y: 100 - i * 10 }));
      const d = decodificarDiseno(codificarDiseno(espacio, todos));
      expect(d.adornos.map((a) => a.adornoId)).toEqual(todos.map((a) => a.adornoId));
    }
  });

  it('el enlace de 10 adornos sigue siendo corto', () => {
    const diez = Array.from({ length: 10 }, (_, i) => ({ adornoId: ADORNOS.casa[i % ADORNOS.casa.length].id, x: 12.3, y: 45.6 }));
    expect(enlaceDiseno('casa', diez, 'https://xmas.alanmendez.dev').length).toBeLessThan(200);
  });

  it.each([
    ['', 'vacío'],
    ['luna_1-2-3', 'espacio inexistente'],
    ['arbol', 'sin adornos'],
    ['arbol_999-10-10', 'adorno inexistente'],
    ['arbol_1-150-10', 'fuera del escenario'],
    ['arbol_1-10', 'incompleto'],
    ['arbol_1-a-<script>', 'texto raro'],
    [`arbol${'_1-1-1'.repeat(11)}`, 'más de 10 adornos'],
  ])('rechaza un enlace %s (%s)', (codigo) => {
    expect(decodificarDiseno(codigo)).toBeNull();
  });

  it('leerDisenoDeUrl distingue "sin enlace" de "enlace inválido"', () => {
    expect(leerDisenoDeUrl('')).toBeUndefined();
    expect(leerDisenoDeUrl('?d=nada')).toBeNull();
    expect(leerDisenoDeUrl('?d=casa_0-50-50').espacio).toBe('casa');
  });
});
