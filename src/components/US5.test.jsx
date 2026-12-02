// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { clear } from 'idb-keyval';
import App from '../App.jsx';
import { capturarEscenario } from '../servicios/capturarImagen.js';

vi.mock('../servicios/capturarImagen.js', () => ({ capturarEscenario: vi.fn() }));

const boton = (nombre) => screen.getByRole('button', { name: nombre });
let copiado;

beforeEach(async () => {
  await clear();
  window.history.replaceState(null, '', '/');
  capturarEscenario.mockReset();
  capturarEscenario.mockResolvedValue(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
  copiado = null;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async (t) => { copiado = t; }) },
  });
});
afterEach(cleanup);

function colocar(container, adornoId, x, y) {
  const item = container.querySelector(`[data-adorno=${adornoId}]`);
  fireEvent.pointerDown(item, { clientX: 900, clientY: 300, button: 0 });
  fireEvent.pointerUp(window, { clientX: 900, clientY: 300 });
  fireEvent.pointerDown(screen.getByTestId('escenario'), { clientX: x, clientY: y, button: 0 });
}

async function guardar(espacio, adornos) {
  const utils = render(<App />);
  fireEvent.click(utils.container.querySelector(`[data-espacio=${espacio}]`));
  fireEvent.click(boton('Confirmar'));
  adornos.forEach(([id, x, y]) => colocar(utils.container, id, x, y));
  fireEvent.click(boton(/Terminar/));
  fireEvent.click(boton(/Guardar imagen/));
  fireEvent.click(boton('Guardar'));
  await screen.findByRole('dialog', { name: '¡Imagen generada con éxito!' });
  return utils;
}

describe('US5 – compartir el diseño por enlace', () => {
  it('desde el éxito: muestra el enlace y lo copia', async () => {
    await guardar('arbol', [['arb-esfera-roja', 240, 280]]);
    fireEvent.click(boton(/Compartir enlace/));
    const campo = screen.getByRole('textbox', { name: 'Enlace del diseño' });
    expect(campo.value).toMatch(/\/\?d=arbol_\d+-50-50$/);
    fireEvent.click(boton('Copiar enlace'));
    await screen.findByRole('button', { name: /Enlace copiado/ });
    expect(copiado).toBe(campo.value);
  });

  it('desde Mis diseños: cada diseño tiene su enlace', async () => {
    await guardar('casa', [['cas-muneco', 120, 140], ['cas-corona', 360, 420]]);
    fireEvent.click(boton('Ver en Mis diseños'));
    fireEvent.click(await screen.findByRole('button', { name: 'Compartir diseño de Casa Navideña' }));
    const campo = screen.getByRole('textbox', { name: 'Enlace del diseño' });
    expect(campo.value).toMatch(/\/\?d=casa_\d+-25-25_\d+-75-75$/);
  });

  it('abrir el enlace muestra el diseño con sus adornos en su lugar', async () => {
    await guardar('chimenea', [['chi-bota-roja', 120, 280]]);
    fireEvent.click(boton(/Compartir enlace/));
    const enlace = new URL(screen.getByRole('textbox', { name: 'Enlace del diseño' }).value);
    cleanup();

    window.history.replaceState(null, '', enlace.pathname + enlace.search);
    const { container } = render(<App />);
    expect(screen.getByRole('heading', { name: /Diseño compartido: Chimenea/ })).toBeTruthy();
    const adorno = container.querySelector('[data-colocado=chi-bota-roja]');
    expect(adorno.style.left).toBe('25%');
    expect(adorno.style.top).toBe('50%');
    expect(container.querySelector('.catalogo')).toBeNull();

    fireEvent.click(boton(/Crear mi propio diseño/));
    expect(screen.getByRole('heading', { name: 'Elige un espacio para decorar' })).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('un enlace dañado avisa y permite empezar uno propio', () => {
    window.history.replaceState(null, '', '/?d=arbol_999-1-1');
    render(<App />);
    expect(screen.getByText('Este enlace no es válido')).toBeTruthy();
    fireEvent.click(boton(/Crear mi propio diseño/));
    expect(screen.getByRole('heading', { name: 'Elige un espacio para decorar' })).toBeTruthy();
  });

  it('desde el enlace se puede descargar la imagen', async () => {
    window.history.replaceState(null, '', '/?d=arbol_0-50-50');
    render(<App />);
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(boton('Descargar imagen'));
    await vi.waitFor(() => expect(clic).toHaveBeenCalledTimes(1));
    expect(capturarEscenario).toHaveBeenCalledTimes(1);
    clic.mockRestore();
  });
});

describe('US5 – compartir desde la vista previa', () => {
  it('el botón Compartir de la vista previa da el enlace sin tener que guardar', () => {
    const { container } = render(<App />);
    fireEvent.click(container.querySelector('[data-espacio=arbol]'));
    fireEvent.click(boton('Confirmar'));
    colocar(container, 'arb-esfera-roja', 240, 280);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton('🔗 Compartir'));
    expect(screen.getByRole('textbox', { name: 'Enlace del diseño' }).value).toMatch(/\/\?d=arbol_\d+-50-50$/);
    fireEvent.click(boton('Cerrar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(boton(/Guardar imagen/)).toBeTruthy();
  });
});

describe('US5 – botón Compartir siempre a la mano', () => {
  it('mientras se decora: sin adornos avisa; con adornos da el enlace', () => {
    const { container } = render(<App />);
    fireEvent.click(container.querySelector('[data-espacio=casa]'));
    fireEvent.click(boton('Confirmar'));
    fireEvent.click(boton('🔗 Compartir'));
    expect(screen.getByRole('status').textContent).toMatch(/al menos un adorno/);
    colocar(container, 'cas-muneco', 240, 280);
    fireEvent.click(boton('🔗 Compartir'));
    expect(screen.getByRole('textbox', { name: 'Enlace del diseño' }).value).toMatch(/\/\?d=casa_\d+-50-50$/);
    fireEvent.click(boton('Cerrar'));
    expect(container.querySelector('.catalogo')).toBeTruthy();
  });

  it('en el diseño compartido también se puede volver a compartir', () => {
    window.history.replaceState(null, '', '/?d=arbol_0-50-50');
    render(<App />);
    fireEvent.click(boton('🔗 Compartir'));
    expect(screen.getByRole('textbox', { name: 'Enlace del diseño' }).value).toMatch(/\/\?d=arbol_0-50-50$/);
  });
});
