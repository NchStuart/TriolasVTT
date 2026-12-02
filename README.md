# TriolasVTT (DnD VTT) — D&D 5e

Um único app com dois modos: **Hospedar** (mestre, sobe o servidor embutido) e **Entrar** (jogador, conecta pelo IP do Radmin/Hamachi). O app se atualiza sozinho a partir das Releases do GitHub.

## Primeira sessão

1. O mestre seleciona **Campanha Inicial** ou **+ Nova campanha**, informa seu nome e clica em **Hospedar**.
2. Os jogadores entram com o IP e a porta exibidos pelo mestre. A campanha inicial contém duas cenas esquemáticas, tokens de exemplo e anotações privadas.
3. O mestre pode adicionar mapas PNG, JPEG ou WebP de até 5,5 MB. Para dividir o grupo, abre a guia de destino, seleciona os jogadores, clica em **Transferir para o mapa** e escolhe a posição.
4. Para adicionar um token, informe um nome, escolha quem o controla e clique em **Posicionar token**. Para mover, clique no token e depois no destino. Com o token selecionado, **Ficha do token** abre os atributos e as rolagens da ficha.
5. O formulário de dados aceita expressões como `d20` e `2d6+3`. O mestre pode pedir um teste aos jogadores selecionados, que escolhem o modificador e confirmam a rolagem.
6. Em combate, o mestre abre **Iniciativa** para rolar d20 com o modificador de cada participante. Pode escolher vantagem ou desvantagem, agrupar criaturas do mesmo modelo ou registrar um resultado manual. O mestre escolhe o primeiro participante e clica em **Iniciar sequência** uma vez. O app sugere o próximo pela ordem de iniciativa, e o mestre pode escolher outro, inclusive para resolver empates. **Passar a vez** encerra o turno e inicia o próximo na mesma ação. Apenas o participante da vez se desloca, e cada trecho consome o saldo da ficha. Em cenas de interação, o mestre pode conduzir a sequência sem rolar iniciativa. **Voltar à exploração** encerra os turnos naquele mapa.
7. **Limpar chat**, disponível ao mestre, limpa as mensagens que todos os participantes conectados estão vendo.

O progresso é salvo separadamente por campanha no computador do mestre. Ao reabrir a campanha, mapas, anotações salvas, fichas, posição dos tokens, turnos, testes pendentes e histórico do chat são restaurados. Rolagens reservadas continuam acessíveis apenas aos destinatários. O app tenta concluir a gravação antes de encerrar a mesa. Cada nome de participante fica reservado à identidade que o cadastrou naquela campanha. A mesma pessoa pode reconectar. No menu inicial, **Excluir campanha** move o arquivo salvo para a Lixeira do Windows. Para uma aventura incluída no app, **Excluir progresso** deixa o modelo disponível para recomeçar. O protocolo de rede mudou nesta versão. Mestre e jogadores devem usar a mesma versão do app.

### Regras

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

O catálogo exibe nomes em português para perícias, classes, subclasses e espécies. Os títulos de magias, truques e características de classe aparecem em inglês. A interface exibe descrições em PT-BR, incluindo textos detalhados de magias, características de classe, traços de espécie e ações de monstros. A edição em português combina tradução assistida localmente do SRD aberto, ajustes de terminologia e resumos revisados. O texto-fonte em inglês permanece nos arquivos de dados do código para manutenção. Para regenerar esses dados abertos, execute `node scripts/import-srd.cjs caminho/do/SRD_CC_v5.2.1.pdf` com `pdftotext` disponível. As tabelas PT-BR são mantidas em `src/server/srd-pt-br.json` e `src/server/srd-monsters-pt-br.json`.

A ficha tem duas páginas. **Personagem** reúne identidade, atributos, defesas, rolagens e treinamento. **Magia e inventário** reúne espaços de magia, preparação, aparência, história, equipamento e moedas. **Calcular PV iniciais** usa o máximo do primeiro Dado de Vida e o valor fixo dos níveis posteriores para a classe escolhida.

