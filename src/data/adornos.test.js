import { describe, expect, it } from 'vitest';
import { ADORNOS, CATEGORIAS } from './adornos.js';

describe('Catálogo de adornos', () => {
  const todos = Object.values(ADORNOS).flat();

  it('cada adorno tiene id, nombre, categoría válida e imagen', () => {
    for (const a of todos) {
      expect(a.id && a.nombre && a.imagen).toBeTruthy();
      expect(CATEGORIAS).toContain(a.categoria);
    }
  });

  it('las imágenes SVG traen width y height (si no, html2canvas no las dibuja en el PNG)', () => {
    for (const a of todos) {
      const svg = decodeURIComponent(a.imagen.split(',')[1]);
      expect(svg).toMatch(/<svg[^>]*\swidth="\d+"[^>]*\sheight="\d+"/);
    }
  });
});
