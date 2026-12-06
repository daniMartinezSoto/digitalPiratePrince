import { hayEventoEnCurso } from '../../../core/eventos/una-vez';
import { Component, computed, inject, signal } from '@angular/core';
import { tirarObjeto } from '../../../core/objetos/tirar-objeto';
import { usarObjeto } from '../../../core/objetos/usar-objeto';
import { vistaInventario } from '../../../core/objetos/vista-inventario';
import { JuegoStore } from '../../../store/juego.store';
import { Jugar } from '../../servicios/jugar';
import { lineasSimples } from '../../textos/lineas-del-registro';
import { descripcionDeObjeto, TEXTO_DE_MOTIVO_PARA_NO_TIRAR, TEXTO_DE_MOTIVO_PARA_NO_USAR, textoDeUsos } from '../../textos/textos';

// TU INVENTARIO (pantalla de pruebas, cuadrícula desde el 6-dic). Solo pinta lo que da
// core/ (vistaInventario): dónde va cada objeto, sus usos y por qué no se puede usar o tirar.
// Pinchas un objeto y debajo salen su nombre, su descripción, "Usar" y "Tirar" (con confirmación:
// no se recupera); desactivados, con el motivo al lado. Borde verde = se puede usar ahora.
// Los de combate se usan desde el combate. Clic izquierdo; el derecho, quizá como atajo en el Sprint 14.
@Component({
  selector: 'app-objetos',
  templateUrl: './objetos.html',
  styleUrl: './objetos.css',
})
export class Objetos {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);

  // Icono de los objetos que aún no tienen el suyo (campo "imagen" en objetos.json).
  protected readonly IMAGEN_OBJETO_GENERICO = 'iconosObjetos/basic.svg';

  // Posición (en el inventario) del objeto pinchado. null = ninguno.
  protected readonly elegido = signal<number | null>(null);
  protected readonly confirmandoTirar = signal(false);

  protected readonly inventario = computed(() => {
    const estado = this.store.estado();
    if (!estado) return null;
    const vista = vistaInventario(estado);
    return {
      ...vista,
      objetos: vista.objetos.map(o => ({
        ...o,
        descripcion: descripcionDeObjeto(o.id),
        textoUsos: o.mostrarUsos && o.usosRestantes !== undefined ? textoDeUsos(o.usosRestantes) : null,
        noUsar: o.motivoParaNoUsar ? TEXTO_DE_MOTIVO_PARA_NO_USAR[o.motivoParaNoUsar] : null,
        noTirar: o.motivoParaNoTirar ? TEXTO_DE_MOTIVO_PARA_NO_TIRAR[o.motivoParaNoTirar] : null,
      })),
    };
  });

  protected readonly objetoElegido = computed(() => this.inventario()?.objetos.find(o => o.posicion === this.elegido()) ?? null);

  protected elegir(posicion: number): void {
    this.confirmandoTirar.set(false);
    this.elegido.set(this.elegido() === posicion ? null : posicion);
  }

  protected usar(posicion: number, nombre: string): void {
    // Al gastarse, los de detrás se mueven de posición: mejor soltar la elección.
    this.elegido.set(null);
    // Con ventana de resultado (30-nov): lo que ha hecho el objeto ("Se cura: Escorbuto", el evento pendiente...).
    // Si lanza un evento que ya existe, manda la ventana del evento.
    this.jugar.hacer((e, d) => usarObjeto(e, posicion, d), (r, n) => lineasSimples(`Usas: ${nombre}`, r, n), {
      id: 'usar_objeto',
      titulo: `Usas: ${nombre}`,
      cuando: r => !hayEventoEnCurso(r.estado),
    });
  }

  protected tirar(posicion: number, nombre: string): void {
    this.confirmandoTirar.set(false);
    this.elegido.set(null);
    this.jugar.hacer((e, d) => tirarObjeto(e, posicion, d), (r, n) => lineasSimples(`Tiras: ${nombre}`, r, n));
  }
}
