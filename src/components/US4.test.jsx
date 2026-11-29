// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clear } from 'idb-keyval';
import App from '../App.jsx';
import { listarDisenos } from '../servicios/misDisenos.js';
import { capturarEscenario } from '../servicios/capturarImagen.js';

// html2canvas no funciona en jsdom: se simula y se revisa qué había en el escenario al capturar.
vi.mock('../servicios/capturarImagen.js', () => ({ capturarEscenario: vi.fn() }));

let capturas = [];
beforeEach(async () => {
  await clear();
  capturas = [];
  capturarEscenario.mockReset();
  capturarEscenario.mockImplementation(async (el) => {
    capturas.push({
      espacio: el.dataset.espacio,
      adornos: [...el.querySelectorAll('[data-colocado]')].map((c) => `${c.dataset.colocado}@${c.style.left},${c.style.top}`),
      controles: el.querySelectorAll('.herramientas, .colocado--activo, .zona-soltar').length,
      avisos: document.querySelectorAll('.toast').length,
    });
    await new Promise((r) => setTimeout(r, 30));
    return new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  });
});
afterEach(cleanup);

const boton = (nombre) => screen.getByRole('button', { name: nombre });

function entrar(espacio = 'arbol') {
  const utils = render(<App />);
  fireEvent.click(utils.container.querySelector(`[data-espacio=${espacio}]`));
  fireEvent.click(boton('Confirmar'));
  return utils;
}

// Tocar el adorno del catálogo y luego el punto (x, y) del escenario de 480×560 px.
function colocar(container, adornoId, x, y) {
  const item = container.querySelector(`[data-adorno=${adornoId}]`);
  fireEvent.pointerDown(item, { clientX: 900, clientY: 300, button: 0 });
  fireEvent.pointerUp(window, { clientX: 900, clientY: 300 });
  fireEvent.pointerDown(screen.getByTestId('escenario'), { clientX: x, clientY: y, button: 0 });
}

const posiciones = (container) =>
  [...container.querySelectorAll('[data-colocado]')].map((c) => `${c.dataset.colocado}@${c.style.left},${c.style.top}`);

describe('US4 – vista previa final', () => {
  it('sin adornos, Terminar avisa y no abre la vista previa', () => {
    entrar();
    fireEvent.click(boton(/Terminar/));
    expect(screen.getByRole('status').textContent).toMatch(/al menos un adorno/);
    expect(screen.queryByRole('button', { name: /Guardar imagen/ })).toBeNull();
  });

  it('Terminar muestra la vista previa con el espacio y todos los adornos en su posición', () => {
    const { container } = entrar();
    colocar(container, 'arb-esfera-roja', 240, 280);
    colocar(container, 'arb-campana', 120, 420);
    const antes = posiciones(container);
    fireEvent.click(boton(/Terminar/));
    expect(screen.getByRole('heading', { name: /Vista previa final/ })).toBeTruthy();
    expect(boton('Seguir editando')).toBeTruthy();
    expect(boton(/Guardar imagen/)).toBeTruthy();
    expect(posiciones(container)).toEqual(antes);
    expect(container.querySelector('.catalogo')).toBeNull();
    expect(container.querySelector('.herramientas')).toBeNull();
  });

  it('Seguir editando regresa sin perder adornos ni posiciones', () => {
    const { container } = entrar();
    colocar(container, 'arb-esfera-roja', 240, 280);
    const antes = posiciones(container);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton('Seguir editando'));
    expect(container.querySelector('.catalogo')).toBeTruthy();
    expect(posiciones(container)).toEqual(antes);
  });
});

