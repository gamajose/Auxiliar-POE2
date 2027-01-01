# Path of Exile 2 Build Companion HUD (`Auxiliar-POE2`) — Regras e Ponteiros para Agentes

Aplicativo desktop Electron (JavaScript puro, zero dependências de runtime) para acompanhamento de builds de PoE 2 (Maxroll, Mobalytics, Path of Building), avaliação de itens/gemas, checagem de preço de mercado e sincronização híbrida FilterBlade.

## Ponteiros de Navegação

- Núcleo de domínio (testável sem Electron): `src/core/` (`build-planner.js`, `build-store.js`, `item-evaluator.js`, `item-catalog.js`, `market-price.js`, `filter-generator.js`, `phase-selector.js`, `client-watcher.js`, `ptbr-dict.js`, `maxroll-importer.js`, `mobalytics-importer.js`, `pob-importer.js`)
- Base de dados PoE 2: `src/core/data/` (`gems-pob.json`, `passive-hashes.json`, `scripts/gen-*.js`)
- Processo principal Electron: `src/main/` (`index.js`, `preload.js`, `browser-preload.js`)
- UI (Hub & Overlays): `src/renderer/`
- Vocabulário de domínio: `GLOSSARY.md`
- Testes automatizados: `tests/*.test.js` (`node --test`)

## Comandos de Verificação

- Suíte de testes: `npm test`
- Iniciar app local: `npm start`

## Invariantes & Fluxo Obrigatório

1. **Git / PR / SemVer:** criar branch dedicada a partir da `main` (`feat/...`, `fix/...`, `chore/...`), atualizar `VERSION`, `package.json` e `CHANGELOG.md`, abrir PR, fazer merge na `main` após `npm test` passar e publicar tag `vX.Y.Z`.
2. **Core Puro & PT-BR/EN:** manter importadores, avaliadores, dicionário PT-BR (`ptbr-dict.js`) e gerador de filtros em `src/core/` livres de dependência do Electron, sempre cobertos por `tests/*.test.js`.
3. **Sem Segredos:** nunca commitar cookies de sessão, tokens de trade/POE, caches locais ou arquivos pessoais de configuração.
