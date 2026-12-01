// Vocabulário conferido no Livro do Jogador 2024 em gameinfo.
export const spellNames: Record<string, string> = {
  "Acid Splash": "Bolha Ácida",
  "Aid": "Auxílio",
  "Alarm": "Alarme",
  "Alter Self": "Alterar-se",
  "Animal Friendship": "Amizade Animal",
  "Animal Messenger": "Mensageiro Animal",
  "Animate Dead": "Animar Mortos",
  "Animate Objects": "Animar Objetos",
  "Antimagic Field": "Campo Antimagia",
  "Banishment": "Banimento",
  "Barkskin": "Pele-Casca",
  "Bless": "Bênção",
  "Blindness/Deafness": "Cegueira/Surdez",
  "Blur": "Turvar",
  "Burning Hands": "Mãos Flamejantes",
  "Call Lightning": "Convocar Relâmpagos",
  "Calm Emotions": "Acalmar Emoções",
  "Charm Person": "Enfeitiçar Pessoa",
  "Clairvoyance": "Clarividência",
  "Cloudkill": "Névoa Mortal",
  "Color Spray": "Leque Cromático",
  "Command": "Comando",
  "Comprehend Languages": "Compreender Idiomas",
  "Cone of Cold": "Cone de Frio",
  "Confusion": "Confusão",
  "Counterspell": "Contramagia",
  "Create Food and Water": "Criar Comida e Água",
  "Cure Wounds": "Curar Ferimentos",
  "Darkness": "Escuridão",
  "Darkvision": "Visão no Escuro",
  "Daylight": "Luz do Dia",
  "Detect Magic": "Detectar Magia",
  "Detect Thoughts": "Detectar Pensamentos",
  "Dimension Door": "Porta Dimensional",
  "Disguise Self": "Disfarçar-se",
  "Dispel Magic": "Dissipar Magia",
  "Dissonant Whispers": "Sussurros Dissonantes",
  "Entangle": "Emaranhar",
  "Faerie Fire": "Fogo das Fadas",
  "False Life": "Vitalidade Vazia",
  "Feather Fall": "Queda Suave",
  "Find Familiar": "Convocar Familiar",
  "Fire Bolt": "Raio de Fogo",
  "Fireball": "Bola de Fogo",
  "Fly": "Voar",
  "Fog Cloud": "Névoa Obscurecente",
  "Guidance": "Orientação",
  "Guiding Bolt": "Raio Guia",
  "Healing Word": "Palavra Curativa",
  "Hold Person": "Paralisar Pessoa",
  "Invisibility": "Invisibilidade",
  "Light": "Luz",
  "Lightning Bolt": "Relâmpago",
  "Mage Armor": "Armadura Arcana",
  "Mage Hand": "Mãos Mágicas",
  "Magic Missile": "Mísseis Mágicos",
  "Mending": "Reparar",
  "Minor Illusion": "Ilusão Menor",
  "Mirror Image": "Reflexos",
  "Misty Step": "Passo Nebuloso",
  "Poison Spray": "Rajada de Veneno",
  "Prestidigitation": "Prestidigitação Arcana",
  "Ray of Frost": "Raio de Gelo",
  "Revivify": "Revivificar",
  "Sacred Flame": "Chama Sagrada",
  "Shield": "Escudo Arcano",
  "Shocking Grasp": "Toque Chocante",
  "Sleep": "Sono",
  "Speak with Animals": "Falar com Animais",
  "Thunderwave": "Onda Trovejante",
  "Wish": "Desejo",
  "Zone of Truth": "Zona da Verdade"
};