describe('US4 – generar y guardar la imagen', () => {
  it('pide confirmación; Cancelar no genera nada y conserva el diseño', async () => {
    const { container } = entrar('casa');
    colocar(container, 'cas-muneco', 400, 470);
    const antes = posiciones(container);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    expect(screen.getByRole('dialog', { name: '¿Guardar esta imagen en Mis diseños?' })).toBeTruthy();
    fireEvent.click(boton('Cancelar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(capturarEscenario).not.toHaveBeenCalled();
    expect(await listarDisenos()).toEqual([]);
    expect(posiciones(container)).toEqual(antes);
    expect(boton(/Guardar imagen/)).toBeTruthy();
  });

  it('Guardar captura el escenario sin controles, lo guarda y muestra el éxito', async () => {
    const { container } = entrar('chimenea');
    colocar(container, 'chi-bota-roja', 120, 250);
    colocar(container, 'chi-vela-roja', 360, 130);
    const antes = posiciones(container);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    fireEvent.click(boton('Guardar'));
    await screen.findByRole('dialog', { name: '¡Imagen generada con éxito!' });

    expect(capturas).toHaveLength(1);
    expect(capturas[0]).toEqual({ espacio: 'chimenea', adornos: antes, controles: 0, avisos: 0 });
    const lista = await listarDisenos();
    expect(lista).toHaveLength(1);
    expect(lista[0].espacio).toBe('chimenea');
    expect(boton('Ver en Mis diseños')).toBeTruthy();
    expect(boton('Seguir decorando')).toBeTruthy();
  });

  it('doble clic en Guardar no duplica la imagen y deshabilita el botón', async () => {
    const { container } = entrar();
    colocar(container, 'arb-esfera-azul', 240, 300);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    const guardar = boton('Guardar');
    fireEvent.click(guardar);
    fireEvent.click(guardar);
    fireEvent.click(guardar);
    expect(boton('Guardando…').disabled).toBe(true);
    await screen.findByRole('dialog', { name: '¡Imagen generada con éxito!' });
    expect(capturarEscenario).toHaveBeenCalledTimes(1);
    expect(await listarDisenos()).toHaveLength(1);
  });

  it('si la captura falla, avisa y no guarda nada', async () => {
    capturarEscenario.mockRejectedValueOnce(new Error('La imagen salió vacía'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = entrar();
    colocar(container, 'arb-mono', 240, 300);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    fireEvent.click(boton('Guardar'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/No se pudo generar/));
    expect(await listarDisenos()).toEqual([]);
    expect(posiciones(container)).toHaveLength(1);
    warn.mockRestore();
  });
});

describe('US4 – Mis diseños', () => {
  it('muestra el estado vacío desde el inicio', async () => {
    render(<App />);
    fireEvent.click(boton(/Mis diseños/));
    expect(await screen.findByText('Aún no tienes diseños guardados')).toBeTruthy();
  });

  it('"Ver en Mis diseños" muestra la imagen con espacio y fecha, y al volver el diseño sigue igual', async () => {
    const { container } = entrar();
    colocar(container, 'arb-esfera-roja', 240, 280);
    const antes = posiciones(container);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    fireEvent.click(boton('Guardar'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver en Mis diseños' }));

    const img = await screen.findByRole('img', { name: 'Diseño de Árbol de Navidad' });
    expect(img.getAttribute('src')).toMatch(/^blob:/);
    expect(container.querySelector('.galeria time').getAttribute('datetime')).toBeTruthy();

    fireEvent.click(boton('Volver al escenario'));
    expect(posiciones(container)).toEqual(antes);
  });

  it('los diseños se conservan al cerrar y volver a abrir la app', async () => {
    const { container, unmount } = entrar('casa');
    colocar(container, 'cas-corona', 240, 400);
    fireEvent.click(boton(/Terminar/));
    fireEvent.click(boton(/Guardar imagen/));
    fireEvent.click(boton('Guardar'));
    await screen.findByRole('dialog', { name: '¡Imagen generada con éxito!' });
    unmount();

    render(<App />);
    fireEvent.click(boton(/Mis diseños/));
    expect(await screen.findByRole('img', { name: 'Diseño de Casa Navideña' })).toBeTruthy();
    await act(async () => {});
  });
});