O jogador preenche a ficha uma vez e passa a consultá-la. O mestre mantém acesso de edição após a criação. O catálogo geral aparece para o mestre. Na mesa do jogador, o painel mostra o personagem, suas características disponíveis e as magias registradas na ficha. Rolagens continuam acessíveis durante a consulta.

Em um mapa marcado como **Escuridão**, selecione um token para configurar **Visão no escuro**. O mestre pode usar a regra da ficha, determinar outro alcance em pés ou desativar o sentido. O alcance segue a escala da cena e determina a área que cada jogador enxerga. A visão em área iluminada tem um ajuste separado.

### Escala do mapa

Em cada mapa, informe a distância real entre dois pontos de referência em pés e clique em **Calibrar mapa**. Marque os dois pontos na imagem. A calibração é salva por mapa e usa a proporção original da imagem. Ao posicionar o mouse sobre um destino, o app mostra a distância e, quando houver limite de movimento, o saldo após o clique. A distância contínua também rege o alcance da visão na escuridão. **Voltar à escala anterior** restaura o cálculo anterior para aquele mapa.

O mestre pode usar **Buscar criatura** e **Modelo** para colocar uma das 329 criaturas do catálogo aberto. Cada token guarda seus próprios PV e demais ajustes. A ficha do mestre mostra traços e ações da criatura, com botão para rolar ataques compatíveis. Efeitos, dano e salvaguardas complexas são conduzidos na mesa.