const materialDescriptions: Record<string, string> = {
  "powdered rhubarb leaf": "folha de ruibarbo em pó",
  "a drop of blood, a piece of flesh, and a pinch of bone dust": "uma gota de sangue, um pedaço de carne e uma pitada de pó de osso",
  "iron filings": "limalha de ferro",
  "a mix of vinegar and honey": "uma mistura de vinagre e mel",
  "an eggshell and a glove": "uma casca de ovo e uma luva",
  "gold dust worth 25+ GP, which the spell consumes": "pó de ouro que valha pelo menos 25 PO, consumido pela magia",
  "a miniature sword worth 250+ GP": "uma espada em miniatura que valha pelo menos 250 PO",
  "a small square of silk": "um pequeno quadrado de seda",
  "for each of the spell’s targets, one jacinth worth 1,000+ GP and one silver bar worth 100+ GP, all of which the spell consumes": "para cada alvo da magia, um jacinto que valha pelo menos 1.000 PO e uma barra de prata que valha pelo menos 100 PO, ambos consumidos pela magia",
  "specially marked sticks, bones, cards, or other divinatory tokens worth 25+ GP": "varetas, ossos, cartas ou outros objetos divinatórios especialmente marcados que valham pelo menos 25 PO",
  "an agate worth 1,000+ GP, which the spell consumes": "uma ágata que valha pelo menos 1.000 PO, consumida pela magia",
  "a pentacle": "um pentáculo",
  "a handful of bark": "um punhado de casca de árvore",
  "a key ring with no keys": "um chaveiro sem chaves",
  "a tentacle": "um tentáculo",
  "a Holy Symbol worth 5+ GP": "um símbolo sagrado que valha pelo menos 5 PO",
  "three silver pins": "três alfinetes de prata",
  "a diamond worth 50+ GP": "um diamante que valha pelo menos 50 PO",
  "the powder of a crushed black pearl worth 500+ GP": "pó de uma pérola negra triturada que valha pelo menos 500 PO",
  "a focus worth 100+ GP, either a jeweled horn for hearing or a glass eye for seeing": "um foco que valha pelo menos 100 PO, na forma de uma trompa adornada com joias para ouvir ou de um olho de vidro para ver",
  "a diamond worth 1,000+ GP, which the spell consumes, and a sealable vessel worth 2,000+ GP that is large enough to hold the creature being cloned": "um diamante que valha pelo menos 1.000 PO, consumido pela magia, e um recipiente selável que valha pelo menos 2.000 PO e comporte a criatura clonada",
  "incense": "incenso",
  "a small crystal or glass cone": "um pequeno cone de cristal ou vidro",
  "three nut shells": "três cascas de nozes",
  "a gem-encrusted statuette of yourself worth 1,500+ GP": "uma estatueta sua incrustada de gemas que valha pelo menos 1.500 PO",
  "ruby dust worth 50+ GP, which the spell consumes": "pó de rubi que valha pelo menos 50 PO, consumido pela magia",
  "a mixture of water and dust": "uma mistura de água e poeira",
  "burning incense": "incenso aceso",
  "a mix of water and sand": "uma mistura de água e areia",
  "one 150+ GP black onyx stone for each corpse": "uma pedra de ônix negro que valha pelo menos 150 PO para cada cadáver",
  "a paintbrush": "um pincel",
  "a dried carrot": "uma cenoura seca",
  "1 Copper Piece": "1 PC",
  "a lodestone and dust": "uma magnetita e um pouco de poeira",
  "powdered silver and iron": "prata e ferro em pó",
  "incense worth 25+ GP, which the spell consumes": "incenso que valha pelo menos 25 PO, consumido pela magia",
  "a handful of sand": "um punhado de areia",
  "fur or a feather": "pelo ou uma pena",
  "a silver whistle": "um apito de prata",
  "a drop of alcohol": "uma gota de álcool",
  "burning incense worth 10+ GP, which the spell consumes": "incenso aceso que valha pelo menos 10 PO, consumido pela magia",
  "a set of divination tools—such as cards or runes—worth 100+ GP": "um conjunto de instrumentos divinatórios, como cartas ou runas, que valha pelo menos 100 PO",
  "a sumac leaf": "uma folha de sumagre",
  "a cockatrice feather": "uma pena de cocatriz",
  "a drop of mercury": "uma gota de mercúrio",
  "ruby dust worth 1,000+ GP": "pó de rubi que valha pelo menos 1.000 PO",
  "ruby dust worth 1,500+ GP, which the spell consumes": "pó de rubi que valha pelo menos 1.500 PO, consumido pela magia",
  "a hummingbird feather": "uma pena de beija-flor",
  "a leather strap": "uma tira de couro",
  "a miniature crystal sphere": "uma esfera de cristal em miniatura",
  "a bit of gauze": "um pouco de gaze",
  "a diamond worth 5,000+ GP": "um diamante que valha pelo menos 5.000 PO",
  "2 Copper Pieces, which the spell consumes": "2 PC, consumidos pela magia",
  "a glass bead": "uma conta de vidro",
  "powdered diamond worth 200+ GP, which the spell consumes": "diamante em pó que valha pelo menos 200 PO, consumido pela magia",
  "a bit of pork rind or butter": "um pouco de torresmo ou manteiga",
  "diamond dust worth 100+ GP, which the spell consumes": "pó de diamante que valha pelo menos 100 PO, consumido pela magia",
  "a silver rod worth 10+ GP": "uma haste de prata que valha pelo menos 10 PO",
  "a legume seed": "uma semente de leguminosa",
  "incense worth 1,000+ GP, which the spell consumes": "incenso que valha pelo menos 1.000 PO, consumido pela magia",
  "a mushroom": "um cogumelo",
  "a shaving of licorice root": "uma lasca de raiz de alcaçuz",
  "a piece of iron and a flame": "um pedaço de ferro e uma chama",
  "a gem-encrusted bowl worth 1,000+ GP, which the spell consumes": "uma tigela incrustada de gemas que valha pelo menos 1.000 PO, consumida pela magia",
  "the petrified eye of a newt": "o olho petrificado de um tritão",
  "a tart and a feather": "uma torta e uma pena",
  "a straight piece of iron": "um pedaço reto de ferro",
  "a reliquary worth 1,000+ GP": "um relicário que valha pelo menos 1.000 PO",
  "a pinch of confetti": "uma pitada de confete",
  "a mitten": "uma luva sem separação dos dedos",
  "ink worth 10+ GP, which the spell consumes": "tinta que valha pelo menos 10 PO, consumida pela magia",
  "a statuette of the target worth 5,000+ GP": "uma estatueta do alvo que valha pelo menos 5.000 PO",
  "a locust": "um gafanhoto",
  "a sapphire worth 1,000+ GP": "uma safira que valha pelo menos 1.000 PO",
  "an eyelash in gum arabic": "um cílio em goma arábica",
  "a grasshopper’s hind leg": "uma pata traseira de gafanhoto",
  "incense worth 250+ GP, which the spell consumes, and four ivory strips worth 50+ GP each": "incenso que valha pelo menos 250 PO, consumido pela magia, e quatro tiras de marfim que valham pelo menos 50 PO cada",
  "a metal spring": "uma mola de metal",
  "a firefly or phosphorescent moss": "um vaga-lume ou musgo fosforescente",
  "a bit of fur and a crystal rod": "um pouco de pelo e uma haste de cristal",
  "fur from a bloodhound": "pelo de cão farejador",
  "a forked twig": "um graveto bifurcado",
  "a pinch of dirt": "uma pitada de terra",
  "a piece of cured leather": "um pedaço de couro curtido",
  "salt and powdered silver worth 100+ GP, which the spell consumes": "sal e prata em pó que valham pelo menos 100 PO, consumidos pela magia",
  "a gem, crystal, or reliquary worth 500+ GP": "uma gema, um cristal ou um relicário que valha pelo menos 500 PO",
  "jade dust worth 10+ GP, which the spell consumes": "pó de jade que valha pelo menos 10 PO, consumido pela magia",
  "a miniature door worth 15+ GP": "uma porta em miniatura que valha pelo menos 15 PO",
  "a bit of fleece": "um pouco de lã",
  "a snake’s tongue": "uma língua de serpente",
  "two lodestones": "duas magnetitas",
  "a copper wire": "um fio de cobre",
  "a moonseed leaf": "uma folha de menispermo",
  "a miniature shovel": "uma pá em miniatura",
  "a pinch of diamond dust worth 25+ GP, which the spell consumes": "uma pitada de pó de diamante que valha pelo menos 25 PO, consumida pela magia",
  "a pinch of sesame seeds": "uma pitada de sementes de gergelim",
  "ashes from burned mistletoe": "cinzas de visco queimado",
  "a jewel worth 1,000+ GP, which the spell consumes": "uma joia que valha pelo menos 1.000 PO, consumida pela magia",
  "a forked, metal rod worth 250+ GP and attuned to a plane of existence": "uma haste de metal bifurcada que valha pelo menos 250 PO e esteja sintonizada com um plano de existência",
  "a thin sheet of lead": "uma lâmina fina de chumbo",
  "jade dust worth 25+ GP": "pó de jade que valha pelo menos 25 PO",
  "a statuette of yourself worth 5+ GP": "uma estatueta sua que valha pelo menos 5 PO",
  "a flask of Holy Water worth 25+ GP, which the spell consumes": "um frasco de água benta que valha pelo menos 25 PO, consumido pela magia",
  "a diamond worth 500+ GP, which the spell consumes": "um diamante que valha pelo menos 500 PO, consumido pela magia",
  "a prayer wheel": "uma roda de orações",
  "rare oils worth 1,000+ GP, which the spell consumes": "óleos raros que valham pelo menos 1.000 PO, consumidos pela magia",
  "a glass sphere": "uma esfera de vidro",
  "a diamond worth 1,000+ GP, which the spell consumes": "um diamante que valha pelo menos 1.000 PO, consumido pela magia",
  "a lodestone and iron filings": "uma magnetita e limalha de ferro",
  "a diamond worth 300+ GP, which the spell consumes": "um diamante que valha pelo menos 300 PO, consumido pela magia",
  "a segment of rope": "um pedaço de corda",
  "a shard of glass from a mirror": "um caco de vidro de espelho",
  "a focus worth 1,000+ GP, such as a crystal ball, mirror, or water-filled font": "um foco que valha pelo menos 1.000 PO, como uma bola de cristal, um espelho ou uma pia cheia de água",
  "a chest, 3 feet by 2 feet by 2 feet, constructed from rare materials worth 5,000+ GP, and a Tiny replica of the chest made from the same materials worth 50+ GP": "um baú de 3 por 2 por 2 pés feito de materiais raros que valham pelo menos 5.000 PO e uma réplica Minúscula dos mesmos materiais que valha pelo menos 50 PO",
  "a pinch of talc": "uma pitada de talco",
  "gem dust worth 5,000+ GP, which the spell consumes": "pó de gemas que valha pelo menos 5.000 PO, consumido pela magia",
  "a jade circlet worth 1,500+ GP": "um diadema de jade que valha pelo menos 1.500 PO",
  "a chip of mica": "uma lasca de mica",
  "a prayer scroll": "um pergaminho de orações",
  "powdered ruby worth 1,500+ GP, which the spell consumes": "rubi em pó que valha pelo menos 1.500 PO, consumido pela magia",
  "a pinch of sand or rose petals": "uma pitada de areia ou pétalas de rosa",
  "a miniature umbrella": "um guarda-chuva em miniatura",
  "a drop of molasses": "uma gota de melaço",
  "a drop of bitumen and a spider": "uma gota de betume e uma aranha",
  "seven thorns": "sete espinhos",
  "a rotten egg": "um ovo podre",
  "soft clay": "argila macia",
  "a drop of honey": "uma gota de mel",
  "an object with the image of a dragon engraved on it worth 500+ GP": "um objeto que valha pelo menos 500 PO com uma imagem de dragão gravada",
  "a magnifying glass": "uma lupa",
  "a piece of sunstone": "um pedaço de pedra do sol",
  "powdered diamond worth 1,000+ GP, which the spell consumes": "diamante em pó que valha pelo menos 1.000 PO, consumido pela magia",
  "two eggs": "dois ovos",
  "rare inks worth 50+ GP, which the spell consumes": "tintas raras que valham pelo menos 50 PO, consumidas pela magia",
  "a crystal bead": "uma conta de cristal",
  "a miniature ziggurat": "um zigurate em miniatura",
  "a drop of mercury, a dollop of gum arabic, and a wisp of smoke": "uma gota de mercúrio, uma porção de goma arábica e um fio de fumaça",
  "diamonds worth 25,000+ GP, which the spell consumes": "diamantes que valham pelo menos 25.000 PO, consumidos pela magia",
  "mushroom powder worth 25+ GP, which the spell consumes": "pó de cogumelo que valha pelo menos 25 PO, consumido pela magia",
  "a weapon with which you have proficiency and that is worth 1+ CP": "uma arma com a qual você tenha proficiência e que valha pelo menos 1 PC",
  "a bit of string and of wood": "um pouco de barbante e de madeira",
  "a drop of bile": "uma gota de bile",
  "a piece of charcoal": "um pedaço de carvão",
  "a shard of glass": "um caco de vidro",
  "a piece of quartz": "um pedaço de quartzo",
  "a cube of granite": "um cubo de granito",
  "a handful of thorns": "um punhado de espinhos",
  "a pair of platinum rings worth 50+ GP each, which you and the target must wear for the duration": "um par de anéis de platina que valham pelo menos 50 PO cada, usados por você e pelo alvo durante toda a duração",
  "a short reed": "um junco curto",
  "a piece of cork": "um pedaço de cortiça",
  "a bit of spiderweb": "um pouco de teia de aranha",
  "a candle": "uma vela",
  "a fan and a feather": "um leque e uma pena",
  'a ball of bat guano and sulfur': 'uma bola de guano de morcego e enxofre',
  'a strip of white cloth': 'uma tira de tecido branco',
  'a caterpillar cocoon': 'um casulo de lagarta',
  'a yew leaf': 'uma folha de teixo',
  'bat fur and a piece of coal': 'pelo de morcego e um pedaço de carvão',
  'a bit of phosphorus': 'um pouco de fósforo',
  'a bit of phosphorus or a firefly': 'um pouco de fósforo ou um vaga-lume',
  'a ball of wax': 'uma bola de cera',
  'a drop of blood': 'uma gota de sangue',
  'a drop of water or a piece of ice': 'uma gota de água ou um pedaço de gelo',
  'a bit of bat fur': 'um pouco de pelo de morcego',
  'a sprig of mistletoe': 'um ramo de visco',
  mistletoe: 'visco',
  'a pinch of sulfur': 'uma pitada de enxofre',
  'a pinch of powdered iron': 'uma pitada de ferro em pó',
  'a pinch of soot and salt': 'uma pitada de fuligem e sal',
  'a pinch of colorful sand': 'uma pitada de areia colorida',
  'a feather': 'uma pena',
  'a white feather': 'uma pena branca',
  'a small feather or piece of down': 'uma pequena pena ou um pouco de penugem',
  'a pearl worth 100+ GP': 'uma pérola que valha pelo menos 100 PO',
  'a bell and silver wire': 'um sino e um fio de prata',
  'a fractured rock': 'uma rocha rachada',
  'a hot pepper': 'uma pimenta ardida',
  'a morsel of food': 'um pedaço de comida',
};

