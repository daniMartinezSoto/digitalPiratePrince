import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import type { Coordenada, Mapa } from '../../../core/mapa/mapa';
import type { Retrato } from '../../../core/personaje/retrato';
import { MONIGOTE_PIXEL } from './dibujos-pixel';
import {
  pintarMapa,
  type ControlDelMapa,
  type DibujoDelMonigote,
  type EstiloDeMapa,
  type InfoDeCasilla,
  type MarcasDelMapa,
  type PosicionesEnElMapa,
  type TipoDeBarco,
} from './pintor-del-mapa';

// EL MAPA (Sprint 9): pinta un mapa del juego como el HTML de referencia (docs/ContextoMapa/):
// pergamino, agua animada, iconos, nombres de los puertos y el barco. Solo pinta: no conoce las
// reglas ni cambia la partida. El dibujo en sí está en pintor-del-mapa.ts.
//   modo:           'prueba' (el barco navega libre al tocar el mar) o 'partida' (lo que diga la partida).
//   rejilla:        encender o apagar la rejilla de hexágonos (irá al menú de opciones).
//   marcasDePrueba: enseña las zonas de eventos de barco y la casilla de inicio (solo para probar).
//   barco:          '3d' (el modelo del HTML) o '2d' (el dibujo plano public/barco/Ship.png).
//   estilo:         'pergamino' (el de siempre) o 'pixel' (como un juego de 1994; dibujos en public/mapaPixel/).
//   retrato:        'hombre' o 'mujer': el dibujo del monigote (public/personaje/), que anda con el balanceo.
// Solo en modo partida:
//   posiciones:     dónde están el barco y el jugador (jugador null = a bordo; si no, el monigote).
//   destinos:       las casillas a las que se puede viajar ahora (borde rojo discontinuo).
//   embarques:      las casillas donde se puede embarcar o desembarcar ahora (borde amarillo).
//   marcasDelMapa:  casillas bloqueadas (roca) y aldeas ofendidas (X roja).
//   casillaElegida: se ha tocado una de las casillas de "destinos".
//   embarqueElegido: se ha tocado una de las casillas de "embarques".
//   movimientoTerminado: el barco y el monigote han acabado de moverse (para sacar los eventos después).
// Si "mapa" cambia (una casilla con otro rasgo), se vuelve a pintar el pergamino.
/**
 * El dibujo del monigote según el retrato del personaje (en public/personaje/) y el grosor de su borde
 * blanco (ajustado a ojo por el autor el 21-nov: el de la mujer, un pelín más gordo).
 */
export function dibujoDelMonigote(retrato: Retrato): DibujoDelMonigote {
  return retrato === 'mujer'
    ? { ruta: 'personaje/tokenMujer.png', pixel: MONIGOTE_PIXEL.mujer, bordeBlanco: 11.5 }
    : { ruta: 'personaje/tokenHombre.png', pixel: MONIGOTE_PIXEL.hombre, bordeBlanco: 10.5 };
}

@Component({
  selector: 'app-mapa',
  templateUrl: './mapa.html',
  styleUrl: './mapa.css',
})
export class MapaDelJuego {
  readonly mapa = input.required<Mapa>();
  readonly modo = input<'prueba' | 'partida'>('prueba');
  readonly rejilla = input(true);
  readonly marcasDePrueba = input(false);
  readonly barco = input<TipoDeBarco>('3d');
  readonly estilo = input<EstiloDeMapa>('pergamino');
  readonly retrato = input<Retrato>('hombre');
  readonly posiciones = input<PosicionesEnElMapa | null>(null);
  readonly destinos = input<Coordenada[]>([]);
  readonly embarques = input<Coordenada[]>([]);
  readonly marcasDelMapa = input<MarcasDelMapa>({ bloqueadas: [], ofendidas: [] });
  readonly casillaElegida = output<Coordenada>();
  readonly embarqueElegido = output<Coordenada>();
  /** El barco y el monigote se han quedado quietos tras moverlos (o no había nada que mover). */
  readonly movimientoTerminado = output<void>();

