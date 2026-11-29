// Configuración común de pruebas (solo aplica a los archivos que usan jsdom).
import 'fake-indexeddb/auto';

if (typeof window !== 'undefined') {
  // jsdom no trae PointerEvent: usamos MouseEvent para tener clientX/clientY.
  if (!window.PointerEvent) {
    class PointerEvent extends window.MouseEvent {
      constructor(tipo, opciones = {}) {
        super(tipo, opciones);
        this.pointerId = opciones.pointerId ?? 1;
        this.pointerType = opciones.pointerType ?? 'mouse';
      }
    }
    window.PointerEvent = PointerEvent;
    globalThis.PointerEvent = PointerEvent;
  }
  // El escenario mide 480×560 px en la esquina superior izquierda.
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return { x: 0, y: 0, left: 0, top: 0, width: 480, height: 560, right: 480, bottom: 560, toJSON() {} };
  };
  window.requestAnimationFrame ??= (cb) => setTimeout(cb, 0);
  let n = 0;
  URL.createObjectURL = () => `blob:prueba-${++n}`;
  URL.revokeObjectURL = () => {};
}
