# Changelog

## [0.8.1] - 2027-01-01

### Added
- `AGENTS.md` com ponteiros de navegação (`src/core/`, `src/main/`, `src/renderer/`), comandos de verificação (`npm test`) e invariantes de domínio/Git.
- `GLOSSARY.md` com a linguagem ubíqua do projeto (`Build Plan`, `Phase`, `Client Watcher`, `Item Evaluation`, `Market Price Check`, `Hybrid Loot Filter`).

## [0.8.0] - 2026-12-27

### Added
- **Importação nativa do Maxroll PoE 2** (`src/core/maxroll-importer.js`): suporte direto a links de guias (`maxroll.gg/poe2/build-guides/...`), planners (`maxroll.gg/poe2/planner/...`), PoB e árvore (`maxroll.gg/poe2/pob/...`, `/passive-tree/...`). Lê o perfil completo pela API pública do Maxroll Planner + banco estático (`data.min.json` e catálogo de Uniques com cache local), importando todas as etapas/passos de level (ex.: `Campaign · Level 1-22`, `22-35`, `35+`, `Maps`, `Hybrid Voltaxic`, `Hybrid Phys`), skills + suportes com ícones oficiais, equipamentos, Uniques (incluindo charms/frascos/weapon swap), prioridades de stats e árvore completa de passivas.
- **Importação de Path of Building 2 (`pobb.in` e códigos PoB2)** (`src/core/pob-importer.js`): suporte a links `https://pobb.in/<id>` e colagem direta de códigos PoB2 (`eJx...`) ou XML, extraindo árvore de passivas, gemas/suportes, itens e Uniques.
- **Importação universal de outros sites + Mobalytics de perfil** (`src/main/index.js`, `src/core/mobalytics-importer.js`): removida a trava que bloqueava qualquer URL fora de `mobalytics.gg/poe-2/builds/`; agora aceita também `mobalytics.gg/poe-2/profile/.../builds/...` e qualquer guia PoE 2 via captura inteligente de DOM / detecção automática de embeds do Maxroll e `pobb.in`, tanto pelo botão **Importar** quanto pelo **Capturar Build** no navegador embutido ou colando um link na área de texto.

### Changed
- **CSP e interface da aba Import** (`hub.html`, `overlay.html`, `price-popup.html`, `browser-bar.html`, `hub.js`): liberados ícones oficiais de `assets-ng.maxroll.gg` e `web.poecdn.com` no Hub, Overlay e Price Popup; atualizados títulos/placeholders e suporte a pressionar `Enter` no campo de link.

## [0.7.2] - 2026-12-25

### Fixed
- **Auto-migração de BaseTypes renomeados no patch 1.0.0c do PoE 2** (`src/core/filter-generator.js`): substitui automaticamente `"Crimson Copper"`, `"Crimson Leather"` e `"Crimson Silver"` por `"Sanguar Resin"`, `"Sanguar Thread"` e `"Sanguar Oil"` ao incorporar filtros base do FilterBlade/NeverSink anteriores ao patch 1.0.1, eliminando erro na linha 2538 ao carregar `POE2_BuildHud.filter`.

## [0.7.1] - 2026-12-25

### Fixed
- **Erros de parâmetro ao carregar `POE2_BuildHud.filter` no Path of Exile 2** (`src/core/filter-generator.js`):
  - Substituído `Class == "Uncut Skill Gems" "Uncut Support Gems" "Uncut Spirit Gems"` (classes inexistentes no parser do PoE 2) por `BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"` (padrão oficial do NeverSink/PoE 2).
  - Substituído `Rarity >= Magic` por `Rarity Magic Rare` (o parser do PoE 2 aceita enumeração de raridades sem operador `>=`).
  - Adicionada validação contra a lista oficial `VALID_POE2_FILTER_CLASSES` antes de emitir qualquer linha `Class ==` para evitar erros de parâmetro com classes inexistentes.

## [0.7.0] - 2026-12-25

