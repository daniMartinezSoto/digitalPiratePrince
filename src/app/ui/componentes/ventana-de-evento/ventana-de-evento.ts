import { Component, computed, effect, inject, signal } from '@angular/core';
import type { Dados } from '../../../core/dados/dados';
import type { Estado } from '../../../core/estado/estado';
import {
  cogerObjetoDelEvento,
  continuarEvento,
  dejarObjetoDelEvento,
  elegirOpcion,
  empezarCombateDelEvento,
  evitarEvento,
  hacerChequeo,
  seguirConElEvento,
  tirarDadosDelEvento,
  usarAmuletoDelDestino,
  vistaDelEvento,
  type ResultadoMotor,
  type ResultadoPosible,
} from '../../../core/eventos/motor';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { MesaDeTiradas } from '../../servicios/mesa-de-tiradas';
import { TrampasDeEventos } from '../../servicios/trampas-de-eventos';

/** Lo que, como mucho, espera la ventana a que llegue la imagen del evento (ms). */
const ESPERA_MAXIMA_IMAGEN = 1500;
import { nombresDeSeguidores } from '../../textos/lineas-del-registro';
import { etiquetaDeResultado, lecturasDeLaVista, lineasDeEvento, lineasDeLectura, NOMBRE_DE_CARACTERISTICA, TEXTO_DE_MOTIVO_DE_OPCION, textoDeOpcion } from '../../textos/textos-de-eventos';
import { NOMBRE_DE_DIRECCION, nombreDeObjeto, textoDeMuerte } from '../../textos/textos';
import { Navegar } from '../../servicios/navegar';
import type { Direccion } from '../../../core/mapa/hexagonos';
import type { Lectura } from '../../../core/estado/pila-eventos';
import { Taberna } from '../taberna/taberna';
import { Tienda } from '../tienda/tienda';
import { Objetos } from '../objetos/objetos';

