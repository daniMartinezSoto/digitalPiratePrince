import { Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DadosEnElMapa } from '../../componentes/dados-en-el-mapa/dados-en-el-mapa';
import { MesaDeTiradas } from '../../servicios/mesa-de-tiradas';
import { hojaDePersonaje } from '../../../core/personaje/hoja-de-personaje';
import { JuegoStore, type AvisoDeGuardado } from '../../../store/juego.store';
import { DondeEstas } from '../../componentes/donde-estas/donde-estas';
import { HojaPersonaje } from '../../componentes/hoja-personaje/hoja-personaje';
import { PanelDelDia } from '../../componentes/panel-del-dia/panel-del-dia';
import { RegistroDeLaPartida } from '../../componentes/registro/registro';
import { Trampas } from '../../componentes/trampas/trampas';
import { Combate } from '../../componentes/combate/combate';
import { CombateDePrueba } from '../../componentes/combate-de-prueba/combate-de-prueba';
import { VentanaDeAccion } from '../../componentes/ventana-de-accion/ventana-de-accion';
import { VentanaDeResultado } from '../../componentes/ventana-de-resultado/ventana-de-resultado';
import { Objetos } from '../../componentes/objetos/objetos';
import { NOMBRE_DE_FASE, textoDeFin, textoDeMarca, textoDeMuerte } from '../../textos/textos';
import { progresoDePuertos } from '../../../core/viaje/puertos-principales';
import { famaObjetivoActual } from '../../../core/condiciones/consultas';
import { hayCombate } from '../../../core/combate/hay-combate';
import { vasABordo } from '../../../core/mapa/donde-estas';
import type { Coordenada } from '../../../core/mapa/mapa';
import { casillasMarcadas, mapaActual } from '../../../core/mapa/sitio-actual';
import { veElDestinoDeLosMapas } from '../../../core/mapa/citas';
import { condicionesQueImpidenViajar, destinosDeViaje } from '../../../core/viaje/viajar';
import { casillasDeEmbarque } from '../../../core/viaje/embarcar';
import { MapaDelJuego } from '../../componentes/mapa/mapa';
import { Navegar } from '../../servicios/navegar';
import { MovimientoEnElMapa } from '../../servicios/movimiento-en-el-mapa';
import { VentanaDeEvento } from '../../componentes/ventana-de-evento/ventana-de-evento';
import { VentanaDeCombate } from '../../componentes/ventana-de-combate/ventana-de-combate';
import { hayEventoEnCurso, vistaDelEvento } from '../../../core/eventos/motor';
import type { Estado } from '../../../core/estado/estado';
import type { EstiloDeMapa, PosicionesEnElMapa } from '../../componentes/mapa/pintor-del-mapa';

type Pestana = 'acciones' | 'personaje' | 'registro' | 'pruebas';

const TEXTO_DE_AVISO: Record<AvisoDeGuardado, string> = {
  no_se_pudo_guardar: 'No se ha podido guardar la partida (¿modo incógnito o sin espacio?).',
  partida_no_recuperada: 'No se ha podido recuperar tu partida guardada.',
  cronica_estropeada: 'La crónica estaba estropeada: se ha guardado una copia aparte.',
};

// PANTALLA DE LA PARTIDA (pantalla de pruebas; colocada el 21-nov: barra arriba, mapa a la izquierda y
// panel con pestañas a la derecha, sin scroll general): junta el "¿dónde estás?", el panel del día, el
// registro y la hoja del personaje, más los avisos del guardado y el botón Abandonar (con confirmación). Si la partida ha
// terminado, lo dice y ofrece empezar otra. Todo lo que cambia la partida se pide al store.
@Component({
  selector: 'app-pantalla-partida',
  imports: [HojaPersonaje, DondeEstas, PanelDelDia, RegistroDeLaPartida, Trampas, Combate, CombateDePrueba, VentanaDeAccion, VentanaDeResultado, Objetos, MapaDelJuego, DadosEnElMapa, VentanaDeEvento, VentanaDeCombate],
  host: { '[class.panel-plegado]': 'panelPlegado()' },
  templateUrl: './partida.html',
  styleUrl: './partida.css',
})
export class PantallaPartida {
  private readonly store = inject(JuegoStore);
  private readonly router = inject(Router);
  /** La mesa de tiradas: los dados que caen sobre el mapa y su sonido. */
  protected readonly mesa = inject(MesaDeTiradas);

