# Changelog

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
