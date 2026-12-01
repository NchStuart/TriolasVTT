import { Sheet, Table } from '../shared/protocol';

// SRD 5.2.1, página 290. Ações especiais ficam nas anotações da ficha.
export function goblinSheet(): Sheet {
  return {
    level: 1, className: '', species: 'Goblin', background: '',
    scores: [8, 15, 10, 10, 8, 8], hp: 7, maxHp: 7, armor: 12, speed: 30,
    notes: 'Lacaio goblin. ND 1/8 (25 XP). Iniciativa +2. Furtividade +6. Percepção passiva 9. Visão no escuro 60 pés. Idiomas Comum e Goblin. Adaga (perfurante): 5 pés ou 20/60 pés arremessada. Ação bônus: Desengajar ou Esconder-se.',
    weapon: { name: 'Adaga', ability: 1, dice: '1d4', proficient: true },
  };
}

export const adventures: Record<string, { name: string; createTable: () => Table }> = {
  'campanha-inicial': {
    name: 'Campanha Inicial',
    createTable: () => ({
      level: 1,
      defaultScene: 'vila',
      assignments: {},
      scenes: [
        { id: 'vila', name: 'Vila do Marco Velho', image: '' },
        { id: 'bosque', name: 'Bosque do Marco Velho', image: '' },
      ],
      tokens: [
        { id: 'mara', name: 'Mara, a vigia', scene: 'vila', owner: '', x: .32, y: .73, hidden: false },
        { id: 'goblin-1', name: 'Goblin 1', scene: 'bosque', owner: '', x: .27, y: .33, hidden: true, sheet: goblinSheet() },
        { id: 'goblin-2', name: 'Goblin 2', scene: 'bosque', owner: '', x: .71, y: .35, hidden: true, sheet: goblinSheet() },
      ],
      notes: [
        'A lanterna do Marco Velho',
        'A lanterna da vila desapareceu. A vigia Mara pede ajuda e conta que viu pegadas perto do portão.',
        'Perto do poço, um teste de Sabedoria (Percepção) CD 10 revela um rastro até o bosque.',
        'No bosque, dois goblins guardam a lanterna. O grupo pode negociar, recuperá-la discretamente ou lutar. Mara oferece 10 PO ao grupo pela devolução.',
      ].join('\n\n'),
    }),
  },
};