### Added
- **Catálogo bilíngue EN ↔ PT-BR de itens e Uniques** (`src/core/item-catalog.js` + `src/core/market-price.js`): indexa todos os 528 Uniques e mais de 3.500 bases da API oficial do Trade 2 (`www.pathofexile.com` e `br.pathofexile.com`) com mapeamento exato `Unique → BaseType` (ex.: `Goldrim` / `Aro de Ouro` → `Felt Cap` / `Gorro de Feltro`) e fallback offline embutido.
- **Alertas exatos de drop no chão no filtro (`POE2_BuildHud.filter`)** (`src/core/filter-generator.js`): gera regras dedicadas por `BaseType` para todos os **Uniques da build** (som `PlayAlertSound 6` + feixe vertical laranja/roxo `PlayEffect` + estrela grande no minimapa `MinimapIcon 0 Star`) e para todas as **bases recomendadas do set atual** (armas/aljavas com feixe verde + estrela, armaduras/joias com feixe ciano + diamante), além de opção **Auto-sync** para atualizar o filtro automaticamente ao trocar de etapa ou build.
- **Reconhecimento automático + Sininho (`Ctrl+C` / `Ctrl+D`)** (`src/core/item-evaluator.js`, `overlay.*`, `price-popup.*`): reconhece Uniques da build em **PT-BR e EN** (inclusive **Uniques ainda Não Identificados** pela base no chão, avisando `★ POSSÍVEL UNIQUE DA BUILD: Goldrim — IDENTIFIQUE!`) e bases recomendadas do set (`Shortbow`, `Crone Knife`, `Brimmed Helm`, etc.), exibindo banner destacado no HUD e no Popup de Price Check e tocando um **sininho cristalino** diferenciado.
- **Equipamentos do Mobalytics sempre visíveis no Hub (`Meu Set` & `Filtro`)**: adicionado slot `Secundária` (`offhand`) ao paperdoll (11 slots), exibindo sempre o nome do item da build (com destaque laranja `★` para Uniques) mesmo quando já há item equipado copiado, tradução PT-BR + base no chão no inspetor, barra completa de todos os Uniques da build (com botão de preço) e botão **Testar Sininho** na aba Filtro.

### Fixed
- Captura de Uniques em slots extras (`set2`, `flask2`, `charm1..3`) no importador do Mobalytics (`src/core/mobalytics-variants.js`).
- Sanitização de quebras de linha no cabeçalho comentado do `POE2_BuildHud.filter`.

## [0.6.0] - 2026-12-19

### Added
- **Importação real das etapas do Mobalytics** (`src/core/mobalytics-variants.js`): o app lê os dados estruturados que a página do guia já entrega ao navegador (`__PRELOADED_STATE__`) e cria uma fase para cada etapa do autor (ex.: `Act 1`, `Act 2`, `Act 5-6`, `Campaign End`, `BV Swap`, `BV Step 3`), com gemas + suportes + ícones oficiais, equipamento recomendado por slot, árvore completa e ascendência de cada etapa. Substitui as 4 fases fixas (`A1-2`, `A3-4`, `CRUEL`, `END`).
- **Importar com 1 clique pelo link** (aba Import → `Importar`): abre o guia em uma janela oculta, lê a build e fecha; o navegador embutido continua disponível em `Abrir`.
- **Rastreamento automático da etapa (olho no cabeçalho)** (`src/core/phase-selector.js`): na campanha a etapa segue o ato atual lido do `Client.txt`; no endgame segue o nível; o seletor ao lado fixa uma etapa manualmente. Hideouts não mudam o ato. Etapas paralelas do guia (ex.: "Twink") ficam só na escolha manual.
- **Item do guia no Meu Set**: slot vazio mostra o item recomendado da etapa (ícone, nome, atributos); o inspetor exibe o card `GUIA`.
- **Progresso da árvore pela etapa ativa**: `Caminho Alocado` compara as passivas alocadas (Client.txt) com a árvore da etapa atual, e a aba Árvore lista os notables novos de cada etapa.
- Tabelas geradas a partir do Path of Building PoE 2 (MIT): `src/core/data/passive-hashes.json` (hash da árvore → id do jogo, `scripts/gen-passive-hashes.js`) e `src/core/data/gems-pob.json` (gemas do 1.0 que faltavam, `scripts/gen-gem-meta.js`).

### Changed
- **`.build` mais completo**: passivas com o intervalo de nível em que aparecem nas etapas, skills iguais em etapas seguidas agrupadas em uma entrada, e o item do guia por slot como dica de inventário (Uniques por nome).
- **Interface mais direta**: removidos os textos explicativos (dicas de `Ctrl+C`, banners e estados vazios longos) em Hub, overlay e popup de preço; atalhos aparecem como teclas.

### Fixed
- Skills importadas aparecendo como `presentation` (a captura antiga usava o `alt` da primeira imagem de qualquer bloco da página).
- Gemas do 1.0 sem id no `.build` (Viper Strike, Blade Vortex, Ethereal Knives, Excision, entre outras).

## [0.5.0] - 2026-12-16

