import { Injectable, signal } from '@angular/core';

// TRAMPAS DE EVENTOS (solo la pantalla de pruebas, Sprint 10, paso 6). Recuerda el número que se ha
// fijado para la PRÓXIMA tirada de un evento ("Tirar dados" o "Hacer el chequeo"): la ventana de
// eventos lo usa una vez y lo borra. Es solo de la pantalla: no se guarda en la partida (al recargar
// se olvida), porque las trampas no existirán en el juego.
// 29-nov: también vale para las tiradas OCULTAS (sin botón: qué barco sale en E008...). Eso lo hace
// Jugar.hacer con core/dados/trampa-oculta.ts: la primera tirada oculta del botón la gasta.
@Injectable({ providedIn: 'root' })
export class TrampasDeEventos {
  /**
   * El número fijado para la próxima tirada de un evento (null = ninguno: los dados mandan).
   * 30-nov: puede ser una lista para varias tiradas OCULTAS seguidas del mismo botón: [10, 2] = en
   * "Barco a la vista", un barco pirata (10 en 2d6) y neutral (2 en 1d6).
   */
  readonly proximaTirada = signal<number | number[] | null>(null);

  /** 1-dic: los mapas misteriosos (E024) caen a 2-3 casillas en vez de 3-6, para probar sus destinos sin viajar tanto. */
  readonly mapasCerca = signal(false);

  /** Lo usa la ventana al tirar a la vista: devuelve el número fijado (el primero, si es una lista) y lo borra. */
  gastarProximaTirada(): number | null {
    const fijado = this.proximaTirada();
    this.proximaTirada.set(null);
    return Array.isArray(fijado) ? (fijado[0] ?? null) : fijado;
  }
}
