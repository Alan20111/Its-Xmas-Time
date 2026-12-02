// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearPendulo } from './fisica.js';

// Simula el reloj y los cuadros de animación para avanzar la física a mano.
let ahora = 0;
let cola = [];
beforeEach(() => {
  ahora = 0;
  cola = [];
  vi.spyOn(performance, 'now').mockImplementation(() => ahora);
  vi.stubGlobal('requestAnimationFrame', (cb) => cola.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => { cola = []; });
});
afterEach(() => vi.unstubAllGlobals());

const avanzar = (ms) => {
  for (let t = 0; t < ms; t += 16) {
    ahora += 16;
    const cbs = cola;
    cola = [];
    cbs.forEach((cb) => cb(ahora));
  }
};
const giro = (el) => parseFloat(el.style.getPropertyValue('--giro') || '0');

describe('física de péndulo de los adornos', () => {
  it('al arrastrar a la derecha, el cuadro se inclina hacia la derecha', () => {
    const el = document.createElement('img');
    const p = crearPendulo(el);
    for (let i = 0; i < 6; i++) {
      p.mover(i * i * 6); // acelera hacia la derecha
      avanzar(16);
    }
    expect(giro(el)).toBeGreaterThan(0.01);
  });

  it('al soltarlo se balancea y termina quieto', () => {
    const el = document.createElement('img');
    const p = crearPendulo(el);
    for (let i = 0; i < 6; i++) { p.mover(i * 40); avanzar(16); }
    p.soltar();
    let cambiosDeSigno = 0;
    let previo = giro(el);
    for (let i = 0; i < 60; i++) {
      avanzar(16);
      const g = giro(el);
      if (Math.sign(g) !== Math.sign(previo) && g !== 0 && previo !== 0) cambiosDeSigno++;
      previo = g;
    }
    expect(cambiosDeSigno).toBeGreaterThan(0); // oscila
    avanzar(4000);
    expect(giro(el)).toBe(0); // y se detiene
    expect(cola).toHaveLength(0); // sin cuadros pendientes
  });

  it('nunca gira más de ~23° aunque el movimiento sea brusco', () => {
    const el = document.createElement('img');
    const p = crearPendulo(el);
    for (let i = 0; i < 10; i++) { p.mover(i % 2 ? 5000 : -5000); avanzar(16); }
    expect(Math.abs(giro(el))).toBeLessThanOrEqual(0.4);
  });

  it('detener lo deja recto al instante (para la foto)', () => {
    const el = document.createElement('img');
    const p = crearPendulo(el);
    p.empujar(5);
    avanzar(50);
    expect(giro(el)).not.toBe(0);
    p.detener();
    expect(giro(el)).toBe(0);
  });
});
