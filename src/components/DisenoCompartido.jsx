import { useRef, useState } from 'react';
import { buscarEspacio } from '../data/espacios.js';
import { buscarAdorno } from '../data/adornos.js';
import { capturarEscenario } from '../servicios/capturarImagen.js';
import { Escena } from './Ilustraciones.jsx';
import ModalCompartir from './ModalCompartir.jsx';
import { enlaceDiseno } from '../servicios/compartir.js';
import Icono from './Iconos.jsx';

// Pantalla que ve quien abre un enlace compartido (?d=…): el diseño de solo lectura.
export default function DisenoCompartido({ diseno, onCrearMio }) {
  const escenarioRef = useRef(null);
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState(false);
  const [compartiendo, setCompartiendo] = useState(false);

  if (!diseno) {
    return (
      <div className="mis-disenos">
        <header className="barra">
          <h1 className="barra__titulo">Diseño compartido</h1>
        </header>
        <main className="mis-disenos__contenido">
          <div className="mis-disenos__vacio">
            <span aria-hidden="true"><Icono nombre="enlace" tamano={44} grosor={1.5} /></span>
            <strong>Este enlace no es válido</strong>
            <span>Puede que se haya copiado incompleto. Pide que te lo vuelvan a enviar.</span>
            <button type="button" className="boton boton--primario" onClick={onCrearMio}>
              Crear mi propio diseño
            </button>
          </div>
        </main>
      </div>
    );
  }

  const espacio = buscarEspacio(diseno.espacio);

  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    setError(false);
    try {
      const imagen = await capturarEscenario(escenarioRef.current);
      const url = URL.createObjectURL(imagen);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xmas-${espacio.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      console.warn('No se pudo descargar la imagen:', e);
      setError(true);
    } finally {
      setDescargando(false);
    }
  };

  return (
    <div className="decorar decorar--previa">
      <header className="barra">
        <h1 className="barra__titulo">
          Diseño compartido: {espacio.titulo}
        </h1>
        <span className="pildora">Adornos: {diseno.adornos.length}</span>
        <div className="acciones-previa barra__derecha">
          <button type="button" className="boton boton--secundario boton--barra" onClick={() => setCompartiendo(true)}>
            <Icono nombre="enlace" /> Compartir
          </button>
          <button type="button" className="boton boton--secundario boton--barra" onClick={descargar} disabled={descargando}>
            <Icono nombre="descargar" /> {descargando ? 'Descargando…' : 'Descargar imagen'}
          </button>
          <button type="button" className="boton boton--primario boton--barra" onClick={onCrearMio}>
            <Icono nombre="arbol" /> Crear mi propio diseño
          </button>
        </div>
      </header>
      <div className="decorar__cuerpo">
        <section className="zona-escenario">
          <div ref={escenarioRef} className="escenario" data-espacio={espacio.id} data-testid="escenario-compartido">
            <Escena espacio={espacio.id} className="escenario__fondo" />
            {diseno.adornos.map((c, i) => {
              const a = buscarAdorno(espacio.id, c.adornoId);
              return (
                <div key={i} className="colocado" style={{ left: `${c.x}%`, top: `${c.y}%` }} data-colocado={a.id}>
                  <div className="colocado__cuerpo colocado__cuerpo--cae" style={{ animationDelay: `${150 + i * 110}ms` }}>
                    <img src={a.imagen} alt={a.nombre} draggable="false" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {compartiendo && (
        <ModalCompartir
          enlace={enlaceDiseno(espacio.id, diseno.adornos)}
          titulo={espacio.articulo.split(' ').slice(1).join(' ')}
          onCerrar={() => setCompartiendo(false)}
        />
      )}
      {error && (
        <div className="toast" role="status">
          No se pudo generar la imagen. Intenta de nuevo.
        </div>
      )}
    </div>
  );
}