const castingDetails: Record<string, string> = {
  'Reaction, which you take when you see a creature within 60 feet of yourself casting a spell with Verbal, Somatic, or Material components':
    'Reação, quando você vê uma criatura a até 60 pés conjurar com componentes verbais, somáticos ou materiais',
  'Bonus Action, which you take immediately after hitting a creature with a weapon':
    'Ação bônus, imediatamente após acertar uma criatura com uma arma',
  'Reaction, which you take when you or a creature you can see within 60 feet of you falls':
    'Reação, quando você ou uma criatura que você vê a até 60 pés começa a cair',
  'Reaction, which you take in response to taking damage from a creature that you can see within 60 feet of yourself':
    'Reação, após sofrer dano de uma criatura que você vê a até 60 pés',
  'Action (Overgrowth) or 8 hours (Enrichment)': 'Ação (crescimento) ou 8 horas (enriquecimento)',
  'Reaction, which you take when you are hit by an attack roll or targeted by the Magic Missile spell':
    'Reação, quando um ataque acerta você ou quando você é alvo de Magic Missile',
  'Bonus Action, which you take immediately after hitting a target with a Melee weapon or an Unarmed Strike':
    'Ação bônus, imediatamente após acertar um alvo com uma arma corpo a corpo ou um ataque desarmado',
  'Bonus Action, which you take immediately after hitting a creature with a Melee weapon or an Unarmed Strike':
    'Ação bônus, imediatamente após acertar uma criatura com uma arma corpo a corpo ou um ataque desarmado',
};

