import { useCallback, useEffect, useRef, useState } from 'react';
import { buscarEspacio } from '../data/espacios.js';
import { ADORNOS, MAX_ADORNOS, buscarAdorno } from '../data/adornos.js';
import { capturarEscenario } from '../servicios/capturarImagen.js';
import { guardarDiseno } from '../servicios/misDisenos.js';
import { animarAterrizaje, animarCaida, animarSalida, crearPendulo } from '../servicios/fisica.js';
import { Escena } from './Ilustraciones.jsx';
import Catalogo from './Catalogo/Catalogo.jsx';
import Modal from './Modal.jsx';
import ModalCompartir from './ModalCompartir.jsx';
import { enlaceDiseno } from '../servicios/compartir.js';
import Icono from './Iconos.jsx';

const UMBRAL_ARRASTRE = 6; // px antes de considerar que el usuario está arrastrando
const limitar = (v) => Math.min(100, Math.max(0, v));
const plural = (n) => `${n} adorno${n === 1 ? '' : 's'}`;
const siguienteCuadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

// US3 – Colocar adornos (frames 04 a 07) y US4 – vista previa y guardar imagen.
export default function Escenario({ espacioId, onVolver, onVerMisDisenos }) {
  const espacio = buscarEspacio(espacioId);
  const adornos = ADORNOS[espacioId];
  const nombreLargo = espacio.articulo.split(' ').slice(1).join(' ');

  // Adornos colocados: posición en % del escenario para que no se muevan al cambiar el tamaño.
  const [colocados, setColocados] = useState([]); // [{ uid, adornoId, x, y }]
  const [seleccionado, setSeleccionado] = useState(null); // uid de un adorno colocado
  const [catalogoSel, setCatalogoSel] = useState(null); // id de adorno del catálogo listo para arrastrar
  const [arrastre, setArrastre] = useState(null); // fantasma mientras se arrastra desde el catálogo
  const [moviendo, setMoviendo] = useState(null); // uid del adorno colocado que se está moviendo
  const [modal, setModal] = useState(null); // 'guardar' | 'exito' | 'compartir' | 'volver'
  const [aviso, setAviso] = useState(null);
  const [vistaPrevia, setVistaPrevia] = useState(false); // US4: vista previa final
  const [guardando, setGuardando] = useState(false);
  const [imagenUrl, setImagenUrl] = useState(null); // miniatura del último PNG guardado

  const escenarioRef = useRef(null);
  const siguienteUid = useRef(1);
  const guardandoRef = useRef(false); // evita guardados duplicados por doble clic
  const colocadosRef = useRef(colocados);
  // Física: un péndulo por adorno colocado y otro para el fantasma que se arrastra desde el catálogo.
  const pendulos = useRef(new Map()); // uid -> péndulo
  const cuerpos = useRef(new Map()); // uid -> elemento que rebota/cae
  const recienColocado = useRef(null); // { uid, arrastrado }
  const penduloFantasma = useRef(null);
  colocadosRef.current = colocados;

  // Aviso temporal (toast).
  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 2200);
    return () => clearTimeout(t);
  }, [aviso]);

  // Libera la URL de la miniatura cuando cambia o al salir.
  useEffect(() => () => imagenUrl && URL.revokeObjectURL(imagenUrl), [imagenUrl]);

  const aPorcentaje = useCallback((clientX, clientY) => {
    const r = escenarioRef.current.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * 100;
    const y = ((clientY - r.top) / r.height) * 100;
    return { x, y, dentro: x >= 0 && x <= 100 && y >= 0 && y <= 100 };
  }, []);

  // Escucha movimiento/soltar en window para que el arrastre siga aunque el dedo salga del elemento.
  const seguirPuntero = (onMover, onSoltar) => {
    const mover = (ev) => onMover(ev);
    const soltar = (ev) => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      onSoltar(ev);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  };

  const agregar = (adorno, x, y, arrastrado = false) => {
    if (colocadosRef.current.length >= MAX_ADORNOS) {
      setAviso(`Máximo ${MAX_ADORNOS} adornos por diseño`);
      return;
    }
    const uid = siguienteUid.current++;
    recienColocado.current = { uid, arrastrado };
    setColocados((cs) => [...cs, { uid, adornoId: adorno.id, x: limitar(x), y: limitar(y) }]);
    setSeleccionado(uid);
    setCatalogoSel(null);
  };

  // US3.1 + US3.2: tocar selecciona el adorno; arrastrarlo al escenario lo coloca.
  const alPresionarCatalogo = (adorno, e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    setCatalogoSel(adorno.id);
    setSeleccionado(null);
    const inicio = { x: e.clientX, y: e.clientY };
    let activo = false;
    seguirPuntero(
      (ev) => {
        if (!activo && Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < UMBRAL_ARRASTRE) return;
        activo = true;
        const p = aPorcentaje(ev.clientX, ev.clientY);
        setArrastre({ adorno, cx: ev.clientX, cy: ev.clientY, sobre: p.dentro, x: p.x, y: p.y });
        penduloFantasma.current?.mover(ev.clientX);
      },
      (ev) => {
        setArrastre(null);
        if (!activo || ev.type === 'pointercancel') return;
        const p = aPorcentaje(ev.clientX, ev.clientY);
        if (p.dentro) agregar(adorno, p.x, p.y, true);
        else setAviso(`Suelta el adorno sobre ${espacio.articulo.split(' ')[0]} ${espacio.nombre.toLowerCase()}`);
      }
    );
  };

  // US3.3: seleccionar un adorno colocado y moverlo arrastrando.
  const empezarAMover = (uid, e) => {
    if (vistaPrevia) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setSeleccionado(uid);
    setCatalogoSel(null);
    const item = colocadosRef.current.find((c) => c.uid === uid);
    const p0 = aPorcentaje(e.clientX, e.clientY);
    const dx = p0.x - item.x;
    const dy = p0.y - item.y;
    setMoviendo(uid);
    seguirPuntero(
      (ev) => {
        const p = aPorcentaje(ev.clientX, ev.clientY);
        setColocados((cs) => cs.map((c) => (c.uid === uid ? { ...c, x: limitar(p.x - dx), y: limitar(p.y - dy) } : c)));
        pendulos.current.get(uid)?.mover(ev.clientX);
      },
      () => {
        setMoviendo(null);
        pendulos.current.get(uid)?.soltar();
        animarAterrizaje(cuerpos.current.get(uid));
      }
    );
  };

  const eliminar = (uid) => {
    setSeleccionado(null);
    setAviso('Adorno eliminado');
    let quitado = false;
    const quitar = () => {
      if (quitado) return;
      quitado = true;
      pendulos.current.get(uid)?.detener();
      pendulos.current.delete(uid);
      cuerpos.current.delete(uid);
      setColocados((cs) => cs.filter((c) => c.uid !== uid));
    };
    const cuerpo = cuerpos.current.get(uid);
    const animacion = animarSalida(cuerpo);
    if (!animacion) return quitar();
    cuerpo.parentElement.style.pointerEvents = 'none'; // ya no se puede tocar mientras sale
    animacion.onfinish = quitar;
    animacion.oncancel = quitar;
    setTimeout(quitar, 360); // por si la animación no avisa (pestaña en segundo plano)
  };

  // Registra el cuerpo de cada adorno y le crea su péndulo; si acaba de colocarse, lo anima.
  const registrarCuerpo = (uid, el) => {
    if (!el || cuerpos.current.get(uid) === el) return;
    cuerpos.current.set(uid, el);
    const pendulo = crearPendulo(el); // se menea el cuadro completo, centrado
    pendulos.current.set(uid, pendulo);
    if (recienColocado.current?.uid === uid) {
      if (recienColocado.current.arrastrado) {
        animarAterrizaje(el);
        pendulo.empujar(2);
      } else {
        animarCaida(el);
        pendulo.empujar(3);
      }
      recienColocado.current = null;
    }
  };

  // US3.4: confirmar los cambios cierra la edición y actualiza la vista del diseño.
  const confirmarCambios = () => {
    setSeleccionado(null);
    setAviso('Cambios aplicados');
  };

  // Tocar el fondo del escenario: coloca el adorno elegido o confirma la edición actual.
  const alPresionarEscenario = (e) => {
    if (vistaPrevia) return;
    if (catalogoSel) {
      const p = aPorcentaje(e.clientX, e.clientY);
      agregar(buscarAdorno(espacioId, catalogoSel), p.x, p.y);
    } else if (seleccionado) {
      confirmarCambios();
    }
  };

  const alTeclear = (uid, e) => {
    if (vistaPrevia) return;
    const pasos = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      eliminar(uid);
    } else if (e.key === 'Enter' || e.key === 'Escape') {
      confirmarCambios();
    } else if (pasos[e.key]) {
      e.preventDefault();
      const [dx, dy] = pasos[e.key];
      setColocados((cs) => cs.map((c) => (c.uid === uid ? { ...c, x: limitar(c.x + dx), y: limitar(c.y + dy) } : c)));
    }
  };

  const volver = () => (colocados.length ? setModal('volver') : onVolver());

  // US4.1: terminar abre la vista previa final (solo si hay adornos).
  const terminar = () => {
    if (colocados.length === 0) {
      setAviso('Coloca al menos un adorno antes de terminar');
      return;
    }
    setSeleccionado(null);
    setCatalogoSel(null);
    setAviso(null);
    setVistaPrevia(true);
  };

  // Compartir por enlace (también mientras se edita).
  const compartirEnlace = () => {
    if (colocados.length === 0) {
      setAviso('Coloca al menos un adorno para compartir');
      return;
    }
    setSeleccionado(null);
    setModal('compartir');
  };

  const seguirEditando = () => {
    setModal(null);
    setVistaPrevia(false);
  };

  // US4.2 + US4.3: genera el PNG del escenario y lo guarda en "Mis diseños".
  const guardarImagen = async () => {
    if (guardandoRef.current) return;
    if (colocadosRef.current.length === 0) {
      setModal(null);
      setAviso('No hay adornos que guardar');
      return;
    }
    guardandoRef.current = true;
    setGuardando(true);
    try {
      // Oculta cualquier control de edición antes de capturar.
      setSeleccionado(null);
      setMoviendo(null);
      setAviso(null);
      pendulos.current.forEach((p) => p.detener()); // adornos quietos en la foto
      await siguienteCuadro();
      const imagen = await capturarEscenario(escenarioRef.current);
      await guardarDiseno({ espacio: espacioId, imagen, adornos: colocadosRef.current });
      setImagenUrl(URL.createObjectURL(imagen));
      setModal('exito');
    } catch (error) {
      console.warn('No se pudo guardar la imagen:', error);
      setModal(null);
      setAviso('No se pudo generar la imagen. Intenta de nuevo.');
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  };

  const adornoCatalogo = catalogoSel && buscarAdorno(espacioId, catalogoSel);

  return (
    <div className={`decorar${vistaPrevia ? ' decorar--previa' : ''}`}>
      <header className="barra">
        {vistaPrevia ? (
          <button type="button" className="barra__volver" onClick={seguirEditando} aria-label="Regresar a editar" title="Regresar a editar">
            <Icono nombre="atras" tamano={24} />
          </button>
        ) : (
          <button type="button" className="barra__volver" onClick={volver} aria-label="Volver a elegir espacio" title="Volver a elegir espacio">
            <Icono nombre="atras" tamano={24} />
          </button>
        )}
        <h1 className="barra__titulo">
          {vistaPrevia ? 'Vista previa final' : 'Decorando'}: {espacio.titulo}
        </h1>
        <span className="pildora" data-contador>
          Adornos: {colocados.length}/{MAX_ADORNOS}
        </span>
        {vistaPrevia ? (
          // Los dos caminos de la vista previa, siempre visibles en la barra (sin desplazarse).
          <div className="acciones-previa barra__derecha" role="group" aria-label="Acciones de la vista previa">
            <button type="button" className="boton boton--secundario boton--barra" onClick={seguirEditando} disabled={guardando}>
              <Icono nombre="lapiz" /> Seguir editando
            </button>
            <button type="button" className="boton boton--secundario boton--barra" onClick={compartirEnlace} disabled={guardando}>
              <Icono nombre="enlace" /> Compartir
            </button>
            <button type="button" className="boton boton--primario boton--barra" onClick={() => setModal('guardar')} disabled={guardando}>
              <Icono nombre="imagen" /> Guardar imagen
            </button>
          </div>
        ) : (
          <div className="acciones-previa barra__derecha">
            <button type="button" className="boton boton--secundario boton--barra" onClick={compartirEnlace}>
              <Icono nombre="enlace" /> Compartir
            </button>
            <button type="button" className="boton boton--primario boton--barra" onClick={terminar}>
              <Icono nombre="check" /> Terminar
            </button>
          </div>
        )}
      </header>

      <div className="decorar__cuerpo">
        <section className="zona-escenario">
          <div
            ref={escenarioRef}
            className={`escenario${catalogoSel ? ' escenario--colocando' : ''}`}
            data-espacio={espacio.id}
            data-testid="escenario"
            onPointerDown={alPresionarEscenario}
          >
            <Escena espacio={espacio.id} className="escenario__fondo" />

            {colocados.map((c) => {
              const a = buscarAdorno(espacioId, c.adornoId);
              const activo = !vistaPrevia && seleccionado === c.uid;
              return (
                <div
                  key={c.uid}
                  className={`colocado${activo ? ' colocado--activo' : ''}${moviendo === c.uid ? ' colocado--moviendo' : ''}`}
                  style={{ left: `${c.x}%`, top: `${c.y}%` }}
                  onPointerDown={(e) => empezarAMover(c.uid, e)}
                  onKeyDown={(e) => alTeclear(c.uid, e)}
                  onFocus={() => !vistaPrevia && setSeleccionado(c.uid)}
                  tabIndex={vistaPrevia ? -1 : 0}
                  role="button"
                  aria-label={`${a.nombre} colocado`}
                  data-colocado={a.id}
                >
                  <div className="colocado__cuerpo" ref={(el) => registrarCuerpo(c.uid, el)}>
                    <img src={a.imagen} alt="" draggable="false" />
                  </div>
                  {activo && moviendo !== c.uid && (
                    <div className="herramientas" onPointerDown={(e) => e.stopPropagation()}>
                      <button type="button" onPointerDown={(e) => empezarAMover(c.uid, e)} title="Arrastra para mover">
                        <Icono nombre="mover" tamano={16} /> Mover
                      </button>
                      <span className="herramientas__sep" />
                      <button type="button" className="herramientas__eliminar" onClick={() => eliminar(c.uid)}>
                        <Icono nombre="basura" tamano={16} /> Eliminar
                      </button>
                      <span className="herramientas__sep" />
                      <button type="button" className="herramientas__listo" onClick={confirmarCambios}>
                        <Icono nombre="check" tamano={16} /> Listo
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {arrastre?.sobre && (
              <div className="zona-soltar" style={{ left: `${arrastre.x}%`, top: `${arrastre.y}%` }}>
                ¡Suelta aquí!
              </div>
            )}
          </div>

          {!vistaPrevia && (
            <p className="pista-escenario">
              <Icono nombre={adornoCatalogo ? 'destello' : colocados.length ? 'mano' : 'destello'} tamano={16} />{' '}
              {adornoCatalogo
                ? `Arrastra «${adornoCatalogo.nombre}» o toca ${espacio.articulo.split(' ')[0]} ${espacio.nombre.toLowerCase()} para colocarlo`
                : colocados.length
                  ? 'Toca un adorno para moverlo o eliminarlo'
                  : 'Selecciona y arrastra un adorno desde el catálogo'}
            </p>
          )}
        </section>

        {!vistaPrevia && (
          <Catalogo
            espacio={espacio}
            adornos={adornos}
            seleccionadoId={catalogoSel}
            onPointerDownAdorno={alPresionarCatalogo}
          />
        )}
      </div>

      {arrastre && (
        <div className="fantasma" style={{ left: arrastre.cx, top: arrastre.cy }} aria-hidden="true">
          <img
            src={arrastre.adorno.imagen}
            alt=""
            ref={(el) => {
              if (!el) penduloFantasma.current = null;
              else if (!penduloFantasma.current) penduloFantasma.current = crearPendulo(el);
            }}
          />
          <span>{arrastre.adorno.nombre}</span>
        </div>
      )}

      {aviso && (
        <div className="toast" role="status">
          {aviso}
        </div>
      )}

      {/* US4.2: confirmar antes de generar la imagen. */}
      {modal === 'guardar' && (
        <Modal
          titulo="¿Guardar esta imagen en Mis diseños?"
          onCerrar={guardando ? undefined : () => setModal(null)}
          icono={<span className="modal__check"><Icono nombre="imagen" tamano={30} /></span>}
          acciones={
            <>
              <button type="button" className="boton boton--secundario" onClick={() => setModal(null)} disabled={guardando}>
                Cancelar
              </button>
              <button type="button" className="boton boton--primario" onClick={guardarImagen} disabled={guardando} aria-busy={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          Se generará una imagen de tu {nombreLargo} con {plural(colocados.length)}.
        </Modal>
      )}

      {/* US4.3: éxito; la imagen ya quedó en "Mis diseños". */}
      {modal === 'exito' && (
        <Modal
          titulo="¡Imagen generada con éxito!"
          onCerrar={seguirEditando}
          icono={
            imagenUrl ? (
              <img className="modal__miniatura" src={imagenUrl} alt={`Diseño de ${espacio.titulo}`} />
            ) : (
              <span className="modal__check"><Icono nombre="check" tamano={30} grosor={2.5} /></span>
            )
          }
          acciones={
            <>
              <button type="button" className="boton boton--secundario" onClick={seguirEditando}>
                Seguir decorando
              </button>
              <button type="button" className="boton boton--secundario" onClick={() => setModal('compartir')}>
                <Icono nombre="enlace" /> Compartir enlace
              </button>
              <button type="button" className="boton boton--primario" onClick={onVerMisDisenos}>
                Ver en Mis diseños
              </button>
            </>
          }
        >
          Tu {nombreLargo} se guardó en Mis diseños.
        </Modal>
      )}

      {/* US5: compartir el diseño por enlace. */}
      {modal === 'compartir' && (
        <ModalCompartir enlace={enlaceDiseno(espacioId, colocados)} titulo={nombreLargo} onCerrar={() => setModal(imagenUrl ? 'exito' : null)} />
      )}

      {modal === 'volver' && (
        <Modal
          titulo="¿Elegir otro espacio?"
          onCerrar={() => setModal(null)}
          icono={<span className="modal__check modal__check--alerta"><Icono nombre="alerta" tamano={30} grosor={3} /></span>}
          acciones={
            <>
              <button type="button" className="boton boton--secundario" onClick={() => setModal(null)}>
                Seguir editando
              </button>
              <button type="button" className="boton boton--peligro" onClick={onVolver}>
                Sí, cambiar espacio
              </button>
            </>
          }
        >
          Se quitarán los {plural(colocados.length)} que colocaste en {espacio.articulo}.
        </Modal>
      )}
    </div>
  );
}
