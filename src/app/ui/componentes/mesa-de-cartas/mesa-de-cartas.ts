import { Component, computed, inject } from '@angular/core';
import type { EleccionMayorOMenor } from '../../../core/estado/mundo';
import { opcionesDeApuesta, type Apuesta } from '../../../core/guarida/apuestas';
import {
  apostarALasCartas,
  elegirMayorOMenor,
  fijarProximaCartaDeLaMesa,
  levantarseDeLasCartas,
  plantarseALasCartas,
} from '../../../core/guarida/cartas';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { lineasDeCartas, lineasSimples } from '../../textos/lineas-del-registro';
import { nombreDeCarta } from '../../textos/textos';
import { TapeteDeCartas } from '../tapete-de-cartas/tapete-de-cartas';

// SENTADO A LA MESA DE CARTAS DE LA GUARIDA: Mayor o menor (30-nov). El dibujo, en el tapete; aquí, las
// reglas de la guarida (la acción del día: se levanta y toca comer).
@Component({
  selector: 'app-mesa-de-cartas',
  imports: [TapeteDeCartas],
  templateUrl: './mesa-de-cartas.html',
})
export class MesaDeCartas {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);

  protected readonly mesa = computed(() => {
    const accion = this.store.estado()?.mundo.accionEnCurso;
    return accion?.tipo === 'cartas' ? accion : null;
  });

  protected readonly apuestas = computed(() => {
    const estado = this.store.estado();
    return estado && this.mesa() ? opcionesDeApuesta(estado) : [];
  });

  protected apostar(apuesta: Apuesta): void {
    this.jugar.hacer((e, d) => apostarALasCartas(e, apuesta, d), lineasDeCartas);
  }

  protected elegir(eleccion: EleccionMayorOMenor): void {
    this.jugar.hacer((e, d) => elegirMayorOMenor(e, eleccion, d), lineasDeCartas);
  }

  protected plantarse(): void {
    this.jugar.hacer((e, d) => plantarseALasCartas(e, d), lineasDeCartas);
  }

  protected levantarse(): void {
    this.jugar.hacer((e, d) => levantarseDeLasCartas(e, d), (r, n) => lineasSimples('Te levantas de la mesa de cartas', r, n));
  }

  protected fijar(carta: string): void {
    this.jugar.hacer(e => ({ ...fijarProximaCartaDeLaMesa(e, carta), cambios: [] }), (r, n) => lineasSimples(`Trampa: la próxima carta será el ${nombreDeCarta(carta)}`, r, n));
  }
}
