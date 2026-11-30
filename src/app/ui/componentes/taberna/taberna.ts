import { Component, computed, inject, signal } from '@angular/core';
import type { Dados } from '../../../core/dados/dados';
import type { Estado } from '../../../core/estado/estado';
import type { EleccionMayorOMenor } from '../../../core/estado/mundo';
import type { ActividadDeTaberna } from '../../../core/estado/pila-eventos';
import {
  apostarEnLaTaberna,
  contratarEnLaTaberna,
  elegirEnLaTaberna,
  fijarProximaCartaEnLaTaberna,
  hacerEnLaTaberna,
  levantarseEnLaTaberna,
  plantarseEnLaTaberna,
  rechazarEnLaTaberna,
  salirDeLaTaberna,
} from '../../../core/eventos/local-taberna';
import { vistaDelEvento, type ResultadoMotor } from '../../../core/eventos/motor';
import type { Apuesta } from '../../../core/guarida/apuestas';
import { seguidoresDespedibles } from '../../../core/seguidores/consultas';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { MesaDeTiradas } from '../../servicios/mesa-de-tiradas';
import { lecturasDeLaVista, lineasDeEvento, NOMBRE_DE_ACTIVIDAD_DE_TABERNA, TEXTO_DE_MOTIVO_EN_LA_TABERNA } from '../../textos/textos-de-eventos';
import { nombreDeCarta, nombreDeTipoDeSeguidor, textoDeApuesta } from '../../textos/textos';
import { TapeteDeCartas } from '../tapete-de-cartas/tapete-de-cartas';

// DENTRO DE LA TABERNA CLANDESTINA (E081, 30-nov). Sale en la ventana del evento (la taberna es un paso de
// evento: "local": "taberna"). Elige 2 de 5; la mesa de cartas y el seguidor que se ofrece mandan hasta
// acabarlos; "Salir de la taberna" termina el evento. Las reglas, en core/eventos/local-taberna.ts.
@Component({
  selector: 'app-taberna',
  imports: [TapeteDeCartas],
  templateUrl: './taberna.html',
  styleUrl: './taberna.css',
})
export class Taberna {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);
  private readonly mesa = inject(MesaDeTiradas);

  protected readonly local = computed(() => {
    const estado = this.store.estado();
    const local = estado ? vistaDelEvento(estado)?.local : undefined;
    return local?.tipo === 'taberna' ? local : null;
  });
  protected readonly despedibles = computed(() => {
    const estado = this.store.estado();
    return estado ? seguidoresDespedibles(estado.jugador) : [];
  });

  /** Ha pulsado "Echar un pulso": salen los botones de apuesta. */
  protected readonly eligiendoApuestaDelPulso = signal(false);

  protected readonly nombreDeActividad = NOMBRE_DE_ACTIVIDAD_DE_TABERNA;
  protected readonly textoDeMotivo = TEXTO_DE_MOTIVO_EN_LA_TABERNA;
  protected readonly textoDeApuesta = textoDeApuesta;
  protected readonly nombreDeTipo = nombreDeTipoDeSeguidor;

  protected hacer(actividad: ActividadDeTaberna): void {
    if (actividad === 'pulso') {
      this.eligiendoApuestaDelPulso.set(true);
      return;
    }
    this.boton(this.nombreDeActividad[actividad], (e, d) => hacerEnLaTaberna(e, actividad, d), actividad === 'contratar' || actividad === 'informacion');
  }

  protected pulso(apuesta: Apuesta): void {
    this.eligiendoApuestaDelPulso.set(false);
    this.boton('Echas un pulso', (e, d) => hacerEnLaTaberna(e, 'pulso', d, apuesta), true);
  }

  protected apostar(apuesta: Apuesta): void {
    this.boton('Apuestas a las cartas', (e, d) => apostarEnLaTaberna(e, apuesta, d));
  }

  protected elegir(eleccion: EleccionMayorOMenor): void {
    this.boton(`Dices «${eleccion}»`, (e, d) => elegirEnLaTaberna(e, eleccion, d));
  }

  protected plantarse(): void {
    this.boton('Te plantas', (e, d) => plantarseEnLaTaberna(e, d));
  }

  protected levantarse(): void {
    this.boton('Te levantas de la mesa', (e, d) => levantarseEnLaTaberna(e, d));
  }

  protected fijarCarta(carta: string): void {
    this.boton(`Trampa: la próxima carta será el ${nombreDeCarta(carta)}`, (e, d) => fijarProximaCartaEnLaTaberna(e, carta, d));
  }

  protected contratar(despedir?: string): void {
    this.boton('Lo contratas', (e, d) => contratarEnLaTaberna(e, d, despedir));
  }

  protected rechazar(): void {
    this.boton('Le dices que no', (e, d) => rechazarEnLaTaberna(e, d));
  }

  protected salir(): void {
    this.eligiendoApuestaDelPulso.set(false);
    this.boton('Sales de la taberna', (e, d) => salirDeLaTaberna(e, d));
  }

  /** Pulsa un botón del motor y lo apunta; si ha habido dados (pulso, contratar, información), los enseña. */
  private boton(titulo: string, regla: (estado: Estado, dados: Dados) => ResultadoMotor, conDados = false): void {
    const r = this.jugar.hacer(regla, (resultado, nombres) =>
      lineasDeEvento(`Taberna clandestina: ${titulo}`, lecturasDeLaVista(vistaDelEvento(resultado.estado)), resultado.pendientes, nombres),
    );
    if (!r || !conDados) return;
    const lectura = lecturasDeLaVista(vistaDelEvento(r.estado)).find(l => l.tirada || l.chequeo);
    if (lectura?.tirada) this.mesa.ensenar(lectura.tirada);
    else if (lectura?.chequeo) this.mesa.ensenar({ dados: [lectura.chequeo.dado], modificador: lectura.chequeo.modificador, total: lectura.chequeo.total });
  }
}