  protected readonly estado = this.store.estado;
  protected readonly hoja = computed(() => {
    const estado = this.store.estado();
    return estado ? hojaDePersonaje(estado.jugador) : null;
  });
  protected readonly avisos = computed(() => this.store.avisos().map(aviso => TEXTO_DE_AVISO[aviso]));
  protected readonly confirmandoAbandono = signal(false);
  protected readonly nombreDeFase = NOMBRE_DE_FASE;
  protected readonly textoDeFin = textoDeFin;
  protected readonly textoDeMuerte = textoDeMuerte;
  /** "Puertos 1/4": los 4 puertos principales y cuáles se han visitado. */
  protected readonly puertos = computed(() => {
    const estado = this.store.estado();
    return estado ? progresoDePuertos(estado) : null;
  });
  protected readonly famaObjetivo = computed(() => {
    const estado = this.store.estado();
    return estado ? famaObjetivoActual(estado.jugador) : 0;
  });

  // --- El mapa (Sprint 9, paso 8) ---
  private readonly navegar = inject(Navegar);
  /** Mientras el barco o el monigote se mueven, no sale la ventana de eventos. */
  protected readonly movimiento = inject(MovimientoEnElMapa);
  /** El mapa tal como está ahora (con las casillas cambiadas por los eventos). */
  protected readonly mapa = computed(() => {
    const estado = this.store.estado();
    return estado ? mapaActual(estado) : null;
  });
  /** El retrato del personaje (hombre o mujer): decide el dibujo del monigote. */
  protected readonly retrato = computed(() => this.store.estado()?.jugador.retrato ?? 'hombre');
  /**
   * El barco y, si vas a pie, el monigote. Si un evento te mueve (el viento de E009, las velas de E011...),
   * el mapa espera a que se acabe el evento para moverlos: si no, el movimiento queda tapado por la ventana
   * (pedido por el autor el 1-dic). Por eso, mientras hay un evento en marcha antes Y después del cambio, se
   * quedan donde estaban; al terminar el evento, se mueven. (Al viajar no: el evento llega con el viaje.)
   */
  protected readonly posiciones = linkedSignal<Estado | null, PosicionesEnElMapa | null>({
    source: () => this.store.estado(),
    computation: (estado, anterior) => {
      if (!estado) return null;
      const ahora = { barco: estado.mundo.posicionBarco, jugador: vasABordo(estado) ? null : estado.mundo.posicion };
      const seguiaElEvento = !!anterior?.source && hayEventoEnCurso(anterior.source) && hayEventoEnCurso(estado);
      return seguiaElEvento && anterior.value ? anterior.value : ahora;
    },
  });
  /**
   * Las casillas a las que se puede viajar, SOLO después de pulsar "Viajar…" (decidido por el autor el
   * 21-nov) y cuando toca elegir la acción y nada lo impide.
   */
  protected readonly destinos = computed((): Coordenada[] => {
    const estado = this.store.estado();
    // Un evento que pide elegir dirección (E010): las casillas a las que se puede llegar, para pinchar una.
    const vista = estado ? vistaDelEvento(estado) : null;
    if (vista?.modo === 'elegir_direccion') return (vista.direcciones ?? []).map(d => d.destino);
    const sePuede =
      this.navegar.eligiendoViaje() &&
      estado &&
      !estado.mundo.finPartida &&
      estado.mundo.fase === 'accion' &&
      !estado.mundo.accionEnCurso &&
      !hayCombate(estado) &&
      !hayEventoEnCurso(estado) &&
      condicionesQueImpidenViajar(estado).length === 0;
    return sePuede ? destinosDeViaje(estado) : [];
  });
  /** Las casillas donde se puede subir o bajar del barco ahora (en amarillo), mientras no se elige viaje. */
  protected readonly embarques = computed((): Coordenada[] => {
    const estado = this.store.estado();
    return estado && !this.navegar.eligiendoViaje() ? casillasDeEmbarque(estado) : [];
  });
  protected readonly marcasDelMapa = computed(() => {
    const estado = this.store.estado();
    if (!estado) return { bloqueadas: [], ofendidas: [] };
    const { bloqueadas, ofendidas, conDibujo } = casillasMarcadas(estado);
    const veDestino = veElDestinoDeLosMapas(estado);
    return { bloqueadas, ofendidas, conDibujo: conDibujo.map(d => ({ ...d, texto: textoDeMarca(d.condicion, d.evento, veDestino) })) };
  });
  /** El mapa en pergamino o en píxel (de momento se puede cambiar para probar). */
  protected readonly estiloDeMapa = signal<EstiloDeMapa>('pergamino');
  /** Barco 3D o 2D (de momento se puede cambiar para probar). */
  protected readonly tipoDeBarco = signal<'3d' | '2d'>('2d');
  /** La cuadrícula de hexágonos del mapa, encendida o apagada (irá al menú de opciones). */
  protected readonly cuadricula = signal(false);