export function spellRequirements(text: string, translated?: string): string {
  const localized = (value: string) => value
    .replace(/\bBonus Action\b/g, 'Ação bônus')
    .replace(/\bReaction\b/g, 'Reação')
    .replace(/\bAction\b/g, 'Ação')
    .replace(/\bSelf\b/g, 'Pessoal')
    .replace(/\bTouch\b/g, 'Toque')
    .replace(/\bSpecial\b/g, 'Especial')
    .replace(/\bSight\b/g, 'Até onde você consegue ver')
    .replace(/\bUnlimited\b/g, 'Ilimitado')
    .replace(/\bInstantaneous\b/g, 'Instantânea')
    .replace(/\bConcentration, up to\b/g, 'Concentração, até')
    .replace(/\bConcentration up to\b/g, 'Concentração, até')
    .replace(/\bUp to\b/g, 'Até')
    .replace(/\bUntil dispelled or triggered\b/gi, 'Até ser dissipada ou ativada')
    .replace(/\bUntil dispelled\b/g, 'Até ser dissipada')
    .replace(/\b(?:feet|foot)\b/g, 'pés')
    .replace(/\bminutes?\b/g, value => value.endsWith('s') ? 'minutos' : 'minuto')
    .replace(/\bhours?\b/g, value => value.endsWith('s') ? 'horas' : 'hora')
    .replace(/\bdays?\b/g, value => value.endsWith('s') ? 'dias' : 'dia')
    .replace(/\bor Ritual\b/g, 'ou ritual')
    .replace(/\bwhich you take when\b/gi, 'que você usa quando')
    .replace(/\brounds?\b/gi, value => value.endsWith('s') ? 'rodadas' : 'rodada')
    .replace(/\bmiles?\b/gi, value => value.endsWith('s') ? 'milhas' : 'milha');
  const fields = /^Casting Time: (.*?) Range: (.*?) Components?: (.*?) Duration: (.*)$/s.exec(text);
  if (!fields) return translated ?? localized(text);
  const [, time, range, components, duration] = fields;
  const material = components.match(/\((.*)\)$/s)?.[1];
  const translatedMaterial = translated?.match(/Componentes?:[^()]*\((.*?)\)\s*(?:· )?(?:Duração|Duración|Duration):/is)?.[1];
  const materialText = material ? materialDescriptions[material] ?? translatedMaterial ?? material : '';
  const ingredients = material ? components.slice(0, components.indexOf('(')).trim() + ' (' + materialText + ')' : components;
  return `Conjuração: ${castingDetails[time] ?? localized(time)} · Alcance: ${localized(range)} · Componentes: ${ingredients.replace(/\bGP\b/g, 'PO')} · Duração: ${localized(duration)}`;
}

