import type { RuleFeature } from '../shared/protocol';

// Resumos próprios para consulta. Os efeitos que dependem da cena são resolvidos pela mesa.
const additional: Record<string, string> = {
  Barbarian: `
Path of the Wild Heart
3|Animal Speaker|Fale com animais e use sentidos de fera através dos rituais concedidos.
3|Rage of the Wilds|Ao entrar em Fúria, escolha proteção do urso, mobilidade da águia ou apoio do lobo a aliados.
6|Aspect of the Wilds|Após um descanso longo, escolha visão no escuro, escalada ou natação conforme o aspecto.
10|Nature Speaker|Pode conjurar Commune with Nature como ritual.
14|Power of the Wilds|A Fúria oferece opções de voo, pressão sobre inimigos próximos ou derrubar um alvo atingido.
Path of the World Tree
3|Vitality of the Tree|A Fúria concede PV temporários ao bárbaro e pode proteger aliados próximos.
6|Branches of the Tree|Use uma reação para tentar trazer uma criatura até perto de você com os galhos.
10|Battering Roots|Aumente o alcance dos ataques com armas apropriadas e acrescente Push ou Topple.
14|Travel Along the Tree|Teleporte-se ao entrar em Fúria e durante ela, com opção de transportar aliados.
Path of the Zealot
3|Divine Fury|O primeiro acerto apropriado no seu turno durante a Fúria causa dano divino extra.
3|Warrior of the Gods|Ganhe dados extras de cura pessoal, repostos em descanso longo.
6|Fanatical Focus|Durante a Fúria, pode repetir uma salvaguarda que falhou e acrescentar o bônus de dano da Fúria.
10|Zealous Presence|Uma ação bônus inspira aliados próximos, dando vantagem a ataques e salvaguardas por breve tempo.
14|Rage of the Gods|Assuma uma forma divina durante a Fúria, com voo, resistências e uma reação protetora.`,
  Bard: `
College of Dance
3|Dazzling Footwork|Sem armadura ou escudo, ganha defesa e opções de golpes desarmados ligadas à Inspiração de Bardo.
6|Inspiring Movement|Pode gastar Inspiração para reagir à aproximação de um inimigo e mover-se com um aliado.
6|Tandem Footwork|Ao rolar iniciativa, pode gastar Inspiração para melhorar o resultado do grupo.
14|Leading Evasion|Reduz dano de certos efeitos de Destreza e pode estender a proteção a um aliado próximo.
College of Glamour
3|Beguiling Magic|Recebe Charm Person e Mirror Image; conjurar certos feitiços pode amedrontar ou enfeitiçar.
3|Mantle of Inspiration|Gasta Inspiração para conceder PV temporários e permitir que aliados se desloquem.
6|Mantle of Majesty|Recebe Command e pode usá-la repetidamente em ação bônus enquanto mantém o manto.
14|Unbreakable Majesty|Assume uma presença protetora que pode impedir ataques de quem falha na salvaguarda.
College of Valor
3|Combat Inspiration|A inspiração pode aumentar o dano de um ataque ou a CA contra um ataque.
3|Martial Training|Concede treinamento em armaduras médias, escudos e armas marciais.
6|Extra Attack|Faça dois ataques com a ação Atacar e pode substituir um deles por um truque apropriado.
14|Battle Magic|Após conjurar uma magia que custa uma ação, pode atacar com arma em ação bônus.`,
  Cleric: `
Light Domain
3|Light Domain Spells|Recebe magias de domínio ligadas à luz, fogo e revelação nos níveis indicados.
3|Radiance of the Dawn|Canalize Divindade para dissipar escuridão mágica e ferir criaturas com luz.
3|Warding Flare|Use uma reação para impor desvantagem a um ataque que possa ver.
6|Improved Warding Flare|Melhora a proteção do clarão e recupera usos com descanso curto.
17|Corona of Light|Emita luz intensa que torna certas salvaguardas inimigas contra suas magias mais difíceis.
Trickery Domain
3|Trickery Domain Spells|Recebe magias de domínio voltadas a disfarce, engano e deslocamento.
3|Blessing of the Trickster|Concede vantagem em Furtividade a uma criatura escolhida.
3|Invoke Duplicity|Canalize Divindade para criar uma duplicata ilusória que ajuda na conjuração e em ataques.
6|Trickster’s Transposition|Pode trocar de posição com a duplicata em situações previstas pela característica.
17|Improved Duplicity|A duplicata oferece mais apoio ofensivo e pode restaurar PV ao terminar.
War Domain
3|War Domain Spells|Recebe magias de domínio que apoiam ataques, proteção e combate.
3|Guided Strike|Canalize Divindade para somar +10 a um ataque nas condições da característica.
3|War Priest|Pode realizar ataques de arma ou golpes desarmados em ação bônus com usos limitados.
6|War God’s Blessing|Pode conjurar Shield of Faith ou Spiritual Weapon usando Canalizar Divindade.
17|Avatar of Battle|Ganha resistência a dano contundente, perfurante e cortante.`,
  Druid: `
Circle of the Moon
3|Circle Forms|Melhora as formas de combate da Forma Selvagem, seus limites, proteção e PV temporários.
3|Circle of the Moon Spells|Recebe magias do círculo e pode conjurar essas magias em Forma Selvagem.
6|Improved Circle Forms|Os ataques em forma podem causar dano radiante, e a forma melhora a defesa de Constituição.
10|Moonlight Step|Teleporte-se em ação bônus e favoreça seu próximo ataque.
14|Lunar Form|Melhora o dano radiante em forma e pode levar outra criatura em Moonlight Step.
Circle of the Sea
3|Circle of the Sea Spells|Recebe magias temáticas de mar, gelo e tempestades.
3|Wrath of the Sea|Transforme um uso de Forma Selvagem em emanação que causa dano de frio e pode empurrar uma criatura.
6|Aquatic Affinity|Ganha natação e aumenta o alcance da emanação.
10|Stormborn|Enquanto a emanação está ativa, concede voo e resistências ligadas a tempestades.
14|Oceanic Gift|Pode colocar a emanação protetora em uma criatura aliada.
Circle of the Stars
3|Star Map|O mapa estelar serve de foco e concede Guidance e usos de Guiding Bolt.
3|Starry Form|Gaste Forma Selvagem para assumir uma constelação focada em ataques, cura ou concentração.
6|Cosmic Omen|Após um descanso longo, pode influenciar uma rolagem próxima com um presságio.
10|Twinkling Constellations|Melhora as constelações e permite trocar entre elas durante a forma.
14|Full of Stars|A forma estelar passa a resistir a dano contundente, perfurante e cortante.`,
  Fighter: `
Battle Master
3|Combat Superiority|Escolha manobras e use dados de superioridade para modificar ações e ataques.
3|Student of War|Recebe treinamento adicional em ferramenta artesanal e perícia.
7|Know Your Enemy|Pode descobrir imunidades, resistências e vulnerabilidades de uma criatura.
10|Improved Combat Superiority|Aumenta para d10 os dados de superioridade.
15|Relentless|Pode empregar uma manobra com dado menor sem gastar um dado de superioridade nas condições do recurso.
18|Ultimate Combat Superiority|Aumenta para d12 os dados de superioridade.
Eldritch Knight
3|Spellcasting|Escolhe truques e magias de Mago e usa Inteligência para conjurá-las.
3|War Bond|Cria vínculo com armas que pode chamar para a mão em ação bônus.
7|War Magic|Pode substituir um ataque da ação Atacar por um truque apropriado.
10|Eldritch Strike|Um acerto com arma pode impor desvantagem na próxima salvaguarda do alvo contra sua magia.
15|Arcane Charge|Pode se teleportar ao usar Action Surge.
18|Improved War Magic|Pode substituir ataques por uma magia de Mago elegível.
Psi Warrior
3|Psionic Power|Dados psiônicos permitem proteger, complementar ataques e mover objetos ou criaturas.
7|Telekinetic Adept|Ganha mobilidade psiônica e pode empurrar ou derrubar com um golpe psiônico.
10|Guarded Mind|Resiste a dano psíquico e pode encerrar medo ou encanto com um dado psiônico.
15|Bulwark of Force|Concede cobertura parcial a criaturas escolhidas.
18|Telekinetic Master|Pode usar Telekinesis e fazer um ataque com arma em ação bônus enquanto a mantém.`,
  Monk: `
Warrior of Mercy
3|Implements of Mercy|Ganha proficiências de cura e percepção, além de uma máscara.
3|Hand of Healing|Pode gastar Foco para curar uma criatura com um toque.
3|Hand of Harm|Pode gastar Foco para adicionar dano necrótico a um golpe desarmado.
6|Physician’s Touch|A cura remove condições específicas e a mão de dano pode envenenar.
11|Flurry of Healing and Harm|Integra as mãos de cura e dano a Flurry of Blows.
17|Hand of Ultimate Mercy|Pode gastar Foco para trazer de volta uma criatura morta recentemente.
Warrior of Shadow
3|Shadow Arts|Pode criar escuridão com Foco, ver através dela e recebe recursos de ilusão e visão.
6|Shadow Step|Teleporte-se entre áreas sombrias e favoreça um ataque seguinte.
11|Improved Shadow Step|Gaste Foco para flexibilizar a condição de sombras e fazer um golpe após o teleporte.
17|Cloak of Shadows|Gaste Foco para ganhar invisibilidade e outros benefícios enquanto está nas sombras.
Warrior of the Elements
3|Elemental Attunement|Gaste Foco para ampliar o alcance dos golpes e escolher dano elemental.
3|Manipulate Elements|Recebe Elementalism como truque.
6|Elemental Burst|Gaste Foco para liberar uma explosão elemental em área.
11|Stride of the Elements|Enquanto sintonizado, ganha deslocamentos de voo e natação.
17|Elemental Epitome|A sintonia concede resistência, deslocamento melhorado e dano adicional em condições próprias.`,
  Paladin: `
Oath of the Ancients
3|Oath of the Ancients Spells|Recebe magias de juramento voltadas à natureza, proteção e viagem.
3|Nature’s Wrath|Canalize Divindade para tentar prender criaturas próximas com forças naturais.
7|Aura of Warding|A aura protege contra dano necrótico, psíquico e radiante.
15|Undying Sentinel|Pode permanecer consciente ao chegar a zero PV e ganha proteção contra envelhecimento.
20|Elder Champion|Assume uma forma protetora com cura, conjuração veloz e pressão nas salvaguardas.
Oath of Glory
3|Oath of Glory Spells|Recebe magias de juramento voltadas a desempenho e heroísmo.
3|Inspiring Smite|Após usar Divine Smite, pode distribuir PV temporários.
3|Peerless Athlete|Canalize Divindade para melhorar capacidades atléticas durante um período.
7|Aura of Alacrity|A aura melhora o deslocamento nas situações previstas pelo recurso.
15|Glorious Defense|Use uma reação para melhorar a CA contra um ataque e talvez contra-atacar.
20|Living Legend|Assume uma forma heroica que melhora interações, ataques e salvaguardas.
Oath of Vengeance
3|Oath of Vengeance Spells|Recebe magias de perseguição, controle e ataque.
3|Vow of Enmity|Canalize Divindade para ganhar vantagem contra um inimigo escolhido.
7|Relentless Avenger|Pode se mover após acertar um ataque de oportunidade e impedir o avanço do alvo.
15|Soul of Vengeance|Pode reagir com ataque contra o alvo do voto quando ele ataca.
20|Avenging Angel|Assume forma alada com uma aura que pode amedrontar inimigos.`,
  Ranger: `
Beast Master
3|Primal Companion|Escolha uma besta primordial terrestre, aquática ou aérea e comande suas ações.
7|Exceptional Training|Amplia as ações possíveis do companheiro e permite dano de força.
11|Bestial Fury|O companheiro pode atacar mais vezes e se beneficiar da marca do caçador.
15|Share Spells|Magias pessoais apropriadas também podem afetar a besta próxima.
Fey Wanderer
3|Dreadful Strikes|Adiciona dano psíquico a acertos com arma sob as condições do recurso.
3|Fey Wanderer Spells|Recebe magias adicionais associadas à influência feérica.
3|Otherworldly Glamour|Soma Sabedoria a testes de Carisma e ganha uma perícia social à escolha.
7|Beguiling Twist|Ganha defesa contra encanto e medo e pode redirecionar um efeito.
11|Fey Reinforcements|Recebe Summon Fey e ganha uma forma adicional de conjurá-la.
15|Misty Wanderer|Pode usar Misty Step sem espaço em usos limitados e levar um aliado.
Gloom Stalker
3|Dread Ambusher|Melhora iniciativa e mobilidade inicial e concede um ataque com dano psíquico extra em usos limitados.
3|Gloom Stalker Spells|Recebe magias adicionais de ocultação, medo e sombras.
3|Umbral Sight|Aprimora a visão no escuro e a furtividade contra criaturas que dependem dela.
7|Iron Mind|Ganha proficiência em uma salvaguarda mental.
11|Stalker’s Flurry|Melhora a emboscada com opções de ataque adicional ou medo.
15|Shadowy Dodge|Use uma reação para impor desvantagem a um ataque e se teleportar.`,
  Rogue: `
Arcane Trickster
3|Spellcasting|Escolhe truques e magias de Mago e usa Inteligência para conjurá-los.
3|Mage Hand Legerdemain|Pode controlar uma mão mágica invisível e realizar certos truques com ela.
9|Magical Ambush|Um alvo que não o vê tem dificuldade na salvaguarda contra sua magia naquele turno.
13|Versatile Trickster|Pode usar a mão mágica para estender o efeito de Trip nas condições do recurso.
17|Spell Thief|Pode reagir a uma magia para tentar bloquear o efeito e tomar temporariamente seu uso.
Assassin
3|Assassinate|Favorece a iniciativa e o ataque contra criaturas que ainda não agiram no primeiro turno do combate.
3|Assassin’s Tools|Ganha proficiência com kit de disfarce e kit de envenenador.
9|Infiltration Expertise|Aprimora a imitação e a infiltração durante viagens.
13|Envenom Weapons|Melhora o dano ligado à opção Poison do Cunning Strike.
17|Death Strike|No começo do combate, um ataque apropriado pode causar dano dobrado caso o alvo falhe na salvaguarda.
Soulknife
3|Psionic Power|Dados psiônicos apoiam testes proficientes e comunicação telepática.
3|Psychic Blades|Manifesta lâminas psíquicas e pode atacar com uma segunda lâmina em ação bônus.
9|Soul Blades|Gasta energia psiônica para ajudar um ataque a acertar ou para se teleportar.
13|Psychic Veil|Pode ficar invisível temporariamente, sujeito às condições do recurso.
17|Rend Mind|Um acerto apropriado pode atordoar o alvo que falhar na salvaguarda.`,
  Sorcerer: `
Aberrant Sorcery
3|Psionic Spells|Recebe magias adicionais de influência mental e poderes alienígenas.
3|Telepathic Speech|Pode estabelecer comunicação telepática com outra criatura.
6|Psionic Sorcery|Pode conjurar magias psiônicas gastando Pontos de Feitiçaria em vez de espaços.
6|Psychic Defenses|Ganha resistência psíquica e vantagem contra medo e encanto.
14|Revelation in Flesh|Gaste Pontos de Feitiçaria para adquirir adaptações temporárias.
18|Warping Implosion|Teleporte-se e puxe criaturas próximas do ponto de partida, causando dano de força.
Clockwork Sorcery
3|Clockwork Spells|Recebe magias adicionais ligadas à ordem e proteção.
3|Restore Balance|Use uma reação para neutralizar vantagem ou desvantagem em uma rolagem próxima.
6|Bastion of Law|Gasta Pontos de Feitiçaria para criar uma proteção que reduz dano.
14|Trance of Order|Entra em transe que protege contra vantagem inimiga e melhora resultados baixos.
18|Clockwork Cavalcade|Invoca uma área que pode curar, reparar objetos e encerrar determinados efeitos mágicos.
Wild Magic Sorcery
3|Wild Magic Surge|A conjuração pode desencadear um resultado imprevisível da tabela de magia selvagem.
3|Tides of Chaos|Pode ganhar vantagem em uma rolagem e recarregar com a magia selvagem.
6|Bend Luck|Gaste Pontos de Feitiçaria e uma reação para influenciar uma rolagem de outra criatura.
14|Controlled Chaos|Quando surge magia selvagem, role duas vezes e escolha um resultado.
18|Tamed Surge|Pode escolher um efeito de magia selvagem elegível em vez de depender da rolagem.`,
  Warlock: `
Archfey Patron
3|Archfey Spells|Recebe magias de patrono ligadas a encanto, ilusão e fuga.
3|Steps of the Fey|Recebe usos de Misty Step e escolhe efeitos adicionais ao teleportar.
6|Misty Escape|Pode teleportar em reação a dano e ganha novas opções para Misty Step.
10|Beguiling Defenses|Ganha proteção contra encanto e pode reagir contra um atacante.
14|Bewitching Magic|Pode combinar determinadas magias de encanto ou ilusão com Misty Step.
Celestial Patron
3|Celestial Spells|Recebe magias adicionais de cura, luz e proteção.
3|Healing Light|Usa uma reserva de dados para curar como ação bônus.
6|Radiant Soul|Resiste a dano radiante e melhora determinadas magias de fogo ou luz.
10|Celestial Resilience|Distribui PV temporários quando usa recuperação mágica ou termina descanso adequado.
14|Searing Vengeance|Ao receber uma salvaguarda contra morte, pode se erguer e liberar luz nociva.
Great Old One Patron
3|Awakened Mind|Estabelece comunicação telepática com criaturas próximas.
3|Great Old One Spells|Recebe magias de influência psíquica e realidade distorcida.
3|Psychic Spells|Pode mudar o dano de magias de Bruxo para psíquico e conjurar certas escolas discretamente.
6|Clairvoyant Combatant|O vínculo telepático pode favorecer seus ataques e prejudicar ataques do alvo.
10|Eldritch Hex|Melhora Hex e permite explorar a salvaguarda do atributo escolhido.
10|Thought Shield|Protege pensamentos, resiste a dano psíquico e pode refletir parte desse dano.
14|Create Thrall|Aprimora a conjuração de Summon Aberration e sua ligação com Hex.`,
  Wizard: `
Abjurer
3|Abjuration Savant|Acrescenta magias de abjuração ao grimório ao adquirir a característica e novos círculos elegíveis.
3|Arcane Ward|Cria uma reserva protetora quando conjura abjuração e pode recarregá-la.
6|Projected Ward|Pode usar a proteção para absorver dano de um aliado próximo.
10|Spell Breaker|Aprimora e facilita o uso de Counterspell e Dispel Magic.
14|Spell Resistance|Ganha resistência ao dano de magias e vantagem em salvaguardas contra elas.
Diviner
3|Divination Savant|Acrescenta magias de adivinhação ao grimório.
3|Portent|Guarda rolagens de d20 após descanso longo e pode substituir rolagens elegíveis.
6|Expert Divination|Uma adivinhação conjurada com espaço pode recuperar um espaço de círculo inferior.
10|The Third Eye|Escolhe um sentido mágico, como visão no escuro, leitura ou detecção do invisível.
14|Greater Portent|Passa a guardar três resultados de d20.
Illusionist
3|Illusion Savant|Acrescenta magias de ilusão ao grimório.
3|Improved Illusions|Aprimora Minor Illusion e a conjuração de magias de ilusão.
6|Phantasmal Creatures|Pode conjurar certas magias de invocação como ilusões e ganha usos específicos.
10|Illusory Self|Cria uma imagem defensiva em reação a um ataque.
14|Illusory Reality|Pode tornar um objeto de uma ilusão temporariamente real sob limitações.`,
};

export function extraSubclassFeatures(englishClass: string): RuleFeature[] {
  let subclass = '';
  return (additional[englishClass] ?? '').trim().split('\n').flatMap(line => {
    const [level, name, description] = line.trim().split('|');
    if (!name) { subclass = level; return []; }
    return [{ level: Number(level), subclass, name, description, dice: [] }];
  });
}
