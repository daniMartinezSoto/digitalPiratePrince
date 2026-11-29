import { Dados } from './dados';
import { gastarTrampaOculta, ponerTrampaOculta, quitarTrampaOculta } from './trampa-oculta';

describe('trampa de las tiradas ocultas (pantalla de pruebas)', () => {
  it('sin trampa no hay número', () => {
    expect(gastarTrampaOculta(new Dados(1), 1, 6)).toBeNull();
  });

  it('se gasta una sola vez y al quitarla dice que se usó', () => {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, 2);
    expect(gastarTrampaOculta(dados, 2, 12)).toBe(2);
    expect(gastarTrampaOculta(dados, 2, 12)).toBeNull();
    expect(quitarTrampaOculta(dados)).toBe(true);
    expect(gastarTrampaOculta(dados, 2, 12)).toBeNull();
  });

  it('si el número no cabe en el dado, no se gasta (se queda para la siguiente)', () => {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, 9);
    expect(gastarTrampaOculta(dados, 1, 6)).toBeNull();
    expect(gastarTrampaOculta(dados, 2, 12)).toBe(9);
  });

  it('si nadie la usa, al quitarla dice que no', () => {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, 3);
    expect(quitarTrampaOculta(dados)).toBe(false);
  });

  it('una lista: cada tirada oculta gasta el siguiente número (el barco pirata: 10 y luego 5)', () => {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, [10, 5]);
    expect(gastarTrampaOculta(dados, 2, 12)).toBe(10);
    expect(gastarTrampaOculta(dados, 1, 6)).toBe(5);
    expect(gastarTrampaOculta(dados, 1, 6)).toBeNull();
    expect(quitarTrampaOculta(dados)).toBe(true);
  });
});
