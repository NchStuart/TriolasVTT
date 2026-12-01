# TriolasVTT (DnD VTT) — D&D 5e

Um único app com dois modos: **Hospedar** (mestre, sobe o servidor embutido) e **Entrar** (jogador, conecta pelo IP do Radmin/Hamachi). O app se atualiza sozinho a partir das Releases do GitHub.

## Primeira sessão

1. O mestre seleciona **Campanha Inicial** ou **+ Nova campanha**, informa seu nome e clica em **Hospedar**.
2. Os jogadores entram com o IP e a porta exibidos pelo mestre. A campanha inicial contém duas cenas esquemáticas, tokens de exemplo e anotações privadas.
3. O mestre pode adicionar mapas PNG, JPEG ou WebP de até 5,5 MB. Para dividir o grupo, abre a guia de destino, seleciona os jogadores, clica em **Transferir para o mapa** e escolhe a posição.
4. Para adicionar um token, informe um nome, escolha quem o controla e clique em **Posicionar token**. Para mover, clique no token e depois no destino. Com o token selecionado, **Ficha do token** abre os atributos e as rolagens da ficha.
5. O formulário de dados aceita expressões como `d20` e `2d6+3`. O mestre pode pedir um teste aos jogadores selecionados, que escolhem o modificador e confirmam a rolagem.

O progresso é salvo separadamente por campanha no computador do mestre. O protocolo de rede mudou nesta versão. Mestre e jogadores devem usar a mesma versão do app.

### Regras

Este projeto inclui material adaptado e traduzido do [System Reference Document 5.2.1](https://www.dndbeyond.com/srd) da Wizards of the Coast LLC, sob a licença [Creative Commons Atribuição 4.0 Internacional](https://creativecommons.org/licenses/by/4.0/). A implementação atual inclui a rolagem de atributos, ataque e dano com proficiência, vantagem ou desvantagem. A aplicação do dano é manual. Os bloqueios de linha de visão, os catálogos completos e as demais regras de combate ainda estão em desenvolvimento.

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
