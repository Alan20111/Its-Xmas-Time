import { useState } from 'react';
import SeleccionEspacio from './components/SeleccionEspacio.jsx';
import Escenario from './components/Escenario.jsx';
import MisDisenos from './components/MisDisenos.jsx';
import DisenoCompartido from './components/DisenoCompartido.jsx';
import { leerDisenoDeUrl } from './servicios/compartir.js';

export default function App() {
  // null = pantalla de selección; 'arbol' | 'chimenea' | 'casa' = escenario cargado.
  const [espacio, setEspacio] = useState(null);
  const [verMisDisenos, setVerMisDisenos] = useState(false);
  // US5: diseño abierto desde un enlace compartido (?d=…). undefined = no se abrió un enlace.
  const [compartido, setCompartido] = useState(() => leerDisenoDeUrl());

  if (compartido !== undefined) {
    return (
      <DisenoCompartido
        diseno={compartido}
        onCrearMio={() => {
          window.history.replaceState(null, '', '/');
          setCompartido(undefined);
        }}
      />
    );
  }

  return (
    <>
      {/* El escenario se queda montado (oculto) mientras se ve "Mis diseños": no se pierde el diseño. */}
      {espacio && (
        <div className="pantalla" hidden={verMisDisenos}>
          <Escenario
            key={espacio}
            espacioId={espacio}
            onVolver={() => setEspacio(null)}
            onVerMisDisenos={() => setVerMisDisenos(true)}
          />
        </div>
      )}

      {!espacio && !verMisDisenos && (
        <SeleccionEspacio onConfirmar={setEspacio} onVerMisDisenos={() => setVerMisDisenos(true)} />
      )}

      {verMisDisenos && (
        <MisDisenos
          onVolver={() => setVerMisDisenos(false)}
          textoVolver={espacio ? 'Volver al escenario' : 'Volver al inicio'}
        />
      )}
    </>
  );
}
