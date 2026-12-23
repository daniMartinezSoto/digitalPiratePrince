import { Dados } from '../dados/dados';
import { crearPartida } from '../partida/crear-partida';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { comer } from './comer';

// EL ZOMBI PIRATA (E066, 22-dic): se llama "Zombi …" y nunca se va por hambre (se le puede despedir como a cualquiera).
describe('el zombi pirata', () => {
  it('lleva "Zombi" delante del nombre', () => {
    expect(crearSeguidor('zombi_pirata', [], new Dados(1)).nombre).toMatch(/^Zombi \S/);
  });

  it('con hambre, los demás se pueden marchar; el zombi, nunca', () => {
    const { estado } = crearPartida(1, 'Prueba');
    for (let s = 1; s <= 30; s++) {
      const zombi = crearSeguidor('zombi_pirata', [], new Dados(s));
      const forzudo = crearSeguidor('forzudo', [zombi], new Dados(s));
      const hambre = { ...estado, jugador: { ...estado.jugador, vida: 18, comida: 0, diasSinComer: 9, seguidores: [zombi, forzudo] }, mundo: { ...estado.mundo, fase: 'comida' as const } };
      const r = comer(hambre, 'reservas', 'barco', new Dados(s));
      expect(r.estado.jugador.seguidores.map(x => x.tipo)).toEqual(['zombi_pirata']);
    }
  });
});