### Added
- **Popup Flutuante de Price Check estilo Overwolf dentro do jogo (`Ctrl+D` / `Alt+D`)**: nova janela dedicada (`price-popup.html`) que abre instantaneamente ao lado do cursor no mesmo monitor do Path of Exile 2 (independente de onde a barra do HUD esteja posicionada), com borda colorida por raridade, nota da build + selo, cards de **Venda Rápida / Preço Justo / Compra Mínima**, filtros interativos de atributos (checkbox, mínimo, pDPS, Espírito, Evasão, ES, iLv, Grau Waystone), lista de anúncios ao vivo com `INSTANT`, botão **Fixar (Pin)** e fechamento rápido com **`ESC`** ou clique fora devolvendo o foco ao jogo.
- **Captura automática com `Ctrl+D` direto no PoE 2** (`src/main/win-input-helper.js` + `.ps1`): atalho `Ctrl+D` ativado automaticamente apenas quando o Path of Exile 2 (ou o overlay) está em foco (sem roubar `Ctrl+D` de navegadores ou editores). Ao passar o mouse sobre um item no inventário, baú, equipamento ou chat e apertar `Ctrl+D`, o app envia `Ctrl+C` ao jogo, captura o item e exibe o popup de preço na hora — inclusive ao passar direto de um item para outro sem fechar o popup anterior.

### Fixed
- **Resistências em PT-BR no avaliador e no mercado** (`ptbr-dict.js` e `market-price.js`): adicionados os padrões reais do cliente PT-BR do PoE 2 (`à resistência a dano de fogo/frio/elétrico/caos` e `a todas as resistências elementais`).
- **Waystones (`Pedras-guia`) e filtro de Grau (`map_filters.map_tier`)**: reconhecimento oficial das classes PT-BR (`Pedras-guia`, `Patuás`, `Núcleos D'alma`, `Aprimoramentos`, `Ídolos`, `Machados`) e envio do grau exato na consulta do Trade 2.
- **Itens Não Identificados (`Unidentified` / `Não Identificado`) e `Ctrl+Alt+C`**: suporte correto a Uniques/Raros não identificados no Trade 2 e limpeza automática de anotações avançadas `{ Prefix Modifier ... }` / `(20-35)`.
- **Tradução de moedas PT-BR no `poe.ninja`** (`Orbe Real`, `Orbe da Anulação`, `Orbe da Ampliação`, `Orbe do Joalheiro Menor/Maior/Perfeito`, `Orbe Talhador`, etc.) e fallback automático para host EN quando o Trade 2 rejeita um nome localizado.
- **Proteção multi-monitor no Overlay HUD**: valida se `overlayBounds` salvo ainda está visível nos monitores atuais ao iniciar.

## [0.4.1] - 2026-12-15

### Added
- **README completo e ilustrado** com 5 screenshots reais da interface em `docs/images/` (Overlay HUD + Price Check estilo Overwolf, Meu Set Paperdoll, Mercado Venda & Histórico, Simulador de Compra e Árvore de Passivas `.build`), guia de instalação, tabela de atalhos e arquitetura do projeto.

### Fixed
- Impedida quebra de linha nas pílulas da barra superior do Overlay HUD (`white-space: nowrap`) e ajustada a altura do painel expandido de Price Check (`560x660`) para exibir os anúncios ao vivo sem corte.

## [0.4.0] - 2026-12-15

### Added
- **Avaliador de Mercado (Price Checker estilo Overwolf) integrado ao Overlay HUD e Hub** usando as APIs oficiais do **Path of Exile 2 Trade 2** (`br.pathofexile.com` / `www.pathofexile.com`) e cotações em tempo real do **poe.ninja** (Divine Orb ↔ Exalted Orb ↔ Chaos Orb).
- **Preço de Venda e Compra automático no `Ctrl+C`**: ao copiar qualquer item no jogo (Raros, Uniques, Moedas, Runas, Núcleos de Alma, Joias, Pedras de Caminho e Gemas), o card do overlay exibe na hora a faixa estimada de **Venda** (Venda Rápida e Preço Justo, filtrando outliers/price-fixers) e **Compra Mínima** convertidos em **Exalted Orb** e **Divine Orb**, com selo de valor (`JACKPOT`, `BOM DROP`, `VALE VENDER`, `BARATO`, `VENDOR`).
- **Drawer interativo de Price Check no Overlay (`Alt+D` ou botão `Filtrar`)**: permite marcar/desmarcar modificadores do item, editar valores mínimos (padrão 80% do roll), filtrar pDPS/Espírito/iLv, rebuscar ao vivo, visualizar os anúncios reais do mercado (incluindo tag `INSTANT` para Instant Buyout) e abrir a busca direto no Trade Oficial.
- **Nova aba "Mercado" no Hub** com 3 visões:
  - **Avaliar Venda (`Ctrl+C`)** + Histórico das últimas 25 avaliações.
  - **Simulador de Compra ("Quanto Custa?")**: monte o item que quer comprar por slot ou Unique (com botão 1-clique **"Ideais da Build"**) e descubra quanto custa comprar no mercado ao vivo.
  - **Cotações ao Vivo (`poe.ninja`)**: tabela pesquisável de Moedas, Runas, Essências, Soul Cores e Fragmentos com variação de 7 dias e seletor de liga.