/** Harmoniza fragmentos recorrentes que a tradução das descrições deixou no texto. */
export function reviseDescription(text: string): string {
  return text
    .replace(/\s+(?:O que (?:é(?: isso)?|você quer dizer)\?|Como assim\?).*$/i, '')
    .replace(/(?:\s+Não\.){2,}\s*$/i, '')
    .replace(/\b(?:Melee or Ranged Attack Roll|Melee Attack Roll|Ranged Attack Roll)\b/g, value =>
      value.startsWith('Melee or') ? 'Jogada de ataque corpo a corpo ou à distância'
        : value.startsWith('Melee') ? 'Jogada de ataque corpo a corpo' : 'Jogada de ataque à distância')
    .replace(/\bAttack Roll\b/gi, 'jogada de ataque')
    .replace(/\b(?:Saving Throw|Saving Throws)\b/gi, value => value.toLowerCase().endsWith('s') ? 'salvaguardas' : 'salvaguarda')
    .replace(/\bArmor Class\b/gi, 'Classe de Armadura')
    .replace(/\bHit Points?\b/gi, value => value.toLowerCase().endsWith('s') ? 'pontos de vida' : 'ponto de vida')
    .replace(/\bConditions?\b/g, value => value.endsWith('s') ? 'condições' : 'condição')
    .replace(/\b(?:Long|Short) Rest\b/g, value => value.startsWith('Long') ? 'descanso longo' : 'descanso curto')
    .replace(/\b(?:Bright|Dim) Light\b/g, value => value.startsWith('Bright') ? 'luz plena' : 'meia-luz')
    .replace(/\bDifficult Terrain\b/g, 'terreno difícil')
    .replace(/\b(?:Total|Half|Three-Quarters) Cover\b/g, value =>
      value.startsWith('Total') ? 'cobertura total' : value.startsWith('Half') ? 'meia cobertura' : 'cobertura de três quartos')
    .replace(/\bBonus Action\b/g, 'ação bônus')
    .replace(/\bConcentration\b/g, 'concentração')
    .replace(/\b(?:lançamento|lance) salvador\b/gi, 'salvaguarda')
    .replace(/\brolos de ataque\b/gi, 'jogadas de ataque')
    .replace(/\bIn-Conchated\b/gi, 'Incapacitado')
    .replace(/\bLuz Brillante\b/gi, 'luz plena')
    .replace(/\bTrigger:\s*/g, 'Gatilho: ')
    .replace(/\bResponse:\s*/g, 'Resposta: ')
    .replace(/\bHit:\s*/g, 'Acerto: ')
    .replace(/\b(?:Fail(?:ure|ed Save)|Success(?:ful Save)?):\s*/g, value => value.startsWith('Fail') ? 'Falha: ' : 'Sucesso: ');
}