Este projeto inclui material adaptado e traduzido do [System Reference Document 5.2.1](https://www.dndbeyond.com/srd) da Wizards of the Coast LLC, sob a licença [Creative Commons Atribuição 4.0 Internacional](https://creativecommons.org/licenses/by/4.0/). A implementação atual inclui a rolagem de atributos, ataque e dano com proficiência, vantagem ou desvantagem. A aplicação do dano é manual. Os bloqueios de linha de visão, os catálogos completos e as demais regras de combate ainda estão em desenvolvimento.

## Referências locais de D&D 2024

A pasta local `gameinfo/` é a referência de leitura para os próximos incrementos. Os PDFs ficam fora do Git e do instalador. As regras podem orientar a implementação, e o conteúdo distribuído vem do SRD 5.2.1 ou de material original ou autorizado. A ficha digital segue a estrutura funcional da referência com identidade visual própria.

| Arquivo em `gameinfo` | Referência para o TriolasVTT | Estado da leitura |
|---|---|---|
| `Manuais/DnD 5.5 - Livro do Jogador (2024).pdf` | Procedimentos do jogador, ficha, progressão, ações, origem, equipamento e conjuração | Texto extraído. Sumário, regras centrais e campos da ficha conferidos |
| `Manuais/DnD 5.5 - LIVRO DO MESTRE.pdf` | Autoridade do mestre, preparo e condução de sessões, encontros, campanhas, tesouros e bastiões | Texto extraído com senha. Estrutura e seções centrais mapeadas |
| `Manuais/DnD 5.5 - LIVRO DOS MONSTROS.pdf` | Blocos de estatísticas, comportamento, ações e poderes de criaturas | PDF aberto com senha. Apenas duas páginas têm texto substancial extraível. O restante requer OCR ou uma cópia pesquisável |
| `Manuais/DnD 5.5 - Escudo do DM.pdf` | Consultas rápidas durante a sessão | Quatro painéis mapeados. Valores serão conferidos na fonte antes da implementação, pois a extração contém ruído |
| `Fichas/D&D 5.5 - Ficha de Personagem.pdf` | Estrutura das duas páginas da ficha e ordem dos grupos de dados | Campos extraídos e agrupados abaixo |
| `Alfabetos/*.pdf` | Escolha de escrita para inscrições no mapa | Nove arquivos inventariados. Os glifos requerem conferência visual |

### Procedimentos de jogo e permissões

- **Jogador.** O capítulo 1 do Livro do Jogador trata de testes d20, proficiência, ações, ações bônus, reações, interação social, exploração e combate. A interface oferece esses comandos quando pertinentes. O jogador declara a ação e o mestre decide se há teste, qual é a CD e quais são as consequências. A movimentação em turno desconta a distância percorrida, a escala pertence à cena e terreno, condições e modos de deslocamento são entradas separadas.
- **Criação.** O capítulo 2 cobre classe, origem, atributos, alinhamento, detalhes, progressão, início em nível superior e multiclasse. O mestre define nível inicial e métodos de geração permitidos. O jogador escolhe classe, espécie, antecedente e demais opções disponíveis. O guia de criação deve oferecer conjunto padrão, geração aleatória ou compra de pontos conforme a mesa, aplicar os ajustes do antecedente e registrar tamanho, deslocamento e traços da espécie. As escolhas iniciais e os recursos derivados devem ser guardados separadamente para recalcular a ficha sem apagar o estado atual.
- **Nomes e fontes.** O Livro do Jogador local usa termos como Guardião, Pequenino e Tiferino. Guardar identificadores estáveis de regras e usar nomes de interface como rótulos ou aliases. Conferir a disponibilidade de cada opção publicada contra o catálogo aberto, pois o livro comercial e o SRD têm coberturas diferentes.
- **Regras derivadas.** Usar os capítulos 3–7 para classe e subclasse, origem, talentos, equipamento e magia. Cada opção deve ter origem e nível de aquisição, requisitos, escolhas, usos, recarga e regras de rolagem. A barra mostra as opções adquiridas ou preparadas do personagem. Conjuração deve tratar ação, alcance, componentes, concentração, ritual, espaços, ataque mágico e salvaguardas. O app calcula o que foi solicitado e registra os efeitos confirmados.
- **Mestre.** Os capítulos 1–3 do Livro do Mestre orientam preparo, condução, arbitragem, improviso e ferramentas de sessão. Os capítulos 4–5 orientam aventuras, encontros e campanha. Cosmologia, tesouro, itens e bastiões têm seções próprias nos capítulos 6–8. Traduzir isso em cenas públicas ou privadas, diário, controle de NPCs, opções de dificuldade, preparação de encontros e recompensas. O mestre pode ajustar a mesa e consultar fichas completas.
- **Escudo.** Os painéis cobrem condições e exaustão, ações e dano improvisado, perícias e CDs, objetos, luz e obscuridade, salvaguardas contra a morte, viagem e cobertura. A referência rápida do mestre deve permitir busca durante a sessão e apontar para a regra principal. O escudo resume regras, e o manual rege os casos completos.

### Ficha e modelo de dados

1. **Identidade e progressão.** Nome, espécie, antecedente, classe, subclasse, nível e XP. Guardar escolha de opções, idioma, alinhamento, aparência, história e personalidade.
2. **Atributos e treinamento.** Seis valores de atributo, modificadores, proficiência, salvaguardas e perícias, iniciativa, percepção passiva, deslocamento e tamanho. Registrar treino de armaduras e escudo e proficiência em armas e ferramentas.
3. **Estado.** CA e escudo, PV atuais, máximos e temporários, Dados de Vida totais e gastos, salvaguardas contra a morte, inspiração heroica, condições e recursos de classe. Separar máximos derivados de valores consumidos durante a sessão.
4. **Ações.** Armas e truques de dano com bônus de ataque ou CD, dano e tipo, alcance e observações. Separar características de classe, traços de espécie e talentos, com sua fonte e seus requisitos.
5. **Conjuração.** Atributo e modificador de conjuração, CD, bônus de ataque mágico e espaços totais e gastos do 1º ao 9º círculo. Truques e magias preparadas com tempo, alcance, concentração, ritual, material e observações.
6. **Inventário.** Equipamento, itens sintonizados e moedas por denominação. O mestre pode ler a ficha inteira. A ficha de outro jogador só é entregue conforme as permissões da mesa.

### Criaturas e escritas

- **Criaturas.** Separar o modelo do catálogo da instância colocada em cena. O modelo carrega origem, tipo, tamanho, CA, PV, iniciativa, deslocamentos, atributos, salvaguardas, perícias, sentidos, idiomas, ND e traços. A instância recebe posição, PV atuais, visibilidade, controlador e ajustes do mestre. Reservar ações, ações bônus, reações, ações lendárias, covil e comportamento quando a criatura tiver esses elementos. As páginas legíveis do Livro dos Monstros permitiram conferir um exemplo de abolete e material de covil. A revisão do catálogo completo depende da leitura das páginas digitalizadas.
- **Escritas.** As referências locais são Anão, Abissal, Ashari, Celestial, Dracônico, Élfico, Gnômico, Orc e Primordial. Os arquivos trazem amostras de letras, números e exercícios. A extração frequentemente mostra a mesma letra nos dois lados, pois o desenho do glifo está na camada visual. Marcar Ashari como opção fornecida para a campanha. Conferir o Abissal pela página interna, pois a extração da sua capa também menciona Celestial.
- **Inscrições.** O mestre deve poder posicionar uma inscrição, escolher o idioma e a escrita, editar o texto e controlar a revelação. Guardar o texto original separado da sua representação. Escrita é uma escolha de apresentação, e os idiomas conhecidos na ficha determinam quem recebe a leitura quando a regra estiver habilitada. Validar acentos, maiúsculas, numerais e pontuação antes de incorporar glifos próprios ou licenciados.

### Sequência para implementação

1. Ficha com dados estruturados e criação guiada, migrando as fichas atuais sem perder informações.
2. Controles de mesa e painel de referência rápida do mestre.
3. Criaturas importadas de fontes autorizadas, com fichas de encontro independentes do catálogo.
4. Inscrições no mapa com escritas e permissões de leitura.

## Para os jogadores
Baixe `DnD-VTT-Setup-x.x.x.exe` na página de Releases e instale (uma vez só). O instalador permite escolher a pasta de instalação (escolha uma pasta onde você tenha permissão de escrita; as atualizações seguintes usam a mesma pasta, sem abrir o instalador). Depois disso, a cada abertura o app verifica e instala versões novas sozinho. Na primeira instalação o Windows pode mostrar o aviso do SmartScreen: "Mais informações" > "Executar assim mesmo".

## Publicar uma versão nova (quem desenvolve)
1. Envie os arquivos alterados para o repositório (https://github.com/NchStuart/TriolasVTT).
2. No GitHub: **Releases > Draft a new release**, em *Choose a tag* digite a versão nova (ex.: `v0.2.0`), clique em *Create new tag* e depois **Publish release**.
3. Aba **Actions**: o fluxo "Publicar versao" compila o `.exe` na nuvem (3 a 5 min) e anexa os arquivos à Release.
4. Pronto: quem abrir o app depois disso recebe a atualização.

A versão do app vem da tag; não precisa editar o `package.json`. Use sempre um número maior que o anterior.

## Testar localmente (opcional, precisa de Node.js)
- `gerar-exe.bat` gera o instalador em `release/` sem publicar nada.
- Segunda instância no mesmo PC: `npx electron . --user-data-dir=./tmp-jogador`

## Estrutura
- `src/shared/` — contrato de mensagens, papéis e permissões (`redactFor`)
- `src/server/` — servidor WebSocket (autoridade) e persistência do mundo em JSON
- `src/main/` — processo principal do Electron (hospedar/parar, listar IPs, atualização automática)
- `src/renderer/` — interface

## Princípios
1. O servidor é a autoridade: dados secretos do mestre nunca saem do host.
2. O mestre só é mestre com o token gerado pelo próprio app host.
3. `PROTOCOL_VERSION` impede versões incompatíveis de conversar.
