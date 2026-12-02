import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Icono from './Iconos.jsx';

// Muestra el enlace del diseño con "Copiar enlace" y, si el dispositivo lo permite,
// el menú nativo de compartir (WhatsApp, Mensajes, correo… en iPad y celulares).
export default function ModalCompartir({ enlace, titulo, onCerrar }) {
  const [copiado, setCopiado] = useState(false);
  const campoRef = useRef(null);
  const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
    } catch {
      // Respaldo para navegadores sin portapapeles: selecciona el texto y usa execCommand.
      campoRef.current?.select();
      document.execCommand?.('copy');
    }
    setCopiado(true);
  };

  const compartir = async () => {
    try {
      await navigator.share({ title: "IT'S XMAS TIME!", text: `Mira mi diseño navideño: ${titulo}`, url: enlace });
    } catch {
      // El usuario cerró el menú de compartir: no es un error.
    }
  };

  return (
    <Modal
      titulo="Compartir diseño"
      onCerrar={onCerrar}
      icono={<span className="modal__check"><Icono nombre="enlace" tamano={30} /></span>}
      acciones={
        <>
          <button type="button" className="boton boton--secundario" onClick={onCerrar}>
            Cerrar
          </button>
          {puedeCompartir && (
            <button type="button" className="boton boton--secundario" onClick={compartir}>
              <Icono nombre="compartir" tamano={18} /> Compartir…
            </button>
          )}
          <button type="button" className="boton boton--primario" onClick={copiar}>
            {copiado ? <><Icono nombre="check" tamano={18} /> ¡Enlace copiado!</> : 'Copiar enlace'}
          </button>
        </>
      }
    >
      Quien abra este enlace verá tu {titulo} con sus adornos.
      <input
        ref={campoRef}
        className="enlace-compartir"
        readOnly
        value={enlace}
        aria-label="Enlace del diseño"
        onFocus={(e) => e.target.select()}
      />
    </Modal>
  );
}