export const featureDescriptions: Record<string, string> = {
  Rage: 'Você entra em fúria como ação bônus. Enquanto durar, tem resistência a dano contundente, cortante e perfurante, vantagem em testes e salvaguardas de Força e dano extra com ataques adequados de Força. Durante a fúria, você não pode conjurar nem manter concentração.',
  'Unarmored Defense': 'Define uma CA alternativa para quem estiver sem armadura. Bárbaros somam os modificadores de Destreza e Constituição a 10 e podem usar escudo. Monges somam Destreza e Sabedoria a 10 e precisam estar sem escudo.',
  'Weapon Mastery': 'Escolha armas que você saiba usar. Com elas, pode aplicar a propriedade de maestria indicada no equipamento. A quantidade de escolhas depende da classe e do nível.',
  'Reckless Attack': 'Ao fazer o primeiro ataque do seu turno, você pode ganhar vantagem nos ataques que usam Força até o fim desse turno. Ataques contra você ganham vantagem até o começo do seu próximo turno.',
  'Extra Attack': 'Permite fazer dois ataques ao usar a ação Atacar no seu turno. A progressão de Fighter prevê aumentos adicionais.',
  'Bardic Inspiration': 'Como ação bônus, conceda um dado de inspiração a uma criatura elegível. Ela pode usá-lo após falhar em um teste d20 e somar o resultado à rolagem. O tamanho do dado e a recuperação dos usos seguem o nível de Bard.',
  Spellcasting: 'Conjure magias usando o atributo da classe. A ficha define truques conhecidos, magias preparadas, espaços, bônus de ataque e CD das salvaguardas. Cada magia informa seus requisitos.',
  'Channel Divinity': 'Usa uma reserva de poder divino. A classe e a subclasse definem as opções que consomem esse recurso, sua recuperação e a CD quando há salvaguarda.',
  'Wild Shape': 'Use uma ação bônus e um uso da característica para assumir uma forma de besta conhecida dentro dos limites da classe. Consulte o nível de Druid para limites, usos e recuperação.',
  'Second Wind': 'Como ação bônus, gaste um uso para recuperar 1d10 + seu nível de Fighter em PV.',
  'Cunning Action': 'Você pode usar uma ação bônus para Disparar, Desengajar ou Esconder-se.',
  'Sneak Attack': 'Uma vez por turno, cause dano extra ao acertar com uma arma de acuidade ou à distância, se cumprir as condições de vantagem ou de aliado junto ao alvo. Os dados aumentam com o nível de Rogue.',
  'Action Surge': 'No seu turno, você pode gastar um uso e realizar uma ação adicional. Essa ação adicional não pode ser a ação Magia.',
  'Jack of All Trades': 'Some metade do bônus de proficiência, arredondada para baixo, aos testes de atributo que usem uma perícia em que você não tenha proficiência e que ainda não incluam seu bônus de proficiência.',
  'Fast Movement': 'Seu deslocamento aumenta em 10 pés enquanto você não estiver vestindo armadura pesada.',
  'Darkvision': 'Você enxerga em luz fraca como se fosse plena e no escuro como se fosse luz fraca, dentro do alcance indicado. No escuro, enxerga em tons de cinza.',
  'Danger Sense': 'Você tem vantagem em salvaguardas de Destreza enquanto puder usar essa característica. A condição Incapacitado impede o benefício.',
  'Feral Instinct': 'Você tem vantagem nas rolagens de iniciativa.',
  'Evasion': 'Quando um efeito permite uma salvaguarda de Destreza para sofrer metade do dano, você sofre zero dano se passar e metade se falhar. O benefício não funciona enquanto estiver Incapacitado.',
  'Expertise': 'Escolha entre suas perícias proficientes conforme a classe. O bônus de proficiência é dobrado nos testes que usarem as perícias escolhidas.',
  'Ability Score Improvement': 'Você recebe o talento Ability Score Improvement ou pode escolher outro talento para o qual cumpra os requisitos.',
  'Fighting Style': 'Escolha um talento de estilo de luta permitido pela classe. A ficha deve registrar o estilo escolhido e suas condições de uso.',
  'Arcane Recovery': 'Depois de um descanso curto, recupere espaços de magia gastos dentro do limite de níveis indicado pela classe. A característica tem limites para o círculo dos espaços recuperados e para sua frequência de uso.',
  'Unarmored Movement': 'Seu deslocamento aumenta enquanto estiver sem armadura e sem escudo. Consulte a tabela de Monk para o bônus do nível atual.',
  'Lay On Hands': 'Use uma ação bônus e pontos da sua reserva para restaurar PV a uma criatura tocada. A reserva máxima é cinco vezes seu nível de Paladin e volta após um descanso longo.',
  'Reliable Talent': 'Quando um teste de atributo usa uma perícia ou ferramenta em que você tenha proficiência, trate um resultado de 9 ou menos no d20 como 10.',
};

