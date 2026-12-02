import { useEffect, useState } from 'react';
import { buscarEspacio } from '../data/espacios.js';
import { listarDisenos } from '../servicios/misDisenos.js';
import { enlaceDiseno } from '../servicios/compartir.js';
import ModalCompartir from './ModalCompartir.jsx';
import Icono from './Iconos.jsx';

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

// US4 – Galería de diseños guardados en IndexedDB.
export default function MisDisenos({ onVolver, textoVolver = 'Volver al inicio' }) {
  const [disenos, setDisenos] = useState(null); // null = cargando
  const [error, setError] = useState(false);
  const [compartir, setCompartir] = useState(null); // diseño cuyo enlace se muestra

  useEffect(() => {
    let vigente = true;
    let urls = [];
    listarDisenos()
      .then((lista) => {
        if (!vigente) return;
        urls = lista.map((d) => URL.createObjectURL(d.imagen));
        setDisenos(lista.map((d, i) => ({ ...d, url: urls[i] })));
      })
      .catch((e) => {
        console.warn('No se pudieron leer los diseños:', e);
        if (vigente) setError(true);
      });
    // Libera las URLs al desmontar.
    return () => {
      vigente = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  return (
    <div className="mis-disenos">
      <header className="barra">
        <button type="button" className="barra__volver" onClick={onVolver} aria-label={textoVolver} title={textoVolver}>
          <Icono nombre="atras" tamano={24} />
        </button>
        <h1 className="barra__titulo">Mis diseños</h1>
        {disenos && disenos.length > 0 && (
          <span className="pildora">{disenos.length} guardado{disenos.length === 1 ? '' : 's'}</span>
        )}
      </header>

      <main className="mis-disenos__contenido">
        {error && <p className="mis-disenos__vacio">No se pudieron cargar tus diseños. Recarga la página para intentar de nuevo.</p>}

        {!error && disenos === null && <p className="mis-disenos__vacio">Cargando tus diseños…</p>}

        {disenos?.length === 0 && (
          <div className="mis-disenos__vacio">
            <span aria-hidden="true"><Icono nombre="imagen" tamano={44} grosor={1.5} /></span>
            <strong>Aún no tienes diseños guardados</strong>
            <span>Decora un espacio y pulsa «Terminar» para guardar tu primera imagen.</span>
            <button type="button" className="boton boton--primario" onClick={onVolver}>
              {textoVolver}
            </button>
          </div>
        )}

        {disenos?.length > 0 && (
          <ul className="galeria">
            {disenos.map((d, i) => {
              const espacio = buscarEspacio(d.espacio);
              return (
                <li key={d.id} className="galeria__item" data-diseno={d.id} style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                  <img src={d.url} alt={`Diseño de ${espacio?.titulo ?? d.espacio}`} />
                  <div className="galeria__datos">
                    <strong className="galeria__titulo">
                      {espacio && <Icono nombre={espacio.id} tamano={16} />}
                      {espacio?.titulo ?? d.espacio}
                    </strong>
                    <time dateTime={d.fecha}>{formatoFecha.format(new Date(d.fecha))}</time>
                    {d.adornos?.length > 0 && (
                      <button
                        type="button"
                        className="boton boton--secundario boton--chico"
                        onClick={() => setCompartir(d)}
                        aria-label={`Compartir diseño de ${espacio?.titulo ?? d.espacio}`}
                      >
                        <Icono nombre="enlace" tamano={16} /> Compartir
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {compartir && (
        <ModalCompartir
          enlace={enlaceDiseno(compartir.espacio, compartir.adornos)}
          titulo={buscarEspacio(compartir.espacio)?.articulo.split(' ').slice(1).join(' ') ?? 'diseño'}
          onCerrar={() => setCompartir(null)}
        />
      )}
    </div>
  );
}
