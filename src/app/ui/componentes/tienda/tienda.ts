import { Component, computed, inject } from '@angular/core';
import { CONDICIONES } from '../../../core/catalogos/cargar-condiciones';
import { OBJETOS } from '../../../core/catalogos/cargar-objetos';
import type { Dados } from '../../../core/dados/dados';
import type { Estado } from '../../../core/estado/estado';
import { comprarEnLaTienda, salirDeLaTienda, venderEnLaTienda } from '../../../core/eventos/local-tienda';
import { vistaDelEvento, type ResultadoMotor } from '../../../core/eventos/motor';
import type { Articulo } from '../../../core/tiendas/tienda';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { lecturasDeLaVista, lineasDeEvento, nombreDeArticulo, TEXTO_DE_MOTIVO_EN_LA_TIENDA } from '../../textos/textos-de-eventos';
import { nombreDeObjeto } from '../../textos/textos';

// DENTRO DE UNA TIENDA (30-nov): Bob, el mercante... Sale en la ventana del evento (paso "tienda").
// Lo que vende (con su precio y, si no se puede, por qué), lo que te compra y "Salir de la tienda".
// Las reglas, en core/eventos/local-tienda.ts; los artículos, en data/tiendas/.
@Component({
  selector: 'app-tienda',
  templateUrl: './tienda.html',
  styleUrl: './tienda.css',
})
export class Tienda {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);

  protected readonly tienda = computed(() => {
    const estado = this.store.estado();
    const local = estado ? vistaDelEvento(estado)?.local : undefined;
    return local?.tipo === 'tienda' ? local : null;
  });

  protected readonly textoDeMotivo = TEXTO_DE_MOTIVO_EN_LA_TIENDA;
  protected readonly nombre = nombreDeArticulo;
  protected readonly nombreDeObjeto = nombreDeObjeto;

  /** Lo que hace el artículo (al pasar el ratón). */
  protected descripcion(articulo: Articulo): string {
    if (articulo.tipo === 'objeto') return OBJETOS.find(o => o.id === articulo.objeto)?.descripcion ?? '';
    if (articulo.tipo === 'mejora') return CONDICIONES.find(c => c.id === articulo.condicion)?.descripcion ?? '';
    return 'Reservas de comida para la tripulación.';
  }

  protected comprar(indice: number, articulo: Articulo, lote?: number): void {
    const que = articulo.tipo === 'comida' ? `${lote} de comida` : nombreDeArticulo(articulo);
    this.boton(`Compras ${que}`, (e, d) => comprarEnLaTienda(e, indice, d, lote));
  }

  protected vender(posicion: number, objeto: string): void {
    this.boton(`Vendes ${nombreDeObjeto(objeto)}`, (e, d) => venderEnLaTienda(e, posicion, d));
  }

  protected salir(): void {
    this.boton('Sales de la tienda', (e, d) => salirDeLaTienda(e, d));
  }

  private boton(titulo: string, regla: (estado: Estado, dados: Dados) => ResultadoMotor): void {
    const nombre = this.tienda()?.nombre ?? 'Tienda';
    this.jugar.hacer(regla, (resultado, nombres) => lineasDeEvento(`${nombre}: ${titulo}`, lecturasDeLaVista(vistaDelEvento(resultado.estado)), resultado.pendientes, nombres));
  }
}
