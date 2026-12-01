// Run with a copy of the official SRD 5.2.1 PDF and Poppler's pdftotext.
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const path = require('node:path');

const pdf = process.argv[2];
if (!pdf) throw new Error('Use: node scripts/import-srd.cjs SRD_CC_v5.2.1.pdf');
const raw = execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', pdf, '-'], { encoding: 'utf8', maxBuffer: 8_000_000 });
const attribution = raw.slice(0, 5500);
if (!attribution.includes('System Reference Document 5.2.1')) throw new Error('Expected SRD 5.2.1.');
const lines = raw.replace(/\fSystem Reference Document 5\.2\.1\s*\r?\n\s*\d+\s*\r?\n/g, '\n')
  .replace(/\f\d+ System Reference Document 5\.2\.1\s*\r?\n/g, '\n')
  .split(/\r?\n/).map(line => line.trim());
const text = (lines) => lines.join(' ').replace(/([a-z])-\s+(?=[a-z])/g, '$1').replace(/\s+/g, ' ').trim();
const dice = (body) => [...new Set(Array.from(body.matchAll(/\b\d+d\d+(?: *[+-] *\d+)?\b/gi), m => m[0].replace(/ /g, '').toLowerCase()))];
const names = {
  Barbarian: 'Bárbaro', Bard: 'Bardo', Cleric: 'Clérigo', Druid: 'Druida', Fighter: 'Guerreiro', Monk: 'Monge',
  Paladin: 'Paladino', Ranger: 'Patrulheiro', Rogue: 'Ladino', Sorcerer: 'Feiticeiro', Warlock: 'Bruxo', Wizard: 'Mago',
};
const speciesNames = {
  Dragonborn: 'Draconato', Dwarf: 'Anão', Elf: 'Elfo', Gnome: 'Gnomo', Goliath: 'Golias',
  Halfling: 'Halfling', Human: 'Humano', Orc: 'Orc', Tiefling: 'Tiefling',
};
const subclassNames = {
  Barbarian: 'Path of the Berserker', Bard: 'College of Lore', Cleric: 'Life Domain', Druid: 'Circle of the Land',
  Fighter: 'Champion', Monk: 'Warrior of the Open Hand', Paladin: 'Oath of Devotion', Ranger: 'Hunter',
  Rogue: 'Thief', Sorcerer: 'Draconic Sorcery', Warlock: 'Fiend Patron', Wizard: 'Evoker',
};
const classKeys = Object.keys(names);
const classSections = classKeys.map(name => ({
  name,
  start: lines.findIndex(line => line === `Core ${name} Traits`),
  table: lines.findIndex(line => line === `${name} Features`),
}));
const speciesStart = lines.indexOf('Species Descriptions');
const spellColumns = { Bard: 9, Cleric: 9, Druid: 9, Paladin: 5, Ranger: 5, Sorcerer: 9, Wizard: 9 };
const resourceColumns = { Barbarian: 3, Bard: 12, Cleric: 12, Druid: 12, Fighter: 2, Monk: 3,
  Paladin: 7, Ranger: 7, Rogue: 1, Sorcerer: 12, Warlock: 5, Wizard: 11 };