- **Integração com "Meu Set"**: botão **"Ver Preço de Compra"** no inspetor de cada slot e clique direto nos chips de Uniques recomendados (`Snakebite`, `Ming's Heart`, `Olroth's Resolve`, etc.) para consultar o preço de compra instantaneamente.
- **7 novos ícones oficiais de moedas do PoE 2** (`Chaos`, `Alchemy`, `Regal`, `Vaal`, `Annulment`, `Chance`, `Mirror`) adicionados localmente em `src/renderer/assets/icons/`.

## [0.3.0] - 2026-12-15

### Added
- **Ícones reais oficiais do Path of Exile 2** baixados localmente (`src/renderer/assets/icons/`): 31 assets WebP reais de equipamentos (Adaga, Arco, Aljava, Elmo, Peitoral, Luvas, Botas, Amuleto, Anel, Cinto, Frasco), skills 4K, Uncut Gems, Uniques da build, Ascendancy Pathfinder, nós da árvore passiva e Currency — substituindo emojis genéricos em toda a interface.
- **Nova tela visual "Meu Set" (Paperdoll estilo Inventário do PoE 2)** com 10 slots interativos e **Inspetor de Atributos por Slot**: ao dar `Ctrl+C` em qualquer peça do seu set no jogo, o slot atualiza automaticamente com nota (0–100%), selo (`IDEAL` / `SERVE` / `TROCAR`) e checklist visual com ícones coloridos mostrando exatamente quais atributos o item já tem (`✓ TEM`) e quais estão faltando (`✕ FALTA`).
- **Prioridades específicas por slot** no avaliador (`item-evaluator.js`): Botas priorizam Velocidade de Movimento, Peitoral prioriza Vida/Evasão/Resistências/Espírito, Luvas priorizam Vel. Ataque/Dano Físico, Arma prioriza Dano Físico/Vel. Ataque/Veneno/Caos, etc.
- Overlay HUD atualizado com avatar real da Pathfinder, ícones 4K das skills, ícone real do item avaliado no card `Ctrl+C` e micro-ícones SVG coloridos para cada atributo.

## [0.2.0] - 2026-12-15

### Added
- Integração nativa com o **Build Planner da Árvore de Passivas do Path of Exile 2** (`Documents\My Games\Path of Exile 2\BuildPlanner\POE2_BuildHud.build`) no formato oficial `.build` (patch 0.5) com `passives`, `level_interval`, `ascendancy`, `skills` e `inventory_slots`.
- Caminho completo e 100% conectado da árvore de passivas + Ascendancy Pathfinder (`Ranger3`) para a build `Acidic Concoction Pathfinder` (LV 1 → Endgame, 100 nós principais + 10 nós de Ascendancy) destacando os nós diretamente na árvore in-game (`P` → Build Planner).
- Nova aba **🌳 Árvore** no Hub e pílula interativa `✦ X/Y` no Overlay HUD mostrando progresso em tempo real das passivas alocadas no `Client.txt` e os próximos notables-alvo.
- Importação de arquivos `.build` oficiais (via botão no Hub, colagem de JSON ou download automático direto do navegador embutido do Mobalytics/Maxroll para a pasta `BuildPlanner\`).

### Fixed
- Leitura inicial do `Client.txt` ampliada para 8 MB (e suporte a passivas reembolsadas), capturando todas as passivas já alocadas em sessões anteriores.

## [0.1.0] - 2026-12-15

### Added
- Overlay HUD transparente e ultraminimalista sobre o Path of Exile 2 (`Alt+H` visibilidade, `Alt+L` trava click-through).
- Monitoramento em tempo real do `Client.txt` (PT-BR e EN): nível, personagem, ato/zona e passivas alocadas.
- Avaliador instantâneo via `Ctrl+C` (PT-BR ↔ EN) para armas, armaduras, joias, uniques e gemas de skill/suporte com anel de pontuação e alerta sonoro.
- Janela Hub compacta com navegador embutido para abrir o Mobalytics e capturar a build com 1 clique, além de importação por JSON/texto e preset inicial `Acidic Concoction Pathfinder` (LV 1 → Endgame).
- Gerador de filtro híbrido `POE2_BuildHud.filter` combinando a base do FilterBlade (`YeJoMKtR`) com regras prioritárias da build atual.
