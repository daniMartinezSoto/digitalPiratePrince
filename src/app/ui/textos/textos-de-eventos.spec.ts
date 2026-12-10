import { etiquetaDeResultado } from './textos-de-eventos';

describe('etiquetaDeResultado (lista del amuleto del destino)', () => {
  it('el resumen manda; sin nada que decir, "no pasa nada"', () => {
    expect(etiquetaDeResultado({ numero: 5, min: 5, max: 5, resumen: 'Tierra: la isla es real' })).toBe('5: Tierra: la isla es real');
    expect(etiquetaDeResultado({ numero: 2, min: 2, max: 4, texto: 'La isla se esfuma' })).toBe('2-4: La isla se esfuma');
    expect(etiquetaDeResultado({ numero: 1, min: 1, max: 1 })).toBe('1: no pasa nada');
  });
});