  // --- Las pestañas del panel de la derecha ---
  protected readonly pestanas: { id: Pestana; nombre: string }[] = [
    { id: 'acciones', nombre: 'Acciones' },
    { id: 'personaje', nombre: 'Personaje' },
    { id: 'registro', nombre: 'Registro' },
    { id: 'pruebas', nombre: 'Pruebas' },
  ];
  protected readonly pestana = signal<Pestana>('acciones');
  /** El panel de la derecha plegado: el mapa ocupa todo el ancho (pedido por el autor el 22-nov). */
  protected readonly panelPlegado = signal(false);
  /** ¿Hay un evento en marcha? (Entonces la ventana de eventos manda y lo demás espera.) */
  protected readonly hayEvento = computed(() => {
    const estado = this.store.estado();
    return !!estado && hayEventoEnCurso(estado);
  });
  private readonly hayCombateAhora = computed(() => {
    const estado = this.store.estado();
    return !!estado && hayCombate(estado);
  });

  constructor() {
    // Al empezar un combate (o al terminar la partida) se vuelve a Acciones.
    effect(() => {
      const estado = this.store.estado();
      if (this.hayCombateAhora() || estado?.mundo.finPartida) {
        this.pestana.set('acciones');
        // El panel se despliega solo para el combate naval y el final, que se ven en él. El combate
        // normal se juega en la ventana del mapa (Sprint 11): el panel se queda como esté.
        if (estado?.mundo.combateNaval || estado?.mundo.finPartida) this.panelPlegado.set(false);
      }
    });
  }

  protected viajarA(casilla: Coordenada): void {
    // Si un evento pide elegir dirección (E010), la casilla pinchada es esa elección, no un viaje.
    if (this.navegar.elegirDireccionPorCasilla(casilla)) return;
    this.navegar.viajar(casilla);
  }

  protected embarcarODesembarcar(casilla: Coordenada): void {
    this.navegar.embarcarODesembarcar(casilla);
  }

  protected abandonar(): void {
    this.store.abandonar();
    this.confirmandoAbandono.set(false);
  }

  protected nuevaPartida(): void {
    void this.router.navigate(['/nueva-partida']);
  }

  protected descartarAvisos(): void {
    this.store.descartarAvisos();
  }

  /** Las condiciones de la barra: todas menos las que solo llevan otras dentro (el amuleto: salen sus partes). */
  protected condicionesDeLaBarra<C extends { tienePartes: boolean }>(condiciones: C[]): C[] {
    return condiciones.filter(c => !c.tienePartes);
  }

  /** Una entrada por cada vez que se lleva la condición (las acumulables: dos barcos derrotados, dos iconos). */
  protected vecesDe(c: { veces?: number }): number[] {
    return Array.from({ length: c.veces ?? 1 }, (_, i) => i);
  }

  /** Lo que sale al pasar el ratón: "Hedor nauseabundo: No puedes tener más seguidores (Amuleto maldito)". */
  protected tituloDeCondicion(c: { nombre: string; descripcion: string; dentroDe?: string; veces?: number }): string {
    return `${c.nombre}${c.veces ? ` ×${c.veces}` : ''}: ${c.descripcion}${c.dentroDe ? ` (${c.dentroDe})` : ''}`;
  }
}