// LA VENTANA DE EVENTOS (pantalla de pruebas, Sprint 10, paso 5): sale encima del mapa mientras hay
// un evento en marcha, con el flujo decidido por el autor (CLAUDE.md, sección 8):
//   - título y miga de pan ("Taberna clandestina › Pelea con un borracho");
//   - el texto y lo que ha cambiado; los botones que toquen (opciones, Tirar dados, Hacer el chequeo,
//     Luchar, Continuar; con la mano de mono, Evitar o Seguir; con el amuleto del destino, Elegir);
//   - NO se puede cerrar a mitad; solo plegar un momento para mirar el mapa;
//   - durante el combate se aparta (el combate se juega en la pestaña Acciones);
//   - todo queda en el registro.
// Sin estilos bonitos: la ventana definitiva irá en la interfaz pulida.
@Component({
  selector: 'app-ventana-de-evento',
  // Objetos: el inventario sale en la ventana cuando algo no cabe, para tirar cosas y hacerle sitio (6-dic).
  imports: [Taberna, Tienda, Objetos],
  templateUrl: './ventana-de-evento.html',
  styleUrl: './ventana-de-evento.css',
})
export class VentanaDeEvento {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);
  private readonly mesa = inject(MesaDeTiradas);
  private readonly trampas = inject(TrampasDeEventos);
  private readonly navegar = inject(Navegar);

  /** Si mueres en un evento, la ventana se queda enseñando por qué hasta pulsar "Ver el final". */
  protected readonly finVisto = signal(false);

  protected readonly vista = computed(() => {
    const estado = this.store.estado();
    if (!estado || (estado.mundo.finPartida && this.finVisto())) return null;
    return vistaDelEvento(estado);
  });
  /** Las líneas de lo que se lee ahora (dados, chequeo, cambios), sin el texto, que sale aparte arriba. */
  protected readonly lineas = computed(() => this.lineasDe(this.vista()?.lectura ?? null));
  /** Lo de los pasos anteriores, que se queda arriba (sin "Continuar"): su texto y sus líneas. */
  protected readonly anteriores = computed(() => (this.vista()?.anteriores ?? []).map(l => ({ texto: l.texto, lineas: this.lineasDe(l) })));
  /** Al morir: por qué (el mensaje del evento o uno general según la causa). */
  protected readonly textoDeMuerte = computed(() => {
    const fin = this.store.estado()?.mundo.finPartida;
    return fin ? (textoDeMuerte(fin) ?? 'Tu aventura termina aquí.') : null;
  });

  private lineasDe(lectura: Lectura | null): string[] {
    if (!lectura) return [];
    const estado = this.store.estado();
    return lineasDeLectura({ ...lectura, texto: undefined }, nombresDeSeguidores(estado, estado));
  }

  /** Plegada = escondida un momento para ver el mapa (no se puede hacer nada mientras). */
  protected readonly plegada = signal(false);
  /** La imagen del evento es más alta que ancha: entonces va a la izquierda, al lado del texto. */
  protected readonly imagenVertical = signal(false);
  /**
   * La imagen que ya ha terminado de cargar (o ha fallado). Mientras la del evento no ha llegado, la
   * ventana espera escondida, para no enseñarse a medias y dar un salto al aparecer la imagen (3-dic).
   * Si falla, o tarda más de ESPERA_MAXIMA_IMAGEN, se enseña igual (sin la imagen, si ha fallado).
   */
  protected readonly imagenLista = signal<string | null>(null);
  protected readonly imagenFallida = signal<string | null>(null);
  protected readonly esperandoImagen = computed(() => {
    const imagen = this.vista()?.imagen;
    return imagen !== undefined && this.imagenLista() !== imagen;
  });

  protected readonly textoDeMotivo = TEXTO_DE_MOTIVO_DE_OPCION;
  protected readonly textoDeOpcion = textoDeOpcion;

  constructor() {
    // Cuando ya no hay evento, la próxima ventana sale desplegada.
    effect(() => {
      if (!this.vista()?.imagen) this.imagenVertical.set(false);
      if (!this.vista()) this.plegada.set(false);
    });
    // Por si la imagen no responde nunca: pasado un rato, la ventana se enseña igual.
    effect(onCleanup => {
      const imagen = this.vista()?.imagen;
      if (imagen === undefined || this.imagenLista() === imagen) return;
      const reloj = setTimeout(() => this.imagenLista.set(imagen), ESPERA_MAXIMA_IMAGEN);
      onCleanup(() => clearTimeout(reloj));
    });
  }
  protected readonly nombreDeCaracteristica = NOMBRE_DE_CARACTERISTICA;
  protected readonly nombreDeDireccion = NOMBRE_DE_DIRECCION;
  protected readonly nombreDeObjeto = nombreDeObjeto;

  /** Al cargar la imagen se mira su forma: vertical, al lado del texto; apaisada, encima. */
  protected alCargarImagen(evento: Event, imagen: string): void {
    const img = evento.target as HTMLImageElement;
    this.imagenVertical.set(img.naturalHeight > img.naturalWidth);
    // "load" llega cuando la imagen se ha descargado, pero una imagen grande aún tarda en DESCODIFICARSE: la ventana
    // salía y la imagen se pintaba después, a trozos (14-dic, el jefe de la aldea). Se espera a que esté lista para
    // pintarse; si el navegador no sabe esperar (o falla), se enseña igual.
    const lista = () => this.imagenLista.set(imagen);
    if (typeof img.decode === 'function') img.decode().then(lista, lista);
    else lista();
  }

  /** Si la imagen no carga (falta el archivo), el evento se enseña igual, sin ella. */
  protected alFallarImagen(imagen: string): void {
    this.imagenFallida.set(imagen);
    this.imagenVertical.set(false);
    this.imagenLista.set(imagen);
  }

  protected readonly etiqueta = etiquetaDeResultado;

  protected elegir(indice: number, texto: string): void {
    // Con dados: una opción puede llevar a un chequeo que se hace solo ("alEntrar", 30-nov).
    this.boton(`Eliges: «${texto}»`, (e, d) => elegirOpcion(e, indice, d), true);
  }

  protected tirar(): void {
    // Trampa de prueba: si hay un número fijado para la próxima tirada, sale ese.
    const trucado = this.trampas.gastarProximaTirada();
    if (trucado !== null) {
      this.boton(`Tiras los dados (trampa: sale un ${trucado})`, (e, d) => tirarDadosDelEvento(e, d, { resultadoTrucado: trucado }), true);
      return;
    }
    this.boton('Tiras los dados', (e, d) => tirarDadosDelEvento(e, d), true);
  }

  /** Amuleto del destino: se gasta YA y se pasa a ver los resultados (no hay vuelta atrás). */
  protected usarAmuleto(): void {
    this.boton('Usas el amuleto del destino', (e, d) => usarAmuletoDelDestino(e, d));
  }

  protected elegirResultado(numero: number, resultado: ResultadoPosible, eleccion?: 'amuleto' | 'navegacion'): void {
    // Con el navegante (E009) se elige uno de los dos dados que han salido; con el amuleto, cualquier fila.
    const quien = eleccion === 'navegacion' ? 'Eliges con tu navegante' : 'Eliges con el amuleto del destino';
    this.boton(`${quien}: «${etiquetaDeResultado(resultado)}»`, (e, d) => tirarDadosDelEvento(e, d, { resultadoElegido: numero }));
  }

  /** Elegir dirección (E010): lo mismo que pinchar la casilla en el mapa. */
  protected elegirDireccion(direccion: Direccion | null): void {
    this.navegar.elegirDireccion(direccion);
  }

  protected verElFinal(): void {
    this.finVisto.set(true);
  }

  protected chequeo(): void {
    const trucado = this.trampas.gastarProximaTirada();
    if (trucado !== null) {
      this.boton(`Haces el chequeo (trampa: sale un ${trucado})`, (e, d) => hacerChequeo(e, d, { dadoTrucado: trucado }), true);
      return;
    }
    this.boton('Haces el chequeo', (e, d) => hacerChequeo(e, d), true);
  }

  protected luchar(): void {
    this.boton('¡A luchar!', (e, d) => empezarCombateDelEvento(e, d));
  }

  protected continuar(): void {
    this.boton('Continúas', (e, d) => continuarEvento(e, d));
  }

  /** "No te cabe" (6-dic): cogerlo (cuando ya hay sitio) o dejarlo estar. */
  protected coger(objeto: string): void {
    this.boton(`Coges: ${nombreDeObjeto(objeto)}`, (e, d) => cogerObjetoDelEvento(e, d));
  }

  protected dejar(objeto: string): void {
    this.boton(`Lo dejas estar: ${nombreDeObjeto(objeto)}`, (e, d) => dejarObjetoDelEvento(e, d));
  }

  protected evitar(): void {
    this.boton('Usas la mano de mono: evitas el evento', (e, d) => evitarEvento(e, d));
  }

  protected seguir(): void {
    this.boton('Decides seguir con el evento', (e, d) => seguirConElEvento(e, d));
  }

  /** Pulsa un botón del motor y lo apunta; si ha habido dados, los enseña sobre el mapa. */
  private boton(titulo: string, regla: (estado: Estado, dados: Dados) => ResultadoMotor, conDados = false): void {
    const evento = this.vista()?.titulo ?? '';
    const r = this.jugar.hacer(regla, (resultado, nombres) => {
      return lineasDeEvento(`${evento}: ${titulo}`, lecturasDeLaVista(vistaDelEvento(resultado.estado)), resultado.pendientes, nombres);
    });
    if (!r || !conDados) return;
    // Los dados de lo que acaba de pasar: la primera lectura con dados (la de arriba si se ha seguido sin parar).
    const lectura = lecturasDeLaVista(vistaDelEvento(r.estado)).find(l => l.tirada || l.chequeo);
    if (lectura?.tirada) this.mesa.ensenar(lectura.tirada);
    else if (lectura?.chequeo) this.mesa.ensenar({ dados: [lectura.chequeo.dado], modificador: lectura.chequeo.modificador, total: lectura.chequeo.total });
  }
}
