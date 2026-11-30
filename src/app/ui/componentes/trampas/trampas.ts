import { Component, computed, inject, signal } from '@angular/core';
import { recibirAmuletoMaldito } from '../../../core/amuleto-maldito/recibir-amuleto-maldito';
import { CONDICIONES } from '../../../core/catalogos/cargar-condiciones';
import { OBJETOS } from '../../../core/catalogos/cargar-objetos';
import { TIPOS_SEGUIDOR } from '../../../core/catalogos/cargar-seguidores';
import { aplicarEfectos } from '../../../core/efectos/aplicar-efectos';
import type { Efecto } from '../../../core/tablas/efecto';
import { EVENTOS } from '../../../core/eventos/cargar-eventos';
import { hayEventoEnCurso, lanzarEventos } from '../../../core/eventos/motor';
import type { Estado } from '../../../core/estado/estado';
import { conMarca } from '../../../core/estado/marcas';
import { mapaDeLaPartida } from '../../../core/mapa/donde-estas';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { TrampasDeEventos } from '../../servicios/trampas-de-eventos';
import { lineasSimples } from '../../textos/lineas-del-registro';

// TRAMPAS DE PRUEBA (solo la pantalla de pruebas, no existirán en el juego): cambian la partida a mano
// para poder probar cosas sin esperar a que pasen (contratar marineros, el hambre, el mercado lleno...).
// Usan aplicarEfectos, así que respetan las mismas reglas que el juego (topes, fin de partida...).
@Component({
  selector: 'app-trampas',
  templateUrl: './trampas.html',
  styleUrl: './trampas.css',
})
export class Trampas {
  private readonly jugar = inject(Jugar);
  private readonly store = inject(JuegoStore);
  /** El número fijado para la próxima tirada de un evento (Sprint 10). */
  protected readonly trampasDeEventos = inject(TrampasDeEventos);

  protected readonly objetos = OBJETOS.map(o => ({ id: o.id, nombre: o.nombre, descripcion: o.descripcion }));
  protected readonly condiciones = CONDICIONES.map(c => ({ id: c.id, nombre: `${c.nombre} (${c.categoria})` }));
  protected readonly seguidores = TIPOS_SEGUIDOR.map(t => ({ id: t.id, nombre: t.nombre }));

  protected readonly objeto = signal(OBJETOS[0]?.id ?? '');
  protected readonly condicion = signal(CONDICIONES[0]?.id ?? '');
  protected readonly seguidor = signal(TIPOS_SEGUIDOR[0]?.id ?? '');

  // --- Trampas de eventos (Sprint 10, paso 6) ---
  /** Todos los eventos programados, por su título. */
  protected readonly eventos = EVENTOS.map(e => ({ id: e.id, nombre: e.libro ? `${e.titulo} (${e.libro})` : e.titulo }));
  protected readonly evento = signal(EVENTOS[0]?.id ?? '');
  /** Lo que se escribe en la casilla de la próxima tirada. */
  protected readonly numeroATrucar = signal('');
  /** Con un evento ya en marcha no se lanza otro (se juega uno detrás de otro, no encima). */
  protected readonly hayEvento = computed(() => {
    const estado = this.store.estado();
    return !!estado && hayEventoEnCurso(estado);
  });

  protected aplicar(titulo: string, efectos: Efecto[]): void {
    this.jugar.hacer((e, d) => aplicarEfectos(e, efectos, d), (r, n) => lineasSimples(`Trampa: ${titulo}`, r, n));
  }

  protected darObjeto(): void {
    this.aplicar('ganar objeto', [{ tipo: 'ganar_objeto', objeto: this.objeto() }]);
  }

