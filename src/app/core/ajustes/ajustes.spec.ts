import { TERRENOS_AL_RASO } from '../turno/lugar';
import { IDS_TIRADA } from '../modificadores/id-tirada';
import { AJUSTES } from './ajustes';

describe('ajustes', () => {
  it('la probabilidad de evento al viajar es un porcentaje entre 0 y 100', () => {
    expect(AJUSTES.probabilidadEventoAlViajar).toBeGreaterThanOrEqual(0);
    expect(AJUSTES.probabilidadEventoAlViajar).toBeLessThanOrEqual(100);
  });

  it('la comida máxima es un número entero mayor que 0', () => {
    expect(Number.isInteger(AJUSTES.comidaMaxima)).toBe(true);
    expect(AJUSTES.comidaMaxima).toBeGreaterThan(0);
  });

  it('la comida máxima no es menor que la comida con la que se empieza (5)', () => {
    expect(AJUSTES.comidaMaxima).toBeGreaterThanOrEqual(5);
  });

  it('el precio de la taberna es un número entero mayor que 0', () => {
    expect(Number.isInteger(AJUSTES.precioTaberna)).toBe(true);
    expect(AJUSTES.precioTaberna).toBeGreaterThan(0);
  });

  it('los precios de la posada y del monasterio son números enteros mayores que 0', () => {
    for (const precio of [AJUSTES.precioPosada, AJUSTES.precioMonasterio]) {
      expect(Number.isInteger(precio)).toBe(true);
      expect(precio).toBeGreaterThan(0);
    }
  });

  it('la probabilidad de evento nocturno tiene un porcentaje entre 0 y 100 para cada terreno al raso, y nada más', () => {
    expect(Object.keys(AJUSTES.probabilidadEventoNocturno).sort()).toEqual([...TERRENOS_AL_RASO].sort());
    for (const terreno of TERRENOS_AL_RASO) {
      expect(AJUSTES.probabilidadEventoNocturno[terreno]).toBeGreaterThanOrEqual(0);
      expect(AJUSTES.probabilidadEventoNocturno[terreno]).toBeLessThanOrEqual(100);
    }
  });

  it('la tienda de campaña resta un número entero de puntos, entre 0 y 100', () => {
    expect(Number.isInteger(AJUSTES.reduccionEventoNocturnoTienda)).toBe(true);
    expect(AJUSTES.reduccionEventoNocturnoTienda).toBeGreaterThanOrEqual(0);
    expect(AJUSTES.reduccionEventoNocturnoTienda).toBeLessThanOrEqual(100);
  });

  it('las probabilidades de dormir genial y de evento al reposar son porcentajes entre 0 y 100', () => {
    for (const porcentaje of [AJUSTES.probabilidadDormirGenial, ...Object.values(AJUSTES.probabilidadEventoAlReposar)]) {
      expect(porcentaje).toBeGreaterThanOrEqual(0);
      expect(porcentaje).toBeLessThanOrEqual(100);
    }
  });

  it('la acción "Reposar" cura un número entero de PV, 1 o más', () => {
    expect(Number.isInteger(AJUSTES.curaAlReposar)).toBe(true);
    expect(AJUSTES.curaAlReposar).toBeGreaterThanOrEqual(1);
  });

  it('el máximo de seguidores es un número entero de 1 o más', () => {
    expect(Number.isInteger(AJUSTES.maximoSeguidores)).toBe(true);
    expect(AJUSTES.maximoSeguidores).toBeGreaterThanOrEqual(1);
  });

  it('el bonificador por fama solo usa tiradas que existen y "cada X" es un entero de 1 o más', () => {
    const conocidas: readonly string[] = IDS_TIRADA;
    for (const [tirada, cada] of Object.entries(AJUSTES.bonificadorPorFama)) {
      expect(conocidas, `bonificadorPorFama usa una tirada que no existe: "${tirada}"`).toContain(tirada);
      expect(Number.isInteger(cada) && cada >= 1, `"${tirada}": "cada X de fama" debe ser un entero de 1 o más`).toBe(true);
    }
  });

  it('el castigo máximo por hambre en combate es un número entero de 1 o más', () => {
    expect(Number.isInteger(AJUSTES.castigoHambreMaximo)).toBe(true);
    expect(AJUSTES.castigoHambreMaximo).toBeGreaterThanOrEqual(1);
    expect(AJUSTES.caracteristicaMaxima).toBe(5);
  });
});
