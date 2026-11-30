import { Component, computed, inject, input, output, signal } from '@angular/core';
import { calcularModificador } from '../../../core/modificadores/calcular-modificador';
import { JuegoStore } from '../../../store/juego.store';
import { CARTAS, valorDeCarta } from '../../../core/cartas/baraja';
import { ACIERTOS_MAXIMOS, gananciaAlPlantarse } from '../../../core/cartas/mayor-o-menor';
import type { EleccionMayorOMenor, MesaDeCartas } from '../../../core/estado/mundo';
import type { Apuesta, BotonApuesta } from '../../../core/guarida/apuestas';
import { DORSO_DE_CARTA, imagenDeCarta, nombreDeCarta, textoDeApuesta } from '../../textos/textos';

// EL TAPETE DE MAYOR O MENOR (30-nov): solo pinta la mesa y avisa de lo que pulsa el jugador. Lo usan la
// mesa de cartas de la guarida y la taberna clandestina, cada una con sus reglas (core/guarida/cartas.ts y
// core/eventos/local-taberna.ts). Abajo, la trampa de la pantalla de pruebas: fijar la próxima carta.
@Component({
  selector: 'app-tapete-de-cartas',
  templateUrl: './tapete-de-cartas.html',
  styleUrl: './tapete-de-cartas.css',
})
export class TapeteDeCartas {
  readonly mesa = input.required<MesaDeCartas>();
  readonly apuestas = input.required<BotonApuesta[]>();
  readonly textoLevantarse = input('Levantarse de la mesa');

  readonly apostar = output<Apuesta>();
  readonly elegir = output<EleccionMayorOMenor>();
  readonly plantarse = output<void>();
  readonly levantarse = output<void>();
  readonly fijarCarta = output<string>();

  protected readonly dorso = DORSO_DE_CARTA;
  protected readonly maximo = ACIERTOS_MAXIMOS;
  protected readonly imagen = imagenDeCarta;
  protected readonly nombre = nombreDeCarta;

  private readonly store = inject(JuegoStore);
  /** Lleva el kit de tahúr (baraja marcada): una carta igual cuenta como acierto. */
  protected readonly barajaMarcada = computed(() => {
    const estado = this.store.estado();
    return !!estado && calcularModificador(estado.jugador, 'mayor_o_menor') > 0;
  });
  protected readonly valor = valorDeCarta;

  protected readonly botones = computed(() => this.apuestas().map(b => ({ ...b, texto: textoDeApuesta(b.apuesta, b.cantidad) })));
  /** Lo que cobraría ahora si se planta (0 = aún no puede). */
  protected readonly cobraria = computed(() => {
    const mano = this.mesa().mano;
    return mano ? gananciaAlPlantarse(mano.apostado, mano.aciertos) : 0;
  });

  // Trampa de la pantalla de pruebas.
  protected readonly cartas = CARTAS.map(c => ({ id: c, nombre: nombreDeCarta(c) }));
  protected readonly cartaATrucar = signal(CARTAS[0]);
}
