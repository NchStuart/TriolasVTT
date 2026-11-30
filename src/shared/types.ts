// === Tipos completos para o D&D 5e ===

import type { Ability, Condition, Proficiency } from './abilityTypes';

// ---------- DE documents ==========

export type DocumentType =
  | 'actor'      // Personagens NPC/PC (fichas)
  | 'item'       // Itens (armaduras, armas, magias, tomos, feitiços)
  | 'scene'      // Cenas (mapas, tilesets, iluminação)
  | 'journal'    // Entradas de journal (bloco de narração)
  | 'playlist';  // Playlists de música ambiente

export const DOCUMENT_TYPES = ['actor', 'item', 'scene', 'journal', 'playlist'] as const;

// ---------- Actor (ficha de personagem) ==========

export type ActorType = 'npc' | 'character';

export interface ActorData {
  // Básico
  name: string;
  type: ActorType;
  level: number;
  xp: number;

  // Atributos D&D 5e
  abilities: {
    str: number;    // Força
    dex: number;    // Destreza
    con: number;    // Constituição
    int: number;    // Inteligência
    wis: number;    // Sabedoria
    cha: number;    // Carisma
  };

  // Salvaguardas
  saveProficiencies: Ability[];

  // Perícias (skill checks)
  skills: Partial<Record<string, Proficiency>>;

  // PVs e Classe
  class?: {
    name: string;
    level: number;
    hitDie?: 4 | 6 | 8 | 10 | 12;
  };
  hp: {
    max: number;
    value: number;
    temp: number;
  };

  // Salvaguardas contra a morte
  deathSaves: {
    successes: number;
    failures: number;
  };

  // Status
  inspiration: boolean;
  conditions: Condition[];
  exhaustion: number;

  // Efeitos ativos
  effects: Effect[];

  // Combatente
  combatant?: {
    initiative: number;
    defense?: number; // AC atual
  };

  // Token
  token?: {
    x: number;           // coordenada X
    y: number;           // coordenada Y
    scale: number;       // tamanho do token
  };

  // Camada
  layer?: 'token' | 'light' | 'object' | 'deco';

  // Data de criação e atualização
  createdAt: number;
  updatedAt: number;
}

export interface Effect {
  id: string;
  label: string;
  changes: EffectChange[];
  disabled?: boolean;
  duration?: EffectDuration;
}

export interface EffectChange {
  key: string;  // attack.all | attack.melee | etc.
  mode: 'bonus' | 'disadvantage' | 'autoFail' | 'autoSucceed';
  value?: string;
}

export interface EffectDuration {
  rounds?: number;
  seconds?: number;
  startTime?: number;
  startTimeLabel?: string;
}

// ---------- Item (armaduras, armas, magias, tomos, feitiços) ==========

export type ItemType =
  | 'weapon'       // Armas (acima furtiva, espada, arcano)
  | 'armor'        // Armaduras (couro, escudo)
  | 'magic_item'   // Itens mágicos
  | 'spell'        // Feitiço individual
  | 'class_feature' // Feature da classe
  | 'feat';        // Fenômeno

export interface ItemData {
  name: string;
  type: ItemType;
  description?: string;  // descrição textual

  // Dados de ataque
  attack?: {
    category: 'melee' | 'ranged' | 'spellcasting';
    weaponProperty?: string;
    damage?: {
      formula: string;
      ability?: 'str' | 'dex';
    };
    twoHandedBonus?: number;
  };

  // Dados de defesa
  defense?: {
    acBonus?: number;
    maxDexBonus?: number;
    stealthCheck?: boolean;
  };

  // Dados mágicos
  magic?: {
    rarity?: 'common' | 'uncommon' | 'rare' | 'veryRare' | 'legendary';
    requiresAttunement?: string;
    charges?: number;
    recharge?: string;
  };

  // Dados de casting
  casting?: {
    school?: string;
    level?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
    cast?: {
      components?: 'V' | 'S' | 'M' | 'V' | 'M';
      verbal?: boolean;
      somatic?: boolean;
      material?: boolean;
      materialComponents?: Record<string, string>;
      concentration?: boolean;
      duration?: string;
      range?: string;
      trigger?: string;
    };
    attack?: {
      type?: 'spell_attack' | 'saving_throw';
      ability?: Ability;
    };
    damage?: string;
  };

  execution?: {
    trigger?: 'start_of_turn' | 'on_use' | 'reaction';
    executor?: 'player' | 'gm';
    timed?: {
      actionPoints?: number;
      recharge?: string;
    };
  };

  createdAt: number;
  updatedAt: number;
}

// ---------- Scene (cena/mapa) ==========

export type SceneKind = 'map' | 'battlemap' | 'whiteboard' | 'table';

export interface SceneData {
  name: string;
  kind: SceneKind;

  // Mapa
  map?: {
    type: string | null;
    width: number;
    height: number;
    gridSize: number;
    tilesheet?: string;
    offsetX?: number;
    offsetY?: number;
  };

  // Layers
  layers: {
    token?: boolean;
    light?: boolean;
    object?: boolean;
    deco?: boolean;
    grid?: boolean;
    fog?: boolean;
  };

  // Lights
  lights?: LightData[];

  // Background
  background?: {
    image?: string;
    color?: string;
    opacity?: number;
  };

  // Compass
  compass?: {
    enabled: boolean;
    enableGrid: boolean;
    showNames: boolean;
    position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  };
}

export interface LightData {
  id: string;
  name: string;
  type: 'ambient' | 'light' | 'torch' | 'color' | 'other';
  radius?: number;
  distance?: number;
  rotation?: number;
  dim?: number;
  dimRadius?: number;
  colors?: {
    brighter?: string;
    dimmer?: string;
  };
  tint?: string;
  showInToken?: boolean;
  animatePulse?: boolean;
  pulseSpeed?: number;
  flickerIntensity?: number;
  sources?: {
    position: { x: number; y: number };
    color?: string;
  }[];
}

// ---------- Journal (bloco de narração) ==========

export type JournalSort = 'date' | 'manual';

export interface JournalData {
  name: string;
  type: 'header' | 'section' | 'entry';

  content?: string;
  _content?: string;

  image?: string;
  audio?: string;

  pagetarget?: string;
  links?: string[];
  index?: string[];

  flags?: Record<string, unknown>;
  rollMode?: 'public' | 'rollPrivate' | 'blind';

  folder?: string;
  isPrivate?: boolean;
  password?: string;

  sort: JournalSort;
  order: number;
  pwidth?: number;
  pheight?: number;

  pinned?: boolean;
  locked?: boolean;
  seepriv?: boolean;
  privateOwner?: string;
  overrides?: {
    sidebar?: boolean;
    dark?: boolean;
    light?: boolean;
  };
}

// ---------- Playlist ==========

export interface PlaylistData {
  name: string;
  type?: string;

  entries?: PlaylistEntry[];

  current?: { playlistEntryId: number; time: number; active: boolean };

  control?: boolean;
  repeat?: 'once' | 'all' | 'one';
  volume?: number;
}

export interface PlaylistEntry {
  name: string;
  relpath?: string;
  path?: string;
  start?: number;
  end?: number;

  instrument?: string;
  volume?: number;

  playing?: boolean;
  playProgress?: number;

  author?: string;
  playbackRate?: number;
  isPrivate?: boolean;
}

// ---------- Type Helpers ==========
// Reutiliza as funções de discriminação do protocol.ts
// export const isActor = (doc: VttDocument): doc is ActorDocument => doc.type === 'actor';
// export const isItem = (doc: VttDocument): doc is ItemDocument => doc.type === 'item';