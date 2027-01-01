# PoE 2 Build Companion HUD — Glossário de Domínio

Linguagem ubíqua do **PoE 2 Build HUD** (`src/core/`, `src/main/`, `src/renderer/`).

## Termos

**Build Plan**:
Conjunto completo importado de Maxroll, Mobalytics ou Path of Building contendo **Phases**, gemas/suportes, equipamentos, árvore de passivas e prioridades de stats (`build-planner.js`, `build-store.js`).
_Avoid_: Guia genérico, Preset vago

**Phase**:
Etapa de progressão de nível dentro de um **Build Plan** (ex.: `Campaign 1-22`, `Maps`, `Endgame`) selecionada automaticamente ou manualmente por `phase-selector.js`.
_Avoid_: Aba, Versão

**Client Watcher**:
Observador do log local do jogo (`client-watcher.js`) que detecta mudanças de nível/zona em tempo real para sincronizar a **Phase** ativa.
_Avoid_: Listener genérico

**Item Evaluation**:
Análise de um item ou gema copiado/inspecionado (`item-evaluator.js`, `ptbr-dict.js`) indicando compatibilidade com a **Phase** ativa e prioridade de upgrade.
_Avoid_: Score solto

**Market Price Check**:
Estimativa de valor de compra/venda consultada por `market-price.js` e exibida no overlay ou no Hub de mercado.
_Avoid_: Cotação genérica

**Hybrid Loot Filter**:
Arquivo `.filter` gerado por `filter-generator.js` mesclando regras base (FilterBlade) com destaques dinâmicos da **Phase** ativa.
_Avoid_: Filtro estático
