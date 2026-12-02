// Física ligera para los adornos: el cuadro completo se menea sobre su centro como un resorte.
// Mientras se arrastra se inclina hacia donde va (más rápido = más inclinado); al soltarlo
// regresa al centro pasándose un poco, se menea y queda quieto.
// Sin librerías: requestAnimationFrame + resorte amortiguado (Euler semi-implícito).

const RIGIDEZ = 220; // qué tan fuerte regresa al centro (ω ≈ 15 rad/s)
const AMORTIGUAR = 11; // fricción: ~2-3 meneos antes de quedarse quieto
const INCLINAR = 0.00016; // rad por px/s de velocidad del dedo
const MAX_GIRO = 0.4; // rad (~23°)
const QUIETO = 0.002;

export const sinMovimiento = () =>
  typeof window === 'undefined' ||
  typeof window.requestAnimationFrame !== 'function' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const limitar = (v, m) => Math.max(-m, Math.min(m, v));

export function crearPendulo(elemento) {
  let giro = 0; // ángulo (rad), 0 = derecho
  let vel = 0; // velocidad angular (rad/s)
  let objetivo = 0; // inclinación hacia la que tira el dedo
  let ultimo = null; // { x, t, vx } mientras se arrastra
  let cuadro = null;
  let tPrevio = 0;

  const pintar = () => {
    elemento.style.setProperty('--giro', `${giro.toFixed(4)}rad`);
  };

  const paso = (t) => {
    const dt = Math.min(0.032, (t - tPrevio) / 1000 || 0.016);
    tPrevio = t;
    // Si el dedo se queda quieto, la inclinación vuelve poco a poco a cero.
    if (ultimo && t - ultimo.t > 40) objetivo *= 0.8;
    const alfa = -RIGIDEZ * (giro - objetivo) - AMORTIGUAR * vel;
    vel += alfa * dt;
    giro += vel * dt;
    if (Math.abs(giro) > MAX_GIRO) {
      giro = Math.sign(giro) * MAX_GIRO;
      vel = 0;
    }
    pintar();
    if (!ultimo && Math.abs(giro) < QUIETO && Math.abs(vel) < QUIETO * 10 && objetivo === 0) {
      giro = 0;
      vel = 0;
      pintar();
      cuadro = null;
      return;
    }
    cuadro = requestAnimationFrame(paso);
  };

  const arrancar = () => {
    if (cuadro || sinMovimiento()) return;
    tPrevio = performance.now();
    cuadro = requestAnimationFrame(paso);
  };

  return {
    // Posición horizontal del dedo (px de pantalla) mientras se arrastra.
    mover(x) {
      const t = performance.now();
      if (ultimo) {
        const dt = Math.max(0.008, (t - ultimo.t) / 1000);
        // Velocidad suavizada para que un temblor del dedo no lo haga vibrar.
        const vx = ultimo.vx * 0.6 + ((x - ultimo.x) / dt) * 0.4;
        ultimo = { x, t, vx };
        objetivo = limitar(vx * INCLINAR, MAX_GIRO * 0.8);
      } else {
        ultimo = { x, t, vx: 0 };
      }
      arrancar();
    },
    // Al soltar, deja de tirar: el resorte lo regresa al centro y se menea.
    soltar() {
      if (ultimo) vel += limitar(ultimo.vx * 0.0015, 3);
      objetivo = 0;
      ultimo = null;
      arrancar();
    },
    // Empujón (rad/s), p. ej. al colocarlo.
    empujar(fuerza = 2.5) {
      vel += fuerza;
      arrancar();
    },
    detener() {
      if (cuadro) cancelAnimationFrame(cuadro);
      cuadro = null;
      giro = 0;
      vel = 0;
      objetivo = 0;
      ultimo = null;
      pintar();
    },
  };
}

// Animaciones de un solo uso con la Web Animations API (sin efecto si no está disponible).
const animar = (el, cuadros, opciones) => {
  if (!el?.animate || sinMovimiento()) return null;
  return el.animate(cuadros, { fill: 'none', ...opciones });
};

// Cae desde arriba y rebota al colocarse.
export const animarCaida = (el) =>
  animar(
    el,
    [
      { transform: 'translateY(-46px) scale(0.55)', opacity: 0, offset: 0 },
      { transform: 'translateY(4px) scale(1.08, 0.9)', opacity: 1, offset: 0.55 },
      { transform: 'translateY(-6px) scale(0.96, 1.05)', offset: 0.75 },
      { transform: 'translateY(0) scale(1.02, 0.98)', offset: 0.9 },
      { transform: 'translateY(0) scale(1)', offset: 1 },
    ],
    { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' }
  );

// Aplastar y estirar al soltarlo (como si aterrizara).
export const animarAterrizaje = (el) =>
  animar(
    el,
    [
      { transform: 'scale(1.1)' },
      { transform: 'scale(1.12, 0.88)', offset: 0.3 },
      { transform: 'scale(0.95, 1.06)', offset: 0.6 },
      { transform: 'scale(1.02, 0.98)', offset: 0.82 },
      { transform: 'scale(1)' },
    ],
    { duration: 480, easing: 'ease-out' }
  );

// Se encoge girando al eliminarlo.
export const animarSalida = (el) =>
  animar(
    el,
    [
      { transform: 'scale(1) rotate(0)', opacity: 1 },
      { transform: 'scale(1.12) rotate(-6deg)', opacity: 1, offset: 0.25 },
      { transform: 'scale(0.2) rotate(25deg) translateY(30px)', opacity: 0 },
    ],
    { duration: 300, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }
  );