const classes = classSections.map(({ name, start, table }, index) => {
  const end = classSections[index + 1]?.start - 1 || lines.indexOf('Character Origins', table);
  const rows = [];
  for (let i = table + 1; rows.length < 20 && i < table + 110; i++) {
    const match = /^(\d+) \+(\d+) +(.+)$/.exec(lines[i]);
    if (!match || Number(match[1]) !== rows.length + 1) continue;
    const [, level, bonus, tail] = match;
    const row = [tail];
    while (Number(level) < 20 && !/^\d+ \+\d+ /.test(lines[i + 1])) row.push(lines[++i]);
    const words = text(row).replace(/(\+\d+) ft\./g, '$1_ft.').split(' ');
    const columns = words.splice(-resourceColumns[name]);
    if (!columns.every(value => /^(?:--|—|\+?\d+(?:d\d+|_ft\.)?|d\d+)$/i.test(value))) {
      throw new Error(`Invalid columns for ${name} level ${level}: ${columns.join(', ')}`);
    }
    const resources = columns.join(' ').replace(/_ft\./g, ' ft.');
    const features = words.join(' ').replace(/^--$/, '—');
    const slotCount = spellColumns[name] || 0;
    rows.push({ level: Number(level), bonus: Number(bonus), features, resources,
      slots: slotCount ? columns.slice(-slotCount).map(value => Number(value) || 0) : [],
      pactSlots: name === 'Warlock' ? Number(columns.at(-2)) : undefined,
      pactCircle: name === 'Warlock' ? Number(columns.at(-1)) : undefined });
  }
  if (start < 0 || table < 0 || rows.length !== 20) throw new Error(`Missing class data: ${name} (${rows.length} rows).`);
  const classText = lines.slice(start, end);
  const hitDie = Number(classText.slice(0, 20).join(' ').match(/Hit Point Die D(\d+)/i)?.[1]);
  if (!hitDie) throw new Error(`Missing hit die: ${name}.`);
  const subclass = subclassNames[name];
  const subclassStart = classText.findIndex(line => line === subclass || line.startsWith(`${name} Subclass:`));
  if (subclassStart < 0) throw new Error(`Missing subclass: ${subclass}.`);
  const rules = classText.map((line, i) => /^Level \d+: .+/.test(line) ? i : -1).filter(i => i >= 0);
  const abilities = rules.map((offset, i) => {
    const [, level, title] = /^Level (\d+): (.+)/.exec(classText[offset]);
    const limit = rules[i + 1] ?? classText.length;
    const rest = classText.slice(offset + 1, offset < subclassStart ? Math.min(limit, subclassStart) : limit);
    const stop = rest.findIndex(line => /^\d+ \+\d+ |^(?:Cantrips|Level [1-9]) \(Level 0\)|Spell List$/.test(line));
    const body = text(rest.slice(0, stop >= 0 ? stop : undefined));
    return { level: Number(level), name: title, description: body, dice: dice(body),
      subclass: offset > subclassStart ? subclass : undefined };
  });
  return { name: names[name], english: name, hitDie, rows, abilities };
});
const speciesEnd = lines.indexOf('Feats', speciesStart);
const species = Object.keys(speciesNames).map((name, index, all) => {
  const start = lines.indexOf(name, speciesStart);
  const end = all[index + 1] ? lines.indexOf(all[index + 1], start + 1) : speciesEnd;
  if (start < 0 || end <= start) throw new Error(`Missing species: ${name}.`);
  const description = text(lines.slice(start + 1, end));
  return { name: speciesNames[name], english: name, description, dice: dice(description) };
});

const spellStart = lines.indexOf('Spell Descriptions');
const spellEnd = lines.indexOf('Rules Glossary', spellStart);
const spellLines = lines.slice(spellStart, spellEnd);
const starts = spellLines.flatMap((line, casting) => {
  if (!line.startsWith('Casting Time:')) return [];
  let heading = casting - 1;
  while (heading >= casting - 4 && !/^(?:Level \d+ |[A-Za-z]+ Cantrip\b)/.test(spellLines[heading])) heading--;
  if (heading < casting - 4) throw new Error(`Missing spell heading before ${line}.`);
  return [{ heading, casting }];
});
const spells = starts.map(({ heading, casting }, index) => {
  const end = starts[index + 1] ? starts[index + 1].heading - 1 : spellLines.length;
  const header = text(spellLines.slice(heading, casting));
  const classes = header.match(/\(([^)]+)\)/)?.[1].split(',').map(name => name.trim()) ?? [];
  const body = text(spellLines.slice(casting, end));
  const descriptionOffset = spellLines.findIndex((line, i) => i >= casting && i < end && line.startsWith('Duration:'));
  const name = spellLines[heading - 1];
  if (!name || descriptionOffset < 0) throw new Error(`Incomplete spell: ${name}.`);
  return {
    name, circle: Number(header.match(/^Level (\d+)/)?.[1] ?? 0), classes: classes.map(name => names[name] || name),
    requirements: text(spellLines.slice(casting, descriptionOffset + 1)),
    description: text(spellLines.slice(descriptionOffset + 1, end)),
    dice: dice(body), attack: /spell attack/i.test(body), save: /saving throw/i.test(body),
  };
});
if (spells.length !== 339 || new Set(spells.map(spell => spell.name)).size !== spells.length) {
  throw new Error(`Expected 339 distinct spells, extracted ${spells.length}.`);
}
const output = path.join(__dirname, '../src/server/srd-catalog.json');
writeFileSync(output, JSON.stringify({ classes, species, spells }) + '\n');
console.log(`SRD 5.2.1: ${classes.length} classes, ${species.length} species, ${spells.length} spells.`);