  protected ponerCondicion(): void {
    // El amuleto maldito no se pone vacío: como en el juego, se tiran sus dos tablas (una bendición y
    // una maldición) con recibirAmuletoMaldito. Si ya llevas uno, no recibes otro (pedido por el autor, 22-nov).
    if (this.condicion() === 'amuleto_maldito') {
      this.jugar.hacer((e, d) => recibirAmuletoMaldito(e, d), (r, n) => lineasSimples('Trampa: recibir un amuleto maldito', r, n));
      return;
    }
    this.aplicar('poner condición', [{ tipo: 'poner_condicion', condicion: this.condicion() }]);
  }

  protected quitarCondicion(): void {
    this.aplicar('quitar condición', [{ tipo: 'quitar_condicion', condicion: this.condicion() }]);
  }

  protected darSeguidor(): void {
    this.aplicar('ganar seguidor', [{ tipo: 'ganar_seguidor', seguidor: this.seguidor() }]);
  }

  protected lanzarEvento(): void {
    const id = this.evento();
    const nombre = this.eventos.find(e => e.id === id)?.nombre ?? id;
    this.jugar.hacer((e, d) => lanzarEventos(e, [id], d), r => [`Trampa: lanzar el evento ${nombre}`, ...r.pendientes.map(p => `  Evento pendiente: ${p}`)]);
  }

  /**
   * Te lleva a la guarida pirata más cercana y la deja NEUTRAL (30-nov). Hace falta mientras no exista
   * E038 (el evento que decide si una guarida es neutral u hostil): sin él no se puede probar nada de la
   * guarida (dados, cartas, pulso, audiencia con el capitán). El barco se queda donde estaba.
   */
  protected irAGuaridaNeutral(): void {
    let donde = '';
    this.jugar.hacer(
      e => {
        const guaridas = mapaDeLaPartida(e).casillas.filter(c => c.rasgo === 'guarida_pirata');
        if (guaridas.length === 0) throw new Error('Este mapa no tiene guaridas piratas');
        const { col, fila } = e.mundo.posicion;
        const g = [...guaridas].sort((a, b) => (a.col - col) ** 2 + (a.fila - fila) ** 2 - ((b.col - col) ** 2 + (b.fila - fila) ** 2))[0];
        const casilla = { col: g.col, fila: g.fila };
        donde = `${g.col},${g.fila}`;
        const neutral = conMarca(e, 'guarida_neutral', casilla);
        const estado: Estado = { ...neutral, mundo: { ...neutral.mundo, posicion: casilla } };
        return { estado, cambios: [] };
      },
      (r, n) => lineasSimples(`Trampa: a la guarida neutral (${donde})`, r, n),
    );
  }

  /** Te devuelve a bordo de tu barco, esté donde esté (para volver tras ir a la guarida). */
  protected volverAlBarco(): void {
    this.jugar.hacer(
      e => ({ estado: { ...e, mundo: { ...e.mundo, posicion: { ...e.mundo.posicionBarco } } }, cambios: [] }),
      (r, n) => lineasSimples('Trampa: de vuelta a bordo', r, n),
    );
  }

  /** Lanza un evento con las próximas tiradas ocultas fijadas (el barco que sale en "Barco a la vista"). */
  protected lanzarConTrampa(id: string, numeros: number[]): void {
    this.trampasDeEventos.proximaTirada.set(numeros);
    this.jugar.hacer((e, d) => lanzarEventos(e, [id], d), r => [`Trampa: lanzar ${id} con las tiradas ocultas ${numeros.join(', ')}`, ...r.pendientes.map(p => `  Evento pendiente: ${p}`)]);
  }

  protected fijarProximaTirada(): void {
    // Uno o varios números separados por espacios o comas ("10 2": barco pirata y neutral).
    const numeros = this.numeroATrucar().split(/[\s,]+/).filter(t => t !== '').map(Number);
    if (numeros.length === 0 || numeros.some(n => !Number.isInteger(n) || n < 1)) return;
    this.trampasDeEventos.proximaTirada.set(numeros.length === 1 ? numeros[0] : numeros);
    this.numeroATrucar.set('');
  }

}
