import { describirCambio, describirTirada, imagenDeCarta, nombreDeCarta, nombreDeEvento, textoDeMarca, textoDeMotivo, textoDeMuerte } from './textos';

describe('textos de la pantalla', () => {
  it('la cárcel dice siempre qué te quitan y qué recuperas (E023, 18-dic)', () => {
    expect(describirCambio({ tipo: 'confiscado', oro: 50, objetos: ['loro_parlante', 'bigote_falso'] })).toBe('Te confiscan: 50 monedas de oro, Loro parlante y Bigote falso');
    expect(describirCambio({ tipo: 'confiscado', oro: 0, objetos: [] })).toBe('No llevas nada que puedan confiscarte');
    expect(describirCambio({ tipo: 'devuelto', oro: 1, objetos: [] })).toBe('Recuperas: 1 moneda de oro');
    expect(describirCambio({ tipo: 'puerto_visitado', puerto: 'La Habana' })).toBe('Has pasado por La Habana: cuenta como puerto visitado');
  });

  it('un recurso que sube o baja, con su "de... a..."', () => {
    expect(describirCambio({ tipo: 'recurso', recurso: 'comida', antes: 2, despues: 7 })).toBe('+5 comida (de 2 a 7)');
    expect(describirCambio({ tipo: 'recurso', recurso: 'vida', antes: 18, despues: 17 })).toBe('-1 vida (de 18 a 17)');
    expect(describirCambio({ tipo: 'recurso', recurso: 'oro', antes: 50, despues: 54, motivo: 'contable' })).toBe('+4 oro (de 50 a 54) (el contable)');
  });

  it('objetos y condiciones con su nombre del catálogo', () => {
    expect(describirCambio({ tipo: 'objeto_ganado', objeto: 'unguento' })).toBe('Ganas: Ungüento curativo');
    expect(describirCambio({ tipo: 'condicion_puesta', condicion: 'tormenta', turnos: 3 })).toContain('Tormenta (3 turnos)');
    expect(describirCambio({ tipo: 'condicion_quitada', condicion: 'hambre' })).toContain('Ya no tienes:');
  });

  it('los seguidores con su nombre propio si se conoce', () => {
    expect(describirCambio({ tipo: 'seguidor_muerto', seguidor: 'forzudo_1' }, { antes: { forzudo_1: 'Rufus' }, despues: {} })).toBe('Rufus ha muerto');
    expect(describirCambio({ tipo: 'seguidor_muerto', seguidor: 'forzudo_1' })).toBe('forzudo_1 ha muerto');
    // Si el cambio trae el nombre (el seguidor ya no está en la partida), manda ese.
    expect(describirCambio({ tipo: 'seguidor_se_marcha', seguidor: 'barbero_cirujano_1', nombre: 'Tomás' })).toBe('Tomás se marcha');
  });

  it('un id reutilizado: quien se va con el nombre de antes, quien llega con el de después', () => {
    const nombres = { antes: { forzudo_1: 'Beatriz' }, despues: { forzudo_1: 'Rufus' } };
    expect(describirCambio({ tipo: 'seguidor_despedido', seguidor: 'forzudo_1' }, nombres)).toBe('Despides a Beatriz');
    expect(describirCambio({ tipo: 'seguidor_se_une', seguidor: 'forzudo_1' }, nombres)).toBe('Rufus se une al grupo');
  });

  it('el motivo de una acción desactivada', () => {
    expect(textoDeMotivo({ accion: 'enterrar_tesoro', disponible: false, motivo: 'tesoro_ya_enterrado' })).toBe('Ya has enterrado un tesoro aquí');
    expect(textoDeMotivo({ accion: 'buscar_seguidor', disponible: false, motivo: 'prohibido', condiciones: ['hedor_nauseabundo'] })).toBe(
      'No puedes: Hedor nauseabundo',
    );
    expect(textoDeMotivo({ accion: 'buscar_informacion', disponible: false, motivo: 'espera', faltanDias: 1 })).toBe('Tienes que esperar (falta 1 día)');
    expect(textoDeMotivo({ accion: 'pescar', disponible: true })).toBe('');
  });

  it('una tirada', () => {
    expect(describirTirada({ dados: [3, 4], modificador: 1, total: 8, texto: 'Buena pesca.' })).toBe('dados 3 + 4 (+1) = 8 · Buena pesca.');
    expect(describirTirada({ dados: [2], modificador: 0, total: 2 })).toBe('dados 2 = 2');
  });

  it('el nombre de un evento pendiente', () => {
    expect(nombreDeEvento('taberna_clandestina')).toBe('taberna clandestina');
  });
});

