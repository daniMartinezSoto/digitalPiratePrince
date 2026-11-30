import { Component, computed, inject } from '@angular/core';
import { opcionesDeApuesta, type Apuesta } from '../../../core/guarida/apuestas';
import { aceptarLaPartida, apostarALosDados, levantarseDeLaMesa, repetirTuDado, type ResultadoPartidaDeDados } from '../../../core/guarida/dados';
import { JuegoStore } from '../../../store/juego.store';
import { MesaDeTiradas } from '../../servicios/mesa-de-tiradas';
import { Jugar } from '../../servicios/jugar';
import { lineasDeApuesta, lineasSimples } from '../../textos/lineas-del-registro';
import { textoDeApuesta } from '../../textos/textos';

// SENTADO A LA MESA DE DADOS (pantalla de pruebas): se apuesta tantas veces como se quiera hasta
// levantarse de la mesa.
@Component({
  selector: 'app-mesa-de-dados',
  templateUrl: './mesa-de-dados.html',
  styleUrl: './mesa-de-dados.css',
})
export class MesaDeDados {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);
  private readonly tiradas = inject(MesaDeTiradas);

  protected readonly apuestas = computed(() => {
    const estado = this.store.estado();
    return estado?.mundo.accionEnCurso?.tipo === 'dados'
      ? opcionesDeApuesta(estado).map(b => ({ ...b, texto: textoDeApuesta(b.apuesta, b.cantidad) }))
      : null;
  });

  /** La mesa: las repeticiones que le quedan (kit de tahúr) y la partida a medias, si la hay. */
  protected readonly mesa = computed(() => {
    const accion = this.store.estado()?.mundo.accionEnCurso;
    return accion?.tipo === 'dados' ? accion : null;
  });

  protected apostar(apuesta: Apuesta): void {
    this.ensenar(this.jugar.hacer((e, d) => apostarALosDados(e, apuesta, d), lineasDeApuesta, { id: 'jugar_a_los_dados', titulo: 'Dados' }));
  }

  /** Kit de tahúr: repite tu dado. */
  protected repetir(): void {
    this.ensenar(this.jugar.hacer((e, d) => repetirTuDado(e, d), lineasDeApuesta, { id: 'jugar_a_los_dados', titulo: 'Dados' }));
  }

  /** Kit de tahúr: no repites; pagas lo apostado. */
  protected aceptar(): void {
    this.jugar.hacer((e, d) => aceptarLaPartida(e, d), lineasDeApuesta);
  }

  /**
   * Los dos dados encima del mapa (30-nov): el tuyo dorado y el del rival rojo, sin suma. Si hubo empates,
   * se ve la última tirada, la que decide (los empates quedan en el registro).
   */
  private ensenar(resultado: ResultadoPartidaDeDados | null): void {
    const ultima = resultado?.tiradas.at(-1);
    if (ultima) this.tiradas.ensenar({ dados: [ultima.tuyo, ultima.suyo], modificador: 0, total: 0 }, { colores: ['dorado', 'rojo'], sinTotal: true });
  }

  protected levantarse(): void {
    this.jugar.hacer((e, d) => levantarseDeLaMesa(e, d), (r, n) => lineasSimples('Te levantas de la mesa', r, n));
  }
}
