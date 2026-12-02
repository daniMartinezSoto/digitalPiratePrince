import { inject, Injectable } from '@angular/core';
import type { Dados } from '../../core/dados/dados';
import type { Estado } from '../../core/estado/estado';
import { ponerTrampaOculta, quitarTrampaOculta } from '../../core/dados/trampa-oculta';
import { ponerMapasCerca, quitarMapasCerca } from '../../core/mapa/trampa-mapas-cerca';
import { conSusEventos } from '../../core/eventos/con-sus-eventos';
import { hayEventoEnCurso, vistaDelEvento } from '../../core/eventos/motor';
import { JuegoStore } from '../../store/juego.store';
import { nombresDeSeguidores } from '../textos/lineas-del-registro';
import { describirCambio, type NombresDeSeguidores } from '../textos/textos';
import { Registro } from './registro';
import { ResultadoEnVentana } from './resultado-en-ventana';
import { TrampasDeEventos } from './trampas-de-eventos';

// JUGAR (pantalla de pruebas): lo que hace cada botón que cambia la partida. Pide la regla al store
// (store.ejecutar) y apunta en el registro lo que ha pasado. Si la regla da error, lo apunta como
// ERROR y la partida se queda como estaba. Así ningún componente repite esta parte.
//
// Sprint 10: es también LA PUERTA DE LOS EVENTOS de la pantalla. Si la regla devuelve "eventos",
// en el mismo paso se meten en la pila del motor (conSusEventos): los programados abren la ventana
// de eventos y los que aún no existen se apuntan como "pendiente", como antes.
//
// 26-nov: "ventana" = además, enseñar lo que ha pasado en la ventana de resultado (las mismas líneas
// que el registro). "cuando" decide si merece ventana (comer y dormir: solo si pasa algo).
export interface VentanaDelResultado<R> {
  id: string;
  titulo: string;
  cuando?: (resultado: R) => boolean;
  // true = la ventana no se va sola: lleva "Continuar" (el amanecer, 27-nov).
  continuar?: boolean;
}

@Injectable({ providedIn: 'root' })
export class Jugar {
  private readonly store = inject(JuegoStore);
  private readonly registro = inject(Registro);
  private readonly resultados = inject(ResultadoEnVentana);
  private readonly trampas = inject(TrampasDeEventos);

  hacer<R extends { estado: Estado }>(
    regla: (estado: Estado, dados: Dados) => R,
    lineas: (resultado: R, nombres: NombresDeSeguidores) => string[],
    ventana?: VentanaDelResultado<R>,
  ): R | null {
    // Un botón nuevo cierra el resultado anterior, si seguía abierto.
    this.resultados.cerrar();
    const antes = this.store.estado();
    const dia = antes?.mundo.dia ?? 0;
    const habiaEvento = !!antes && hayEventoEnCurso(antes);
    // Trampa de prueba (29-nov): si hay un número fijado, lo usa la primera tirada OCULTA que salga
    // con este botón (qué barco aparece, la resaca...). Si se usa, la trampa se borra.
    const trampa = this.trampas.proximaTirada();
    const cerca = this.trampas.mapasCerca();
    let trampaUsada = false;
    try {
      const resultado = this.store.ejecutar((estado, dados) => {
        if (trampa !== null) ponerTrampaOculta(dados, trampa);
        if (cerca) ponerMapasCerca(dados);
        try {
          const r = regla(estado, dados);
          return tieneEventos(r) ? conSusEventos(r, dados) : r;
        } finally {
          trampaUsada = quitarTrampaOculta(dados);
          quitarMapasCerca(dados);
        }
      });
      if (trampaUsada) this.trampas.proximaTirada.set(null);
      const nombres = nombresDeSeguidores(antes, resultado.estado);
      // En el registro, como "pendiente" solo salen los eventos que de verdad no están programados.
      const paraLineas = tieneEventos(resultado) && 'pendientes' in resultado ? { ...resultado, eventos: resultado.pendientes } : resultado;
      const apuntadas = [...lineas(paraLineas as R, nombres), ...lineasDelEventoNuevo(resultado, habiaEvento, nombres)];
      this.registro.apuntar(dia, apuntadas);
      if (ventana && (ventana.cuando?.(resultado) ?? true)) {
        this.resultados.ensenar({ id: ventana.id, titulo: ventana.titulo, lineas: apuntadas.map(l => l.trim()), ...(ventana.continuar ? { continuar: true } : {}) });
      }
      return resultado;
    } catch (error) {
      this.registro.apuntar(dia, [`ERROR: ${error instanceof Error ? error.message : String(error)}`]);
      return null;
    }
  }
}

function tieneEventos<R extends { estado: Estado }>(r: R): r is R & { eventos: string[] } {
  return Array.isArray((r as { eventos?: unknown }).eventos);
}

/** Si con este botón ha empezado un evento: "Evento: Deseo" y lo que ya ha cambiado al empezar. */
function lineasDelEventoNuevo(resultado: { estado: Estado }, habiaEvento: boolean, nombres: NombresDeSeguidores): string[] {
  if (habiaEvento || !hayEventoEnCurso(resultado.estado)) return [];
  const vista = vistaDelEvento(resultado.estado);
  const cambios = (resultado as { cambiosDeEventos?: Parameters<typeof describirCambio>[0][] }).cambiosDeEventos ?? [];
  return [`  Evento: ${vista?.titulo ?? '?'}`, ...cambios.map(c => '    ' + describirCambio(c, nombres))];
}
