import { crearServidorHttp } from './servidor-http.ts';
import { cargarDatosRumbo } from '../datos.ts';
import { crearServicioRumbo } from './servicio.ts';
import { cargarEntorno, leerEntornoIa, leerPuerto, resumenEntornoIa } from './entorno.ts';
import { crearProveedorIA } from './ia.ts';
import { precalentarAgente } from './adk.ts';

// `.env` se carga antes de leer cualquier variable; si no existe, todo sigue
// funcionando con la plantilla local (modo mock).
const archivoCargado = cargarEntorno();
const entornoIA = leerEntornoIa();
const puerto = leerPuerto();

const servicio = crearServicioRumbo({
  datos: cargarDatosRumbo(),
  proveedorIA: crearProveedorIA(entornoIA),
});

// El agente de Google se calienta en paralelo: no bloquea el arranque.
void precalentarAgente(entornoIA);

crearServidorHttp(servicio).listen(puerto, () => {
  const origen = archivoCargado ? '.env' : 'entorno del proceso';
  console.log(
    `API Rumbo escuchando en http://localhost:${puerto} (IA=${resumenEntornoIa(entornoIA)} · ${origen}).`,
  );
});