export const speciesDescriptions: Record<string, string> = {
  Dragonborn: 'Escolha a ancestralidade dracônica. Ela determina o tipo de dano do sopro e da resistência. O sopro tem forma e salvaguarda próprias. A espécie também adquire voo temporário conforme a progressão.',
  Dwarf: 'Tem Darkvision de 120 pés, resistência a veneno e vantagens contra a condição Envenenado. Ganha PV máximos adicionais conforme o nível e pode usar Stonecunning em contato com pedra.',
  Elf: 'Tem Darkvision, resistência a ser Enfeitiçado, uma perícia de sentidos à escolha e Trance. A linhagem concede benefícios adicionais, podendo alterar o alcance da visão, o deslocamento ou as magias.',
  Gnome: 'Tem Darkvision e vantagem em salvaguardas de Inteligência, Sabedoria e Carisma. A linhagem define as magias ou recursos adicionais.',
  Goliath: 'Tem deslocamento base de 35 pés. Escolha uma ancestralidade gigante para obter seu efeito, como deslocamento instantâneo ou dano adicional. Também tem recursos ligados ao tamanho e à capacidade de carga.',
  Halfling: 'Pode repetir certos resultados naturais de 1 em testes d20, tem vantagem para evitar ou encerrar a condição Amedrontado e pode atravessar o espaço de criaturas maiores.',
  Human: 'Recebe inspiração heroica após descanso longo, uma proficiência em perícia à escolha e um talento de origem à escolha.',
  Orc: 'Tem Darkvision de 120 pés, pode usar uma ação bônus para Disparar e ganhar PV temporários, e pode ficar com 1 PV em vez de cair a 0 em certas circunstâncias.',
  Tiefling: 'Tem Darkvision. Seu legado ínfero determina resistência e magias concedidas, e você escolhe o atributo de conjuração usado pelo legado.',
};

