import { Injectable, signal } from '@angular/core';

// MOVIMIENTO EN EL MAPA (27-nov, nota del autor): los eventos salen DESPUÉS de que el personaje o el
// barco acaben de moverse; si no, la ventana tapa el movimiento y queda cortado.
//   - Navegar llama a empieza() justo después de viajar, embarcar o desembarcar, si la posición ha cambiado.
//   - El mapa llama a termina() cuando el barco y el monigote se quedan quietos (o enseguida, si no hay
//     nada que animar).
//   - Mientras enMarcha() es true, la pantalla de la partida no enseña la ventana de eventos.
// Por si el mapa no llega a avisar (sin WebGL, pestaña en segundo plano...), se suelta solo a los pocos segundos.
const ESPERA_MAXIMA_MS = 5000;

@Injectable({ providedIn: 'root' })
export class MovimientoEnElMapa {
  private readonly _enMarcha = signal(false);
  readonly enMarcha = this._enMarcha.asReadonly();
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  empieza(): void {
    this.quitarTemporizador();
    this._enMarcha.set(true);
    this.temporizador = setTimeout(() => this.termina(), ESPERA_MAXIMA_MS);
  }

  termina(): void {
    this.quitarTemporizador();
    this._enMarcha.set(false);
  }

  private quitarTemporizador(): void {
    if (this.temporizador !== null) clearTimeout(this.temporizador);
    this.temporizador = null;
  }
}
