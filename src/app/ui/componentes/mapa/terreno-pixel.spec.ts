import { contornoDeHexagono, linea, quitarMotas, rgb } from './terreno-pixel';

/** 'X' = tierra, '.' = agua. */
const leer = (filas: string[]) => Uint8Array.from([...filas.join('')].map(c => (c === 'X' ? 1 : 0)));

describe('quitarMotas (mapa en píxel)', () => {
  it('rellena un charquito rodeado de tierra', () => {
    const m = leer(['XXXXX', 'XX.XX', 'XXXXX']);
    quitarMotas(m, 5, 3, 3);
    expect(m).toEqual(leer(['XXXXX', 'XXXXX', 'XXXXX']));
  });

  it('quita un trocito de tierra suelto y respeta la isla grande', () => {
    const m = leer(['X....', '..XXX', '..XXX']);
    quitarMotas(m, 5, 3, 3);
    expect(m).toEqual(leer(['.....', '..XXX', '..XXX']));
  });

  it('no toca nada que llegue al mínimo', () => {
    const m = leer(['XXXXX', 'X..XX', 'XXXXX']);
    quitarMotas(m, 5, 3, 2);
    expect(m).toEqual(leer(['XXXXX', 'X..XX', 'XXXXX']));
  });
});

describe('líneas de píxeles', () => {
  it('una línea no incluye el último píxel, para encadenarla con la siguiente', () => {
    expect(linea(0, 0, 3, 0)).toEqual([[0, 0], [1, 0], [2, 0]]);
  });

  it('el contorno de un hexágono es cerrado: cada píxel toca al siguiente', () => {
    const c = contornoDeHexagono(50, 50, 16);
    c.forEach(([x, y], i) => {
      const [x2, y2] = c[(i + 1) % c.length];
      expect(Math.max(Math.abs(x2 - x), Math.abs(y2 - y))).toBe(1);
    });
  });

  it('lee los colores', () => {
    expect(rgb('#ff8001')).toEqual([255, 128, 1]);
  });
});