  private readonly lienzoAgua = viewChild.required<ElementRef<HTMLCanvasElement>>('agua');
  private readonly lienzoTinta = viewChild.required<ElementRef<HTMLCanvasElement>>('tinta');
  private readonly lienzoBarco = viewChild.required<ElementRef<HTMLCanvasElement>>('barco');

  protected readonly info = signal<InfoDeCasilla>({ titulo: '', detalles: ['Desplegando el pergamino…'] });
  private control: ControlDelMapa | null = null;

  constructor() {
    afterNextRender(() => {
      // Sin WebGL (un navegador muy viejo, o los tests, que no tienen pantalla) no se intenta dibujar.
      if (typeof WebGLRenderingContext === 'undefined') {
        this.info.set({ titulo: '', detalles: ['Tu navegador no puede dibujar el mapa'] });
        return;
      }
      const control = pintarMapa(
        { agua: this.lienzoAgua().nativeElement, tinta: this.lienzoTinta().nativeElement, barco: this.lienzoBarco().nativeElement },
        this.mapa(),
        {
          modo: this.modo(),
          rejilla: this.rejilla(),
          marcasDePrueba: this.marcasDePrueba(),
          barco: this.barco(),
          estilo: this.estilo(),
          posiciones: this.posiciones() ?? undefined,
          rutaIconos: 'iconosMapa/',
          rutaDibujosPixel: 'mapaPixel/',
          rutaModeloBarco: 'barco/barco.glb',
          rutaTexturaBarco: 'barco/barco_textura.png',
          rutaBarco2D: 'barco/Ship.png',
          monigote: dibujoDelMonigote(this.retrato()),
          alInformar: info => this.info.set(info),
          alElegirCasilla: casilla => this.casillaElegida.emit(casilla),
          alElegirEmbarque: casilla => this.embarqueElegido.emit(casilla),
          alTerminarMovimiento: () => this.movimientoTerminado.emit(),
        },
      );
      control.cambiarDestinos(this.destinos());
      control.cambiarEmbarques(this.embarques());
      control.cambiarMarcasDelMapa(this.marcasDelMapa());
      this.control = control;
    });
    // OJO: leer la señal ANTES del "?.": si control aún no existe, "?." se salta también los
    // argumentos, el effect no sabría que depende de la señal y no volvería a ejecutarse nunca.
    effect(() => {
      const rejilla = this.rejilla();
      this.control?.cambiarRejilla(rejilla);
    });
    effect(() => {
      const marcas = this.marcasDePrueba();
      this.control?.cambiarMarcasDePrueba(marcas);
    });
    effect(() => {
      const barco = this.barco();
      this.control?.cambiarBarco(barco);
    });
    effect(() => {
      const estilo = this.estilo();
      this.control?.cambiarEstilo(estilo);
    });
    effect(() => {
      const dibujo = dibujoDelMonigote(this.retrato());
      this.control?.cambiarMonigote(dibujo);
    });
    effect(() => {
      const posiciones = this.posiciones();
      if (posiciones) this.control?.colocar(posiciones);
    });
    effect(() => {
      const destinos = this.destinos();
      this.control?.cambiarDestinos(destinos);
    });
    effect(() => {
      const embarques = this.embarques();
      this.control?.cambiarEmbarques(embarques);
    });
    effect(() => {
      const marcas = this.marcasDelMapa();
      this.control?.cambiarMarcasDelMapa(marcas);
    });
    effect(() => {
      const mapa = this.mapa();
      this.control?.cambiarMapa(mapa);
    });
    inject(DestroyRef).onDestroy(() => this.control?.destruir());
  }

  protected acercar(): void {
    this.control?.acercar();
  }

  protected alejar(): void {
    this.control?.alejar();
  }

  protected centrar(): void {
    this.control?.centrar();
  }
}