const creatureStart = lines.findIndex(line => /^Monsters A[-–]Z$/.test(line));
if (creatureStart < 0) throw new Error('Monster chapter not found.');
const creatureLines = lines.slice(creatureStart);
const blocks = creatureLines.flatMap((line, index) =>
  /^AC \d+ Initiative [+-]\d+ \(\d+\)$/.test(line.replace(/−/g, '-')) && /^HP \d+/.test(creatureLines[index + 1] ?? '') ? [index] : []);
const monsters = blocks.flatMap((index, i) => {
  const name = creatureLines[index - 2];
  const kind = creatureLines[index - 1];
  const next = blocks[i + 1];
  const paragraphs = creatureLines.slice(index + 2, next === undefined ? undefined : next - 2);
  const values = {};
  const saves = {};
  for (const line of paragraphs.slice(0, 12)) {
    for (const [, ability, score, , save] of line.matchAll(/\b(Str|Dex|Con|Int|Wis|Cha) (\d+) ([+−-]\d+) ([+−-]\d+)\b/g)) {
      values[ability] = Number(score);
      saves[ability] = Number(save.replace('−', '-'));
    }
  }
  const scores = ['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'].map(ability => values[ability]);
  if (scores.some(value => value === undefined)) return [];
  const [armor, initiative] = creatureLines[index].replace(/−/g, '-').match(/[+-]?\d+/g).map(Number);
  const [, hp, hitDice = ''] = creatureLines[index + 1].match(/^HP (\d+)(?: \((.+)\))?/);
  const [, speed = '0'] = (paragraphs.find(line => line.startsWith('Speed ')) ?? '').match(/^Speed (\d+)/) ?? [];
  const speedText = (paragraphs.find(line => line.startsWith('Speed ')) ?? '').replace(/^Speed /, '');
  const senses = (paragraphs.find(line => line.startsWith('Senses ')) ?? '').replace(/^Senses /, '');
  const cr = (paragraphs.find(line => line.startsWith('CR ')) ?? '').replace(/^CR /, '');
  const legendaryUses = paragraphs.find(line => line.startsWith('Legendary Action Uses: '))?.match(/^Legendary Action Uses: (\d+)(?: \((\d+) in Lair\))?/)?.slice(1).map(Number);
  const sections = ['Traits', 'Actions', 'Bonus Actions', 'Reactions', 'Legendary Actions', 'Lair Actions'];
  const actions = [];
  let section = '';
  let action;
  for (const line of paragraphs) {
    if (sections.includes(line)) { section = line; action = undefined; continue; }
    if (!section) continue;
    const title = line.match(/^([A-Z][^.]{1,62})\. (.+)$/);
    const continuation = /^(?:DC\b|\w+ Saving Throw\b|\w+ damage\b|Hit(?::|$| Points)|Failure\b|Success\b|On a\b|If\b|The\b|While\b|During\b|Each\b|Using a\b|At the\b|Legendary Action Uses\b|Half damage\b|Range\b)/i;
    if (title && !continuation.test(title[1])) {
      action = { section, name: title[1], parts: [title[2]] };
      actions.push(action);
    } else if (action && line) action.parts.push(line);
  }
  return [{
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), name, kind, armor, initiative,
    hp: Number(hp), hitDice, speed: Number(speed), speedText, scores, saves, senses, cr,
    legendaryUses: legendaryUses ? { normal: legendaryUses[0], lair: legendaryUses[1] || undefined } : undefined,
    stats: text(paragraphs.slice(0, paragraphs.findIndex(line => sections.includes(line)))),
    actions: actions.map(({ parts, ...action }) => ({ ...action, description: text(parts) })),
  }];
});
if (monsters.length < 300 || new Set(monsters.map(monster => monster.id)).size !== monsters.length) {
  throw new Error(`Unexpected monster count or duplicate IDs: ${monsters.length}.`);
}
writeFileSync(path.join(__dirname, '../src/server/srd-monsters.json'), JSON.stringify(monsters) + '\n');
console.log(`SRD 5.2.1: ${monsters.length} monster stat blocks.`);
