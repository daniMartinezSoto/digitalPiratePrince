// Una condición que afecta ahora mismo al jugador: maldición, bendición, enfermedad,
// tormenta, escorbuto, "el mal está a bordo"...
// Qué hace cada una (bonificadores, prohibiciones, qué pasa cada turno, cómo se quita)
// estará en el catálogo data/condiciones.json (Sprint 4). Aquí solo lo que cambia.
export interface CondicionActiva {
  // Id de la condición en el catálogo, p. ej. "escorbuto".
  id: string;

  // Turnos que le quedan. Sin él = dura hasta que algo la quite (monasterio, bruja...).
  turnosRestantes?: number;

  // Condiciones que lleva DENTRO (ids del catálogo). Solo lo usa el amuleto maldito: su bendición
  // y su maldición, las que le tocaron en los dados. Funcionan mientras dure la condición y
  // se van con ella: si un monasterio te quita el amuleto, pierdes lo malo Y lo bueno.
  partes?: string[];

  // true = todavía no ha pasado su primer amanecer. Solo en las condiciones con "cadaTurno.primerDia" (la
  // tormenta): ese amanecer no tiran su tabla. Se borra al usarse.
  primerDia?: boolean;

  // Cuántas lleva, solo en las condiciones "acumulables" y a partir de 2 (sin él = 1). Dos cargamentos de
  // esclavos para vender (E008): { id: "esclavos_en_la_bodega", veces: 2 }.
  veces?: number;
}