describe('textoDeMuerte (por qué has muerto, 22-nov)', () => {
  const vida = { resultado: 'derrota', motivo: 'vida' } as const;
  const tripulacion = { resultado: 'derrota', motivo: 'tripulacion' } as const;

  it('sin causa, nada (la pantalla dice solo el motivo)', () => {
    expect(textoDeMuerte(vida)).toBeNull();
  });

  it('un evento con su mensaje escrito lo usa tal cual; sin mensaje, nombra el evento', () => {
    expect(textoDeMuerte({ ...vida, causa: { tipo: 'evento', evento: 'borracho', texto: 'Te abres la cabeza.' } })).toBe('Te abres la cabeza.');
    expect(textoDeMuerte({ ...vida, causa: { tipo: 'evento', evento: 'guardia' } })).toBe('Tu aventura termina durante «Guardia».');
  });

  it('en combate nombra a los enemigos; con el hambre, la condición o una acción, lo dice', () => {
    expect(textoDeMuerte({ ...vida, causa: { tipo: 'combate', enemigos: ['jaguar', 'guardia'] } })).toBe('Caes en combate contra jaguar y guardia. Tu aventura termina aquí.');
    expect(textoDeMuerte({ ...vida, causa: { tipo: 'hambre' } })).toBe('El hambre puede contigo: mueres de inanición.');
    expect(textoDeMuerte({ ...tripulacion, causa: { tipo: 'condicion', condicion: 'escorbuto' } })).toBe('«Escorbuto» acaba con tu tripulación: no queda nadie a bordo.');
    expect(textoDeMuerte({ ...vida, causa: { tipo: 'accion', accion: 'cazar' } })).toBe('Mueres al cazar.');
  });

  it('la fama dice siempre por qué (27-nov)', () => {
    expect(describirCambio({ tipo: 'recurso', recurso: 'fama', antes: 7, despues: 8, porque: 'Por derrotar a la criatura de tu barco' }))
      .toBe('+1 fama (de 7 a 8) · Por derrotar a la criatura de tu barco');
    expect(describirCambio({ tipo: 'recurso', recurso: 'fama', antes: 0, despues: 1, motivo: 'objeto_magico', objeto: 'lira_de_las_sirenas' }))
      .toContain('· Por conseguir un objeto mágico: ');
    expect(describirCambio({ tipo: 'recurso', recurso: 'fama', antes: 2, despues: 3, motivo: 'tesoro_enterrado' })).toContain('· Por enterrar un tesoro');
    expect(describirCambio({ tipo: 'recurso', recurso: 'fama', antes: 3, despues: 4, motivo: 'campeon_de_pulsos' })).toContain('· Por vencer al campeón de pulsos');
  });
});

describe('nombre e imagen de las cartas (30-nov)', () => {
  it('"hearts_Q" → "Q de corazones"; el As, con su nombre', () => {
    expect(nombreDeCarta('hearts_Q')).toBe('Q de corazones');
    expect(nombreDeCarta('spades_A')).toBe('As de picas');
    expect(nombreDeCarta('clubs_10')).toBe('10 de tréboles');
    expect(imagenDeCarta('diamonds_7')).toBe('cartas/diamonds_7.webp');
  });
});

describe('el mapa misterioso (E024, 1-dic)', () => {
  it('al apuntarlo: distancia y rumbo; si está en el mar, un islote; con cartógrafo, adónde lleva', () => {
    const base = { tipo: 'cita_marcada', condicion: 'mapa_misterioso', col: 1, fila: 1, evento: 'ruinas', distancia: 5, rumbo: 'NE' } as const;
    expect(describirCambio({ ...base, enElAgua: false, destinoVisible: false })).toBe('Apuntas el lugar en tu carta: a unas 5 casillas al noreste.');
    expect(describirCambio({ ...base, enElAgua: true, destinoVisible: true })).toBe(
      'Apuntas el lugar en tu carta: a unas 5 casillas al noreste. Está en mitad del mar: debe de ser un islote. Tu cartógrafo lo reconoce: Ruinas antiguas.',
    );
  });

  it('al gastar uno de varios, dice cuántos quedan', () => {
    expect(describirCambio({ tipo: 'condicion_quitada', condicion: 'mapa_misterioso', quedan: 1 })).toBe('Gastas uno: Mapa misterioso (te quedan 1)');
  });

  it('el icono en el mapa dice adónde lleva solo con cartógrafo', () => {
    expect(textoDeMarca('mapa_misterioso', 'isla_misteriosa', false)).toBe('Mapa misterioso: un lugar señalado');
    expect(textoDeMarca('mapa_misterioso', 'isla_misteriosa', true)).toBe('Mapa misterioso: La isla misteriosa');
    expect(textoDeMarca('mensaje_del_nativo')).toBe('Mensaje del nativo: aquí debes reunirte con alguien');
  });

  it('la acción del cartógrafo, con su motivo', () => {
    expect(textoDeMotivo({ accion: 'dibujar_mapa', disponible: false, motivo: 'sin_cartografo' })).toBe('Necesitas un cartógrafo en tu grupo');
  });
});
