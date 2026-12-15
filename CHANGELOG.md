# Changelog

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