export const spellDescriptions: Record<string, string> = {
  Aid: 'Escolha até três criaturas dentro do alcance. Cada uma ganha 5 PV atuais e máximos pela duração. Cada círculo acima do segundo acrescenta mais 5 PV.',
  Bane: 'Até três criaturas visíveis fazem uma salvaguarda de Carisma. Quem falhar subtrai 1d4 de suas jogadas de ataque e salvaguardas pela duração. Espaços superiores permitem alvos adicionais.',
  Bless: 'Escolha até três criaturas dentro do alcance. Pela duração, cada uma soma 1d4 às suas jogadas de ataque e salvaguardas. Cada círculo acima do primeiro permite mais um alvo.',
  Darkness: 'Crie escuridão mágica numa esfera de 15 pés ao redor de um ponto ou numa emanação de 15 pés que acompanha um objeto elegível. Darkvision e luz não mágica não atravessam o efeito. Uma cobertura opaca bloqueia a escuridão de um objeto. A sobreposição com luz criada por magia de até segundo círculo dissipa a magia que criou a luz.',
  Fly: 'Toque uma criatura voluntária para conceder deslocamento de voo de 60 pés e a capacidade de pairar. Quando o efeito termina, um alvo no ar cai se não puder deter a queda. Cada círculo acima do terceiro permite mais um alvo.',
  Haste: 'Um alvo voluntário e visível dobra o deslocamento, recebe +2 na CA e vantagem nas salvaguardas de Destreza. Pode fazer uma ação adicional nos turnos, limitada a um ataque, Disparar, Desengajar, Esconder-se ou Utilizar. Ao terminar, fica Incapacitado e com deslocamento zero até o fim do próximo turno.',
  Invisibility: 'A criatura tocada fica Invisível até o fim da magia. O efeito nela termina ao fazer uma jogada de ataque, causar dano ou conjurar. Cada círculo acima do segundo acrescenta um alvo.',
  'Lightning Bolt': 'Uma linha de 100 pés de comprimento por 5 pés de largura parte de você. Cada criatura na linha faz salvaguarda de Destreza e sofre 8d6 elétrico se falhar, ou metade se passar. Cada círculo acima do terceiro acrescenta 1d6.',
  'Guiding Bolt': 'Faça um ataque mágico à distância. No acerto, cause 4d6 radiante. A próxima jogada de ataque contra o alvo antes do fim de seu próximo turno tem vantagem. Cada círculo acima do primeiro acrescenta 1d6.',
  'Sacred Flame': 'Uma criatura visível faz salvaguarda de Destreza ou sofre 1d8 radiante. Meia cobertura ou cobertura de três quartos não ajuda nessa salvaguarda. O dano aumenta nos níveis 5, 11 e 17.',
  'Minor Illusion': 'Crie um som ou a imagem de um objeto. A imagem carece de efeitos sensoriais além da visão. Uma criatura pode usar a ação Estudar e fazer um teste de Investigação contra sua CD para reconhecer a ilusão. Interação física também denuncia a imagem.',
  'Mage Hand': 'Crie uma mão espectral que manipula objetos, recipientes ou portas destrancadas. Controle-a novamente com a ação Magia. Ela pode se mover até 30 pés com essa ação, carrega até 10 libras e desaparece se ficar a mais de 30 pés de você.',
  Mending: 'Conserte uma ruptura ou rasgo de até 1 pé em um objeto tocado. Funciona no reparo físico de itens mágicos, sem restaurar a magia deles.',
  Prestidigitation: 'Crie um efeito menor, como um estímulo sensorial inofensivo, acender ou apagar uma chama pequena, limpar ou sujar um objeto, mudar temporariamente sua temperatura ou sabor, fazer uma marca ou criar uma pequena bugiganga ou imagem. Pode manter até três efeitos não instantâneos.',
  'Poison Spray': 'Faça um ataque mágico à distância. No acerto, cause 1d12 venenoso. O dano aumenta nos níveis 5, 11 e 17.',
  'Speak with Animals': 'Pela duração, você pode compreender e falar com Bestas e usar com elas as perícias da ação Influenciar. Elas podem descrever criaturas e lugares próximos a partir do que perceberam recentemente.',
  'Shield of Faith': 'Uma criatura à sua escolha dentro do alcance recebe +2 na CA pela duração.',
  'Spiritual Weapon': 'Crie uma arma espectral. Faça imediatamente um ataque mágico corpo a corpo contra uma criatura a até 5 pés dela. Um acerto causa 1d8 + seu modificador de conjuração de força. Em turnos seguintes, uma ação bônus permite mover a arma até 20 pés e repetir o ataque.',
  Sleep: 'Criaturas escolhidas numa esfera de 5 pés fazem salvaguarda de Sabedoria. Quem falha fica Incapacitado até o fim do próximo turno e repete a salvaguarda. Uma segunda falha deixa o alvo Inconsciente. Dano ou uma ação de alguém próximo para acordá-lo encerra o efeito nele. Criaturas que não dormem ou imunes a Encantado são inelegíveis.',
  Fireball: 'Escolha um ponto no alcance. Cada criatura na esfera de 20 pés faz uma salvaguarda de Destreza. Sofre 8d6 de fogo se falhar, ou metade se passar. Cada círculo acima do terceiro acrescenta 1d6.',
  'Acid Splash': 'Escolha um ponto no alcance. Cada criatura na esfera de 5 pés faz uma salvaguarda de Destreza. Uma falha causa 1d6 de ácido. A quantidade de dados aumenta nos níveis 5, 11 e 17.',
  'Cure Wounds': 'Toque uma criatura para que recupere 2d8 + seu modificador de conjuração em PV. Cada círculo acima do primeiro acrescenta 2d8 à cura.',
  Shield: 'Quando for atingido por um ataque ou se tornar alvo de Magic Missile, use sua reação. Você ganha +5 na CA até o começo do seu próximo turno, inclusive contra o ataque que disparou a reação, e fica imune ao dano de Magic Missile nesse período.',
  'Mage Armor': 'Toque uma criatura voluntária sem armadura. A CA base dela passa a ser 13 + o modificador de Destreza. A magia termina se o alvo vestir armadura.',
  Guidance: 'Toque uma criatura voluntária e escolha uma perícia. Enquanto durar a magia, ela soma 1d4 aos testes de atributo que usem a perícia escolhida.',
  'Detect Magic': 'Enquanto durar a magia, você percebe a presença de efeitos mágicos próximos. Pode usar a ação Magia para observar a aura em uma criatura ou objeto visível e identificar a escola quando aplicável. Certas barreiras impedem a detecção.',
  'Magic Missile': 'Três dardos atingem criaturas visíveis no alcance e causam 1d4 + 1 de dano de força por dardo. Você pode concentrar os dardos em um alvo ou distribuí-los. Espaços superiores acrescentam dardos.',
  'Misty Step': 'Como ação bônus, teletransporte-se até 30 pés para um espaço desocupado que consiga ver.',
  'Hold Person': 'Escolha um Humanoide visível. Se falhar na salvaguarda de Sabedoria, fica Paralisado enquanto durar a magia. Ele pode repetir a salvaguarda ao fim de cada turno. Espaços superiores permitem escolher alvos adicionais.',
  'Feather Fall': 'Use sua reação quando você ou uma criatura próxima cair. Escolha até cinco criaturas em queda. Elas caem mais devagar e, se aterrissarem antes de a magia terminar, evitam o dano da queda e pousam de pé.',
  'Light': 'Toque um objeto para fazê-lo brilhar. A luz pode ter a cor escolhida e pode ser coberta por material opaco.',
  'Eldritch Blast': 'Faça um ataque mágico à distância. Cada raio que acertar causa 1d10 de força. A magia ganha raios nos níveis 5, 11 e 17. Faça uma rolagem de ataque para cada raio.',
  'Ray of Frost': 'Faça um ataque mágico à distância. No acerto, o alvo sofre 1d8 de frio e perde 10 pés de deslocamento até o começo do seu próximo turno. O dano aumenta nos níveis 5, 11 e 17.',
  Counterspell: 'Use sua reação ao ver uma criatura no alcance conjurar com componentes perceptíveis. A criatura faz uma salvaguarda de Constituição. Em caso de falha, a conjuração é interrompida e, se ela usou um espaço, esse espaço não é gasto.',
  'Zone of Truth': 'Cria uma esfera que dificulta mentiras deliberadas. Criaturas que entram ou começam o turno nela fazem uma salvaguarda de Carisma. Você sabe quem falhou. Quem falha ainda pode ficar em silêncio ou evitar responder diretamente.',
};
