# Auxiliar POE2 — Build Companion HUD & Price Checker

![Version](https://img.shields.io/badge/versão-0.6.0-10b981?style=for-the-badge)
![Game](https://img.shields.io/badge/Path%20of%20Exile%202-PT--BR%20%26%20EN-e2b15b?style=for-the-badge)
![Platform](https://img.shields.io/badge/Windows-Electron%2035-38bdf8?style=for-the-badge)
![Tests](https://img.shields.io/badge/testes-18%2F18%20passando-10b981?style=for-the-badge)

Overlay transparente e ultraleve para **Path of Exile 2** que reúne em um único app local — **sem Overwolf e sem anúncios** — tudo que você precisa durante o leveling e o endgame:

- **Price Checker ao vivo estilo Overwolf** (Venda & Compra via API oficial do Trade 2 + cotações do `poe.ninja` em **Exalted**, **Divine** e **Chaos**)
- **Avaliador instantâneo de itens e gemas via `Ctrl+C`** (PT-BR e EN) com pontuação 0–100% por slot
- **Meu Set (Paperdoll visual)** com ícones oficiais do PoE 2 e checklist de atributos por peça
- **Sincronização nativa da Árvore de Passivas (`.build`)** diretamente no Build Planner in-game
- **Gerador de Filtro Híbrido FilterBlade** (`POE2_BuildHud.filter`) adaptado à sua fase atual
- **Importador de builds do Mobalytics** com todas as etapas do guia (Act 1 → endgame) + **rastreamento automático da etapa pelo `Client.txt`**

---

## 📸 Visão Geral da Interface

### Overlay HUD + Price Checker estilo Overwolf (`Ctrl+D` e `Ctrl+C`)

Ao passar o mouse sobre qualquer item no inventário, baú, equipamento ou chat do Path of Exile 2 e apertar **`Ctrl+D`** (ou **`Alt+D`**), um **popup flutuante estilo Overwolf** abre imediatamente ao lado do cursor dentro do próprio jogo — exibindo a nota da build, **Venda Rápida**, **Preço Justo**, **Compra Mínima**, filtros interativos de atributos e anúncios ao vivo do Trade 2 / `poe.ninja`:

<p align="center">
  <img src="docs/images/overlay-price-check.png" alt="Overlay HUD com Price Check interativo estilo Overwolf" width="540" />
</p>

### Hub — Meu Set (Paperdoll Visual & Inspetor de Atributos)

Acompanhe cada slot do seu personagem no formato do inventário do PoE 2. Cada `Ctrl+C` atualiza automaticamente o slot correspondente, mostrando a nota (`IDEAL` / `SERVE` / `TROCAR`), quais atributos o item já tem (`✓ TEM`) e quais estão faltando (`✕ FALTA`), além do valor estimado no mercado e atalho **Ver Preço de Compra**:

<p align="center">
  <img src="docs/images/hub-meu-set.png" alt="Hub Meu Set Paperdoll e Inspetor de Atributos" width="900" />
</p>

### Hub — Mercado: Avaliar Venda (`Ctrl+C`) & Histórico

Veja a cotação ao vivo de **Divine ↔ Exalted ↔ Chaos**, filtre modificadores do último item copiado, abra a busca pronta no Trade Oficial em 1 clique e acompanhe o histórico dos seus últimos drops avaliados:

<p align="center">
  <img src="docs/images/hub-mercado-venda.png" alt="Aba Mercado - Avaliar Venda e Histórico" width="900" />
</p>

### Hub — Mercado: Simulador de Compra (*"Quanto custa comprar um item assim?"*)

Quer comprar um upgrade mas não sabe quanto custa? Escolha o slot (ou digite o nome de um Unique como `Snakebite`, `Ming's Heart`, `Olroth's Resolve`), clique em **Ideais da Build** para preencher automaticamente os atributos desejados e veja os menores preços reais disponíveis no mercado agora:

<p align="center">
  <img src="docs/images/hub-mercado-compra.png" alt="Simulador de Compra - Quanto custa comprar um item no mercado" width="900" />
</p>

### Hub — Árvore de Passivas (Build Planner In-Game `.build`)

Gera e sincroniza o arquivo oficial `POE2_BuildHud.build` direto em `Documents\My Games\Path of Exile 2\BuildPlanner\`, destacando todo o caminho da build em azul dentro da árvore de passivas do jogo (`P` → Build Planner) e rastreando seu progresso em tempo real pelo `Client.txt`:

<p align="center">
  <img src="docs/images/hub-arvore.png" alt="Aba Árvore de Passivas e Build Planner" width="900" />
</p>

---

## ✨ Funcionalidades Principais

| Módulo | O que faz |
| :--- | :--- |
| **Overlay HUD Transparente** | Fica sobre o jogo (modo *Janela sem Bordas*) exibindo nível, ato/zona, skills ativas com ícones 4K, progresso de passivas e cotação atual de `1 Divine` em Exalted. |
| **Price Check de Venda (`Ctrl+C`)** | Consulta a API oficial **Trade 2** (`br.pathofexile.com` para itens em PT-BR e `www.pathofexile.com` para EN) e o **poe.ninja** (para Moedas, Runas, Essências, Soul Cores e Fragmentos). Filtra *price-fixers* automaticamente e exibe **Venda Rápida**, **Preço Justo** e **Compra Mínima**. |
| **Simulador de Compra** | Monte qualquer peça rara por slot (com valores mínimos de pDPS, Espírito, iLv, Vida, Resistências, Vel. Movimento etc.) ou Unique e veja quanto custa comprar ao vivo + link direto para o Trade Oficial. |
| **Avaliador por Build & Slot** | Regras específicas por slot (ex.: Botas priorizam Vel. de Movimento, Peitoral prioriza Vida/Evasão/Res/Espírito, Arma prioriza Físico/Vel. Ataque/Veneno) + verificação de gemas ativas e futuras (`GUARDAR`). |
| **Build Planner (`.build`)** | Exporta e importa arquivos `.build` oficiais do PoE 2, destacando o caminho completo na árvore do jogo. |
| **Filtro Híbrido FilterBlade** | Lê seu filtro base em `Documents\My Games\Path of Exile 2` e gera `POE2_BuildHud.filter` destacando armas, uniques e gemas da fase atual sem perder suas regras do FilterBlade. |
| **Importador Mobalytics** | Cole o link do guia e importe em 1 clique: cada etapa do autor (Act 1, Act 2… BV Step 3) vira uma fase com gemas, suportes, ícones, equipamento recomendado e árvore. O olho no cabeçalho segue o ato/nível do `Client.txt` e troca a etapa sozinho. Também aceita `.build`, JSON e texto. |
| **Monitor `Client.txt` ao Vivo** | Detecta automaticamente subida de nível, troca de ato/mapa, passivas alocadas/removidas e recarga de filtro (PT-BR e EN). |

---

## ⌨️ Atalhos no Jogo

| Atalho | Ação |
| :---: | :--- |
| **`Ctrl + D`** | *(Dentro do PoE 2)* Passando o mouse sobre qualquer item no inventário, baú, equipamento ou chat: captura o item automaticamente e abre o **popup flutuante de Price Check estilo Overwolf** ao lado do cursor. *(Só ativo quando o PoE 2 está em foco — não interfere em outros apps.)* |
| **`Alt + D`** | Atalho global alternativo para abrir o **popup de Price Check** (funciona dentro ou fora do jogo). |
| **`Ctrl + C`** | Avalia o item contra a build (atualiza *Meu Set*) e mostra o resumo compacto com preço estimado no HUD. |
| **`ESC`** | Fecha o popup de Price Check e devolve o foco diretamente ao Path of Exile 2. |
| **`Alt + H`** | Mostra ou oculta o Overlay HUD. |
| **`Alt + L`** | Trava ou destrava o modo *click-through* (cliques passam direto para o jogo). |

> **Dica:** Para o overlay aparecer perfeitamente sobre o jogo, configure o Path of Exile 2 em **Janela sem Bordas** (*Windowed Fullscreen*).

---

## 🚀 Como Instalar e Usar

### Pré-requisitos
- **Windows 10 / 11**
- **Node.js 18+** (recomendado Node 20 ou 22)

### Passo a passo

1. **Clone o repositório:**
   ```powershell
   git clone https://github.com/gamajose/Auxiliar-POE2.git
   cd Auxiliar-POE2
   ```

2. **Instale as dependências:**
   ```powershell
   npm install
   ```

3. **Inicie o app:**
   - Dê duplo clique em **`Iniciar-POE2-HUD.bat`**, ou execute no terminal:
   ```powershell
   npm start
   ```

4. **Rodar os testes automatizados:**
   ```powershell
   npm test
   ```

---

## 🧩 Como Usar o Mercado no Dia a Dia

1. **Caiu um item no chão / inventário (quanto vale para vender?):**
   - Passe o mouse no item dentro do PoE 2 e aperte **`Ctrl+C`**.
   - Em ~1 segundo aparece no overlay: `VENDA ~42 Ex (0.24 Div) · COMPRA 30 Ex` e o selo (`JACKPOT`, `BOM DROP`, `VALE VENDER`, `BARATO` ou `VENDOR`).
   - Quer refinar a busca? Aperte **`Alt+D`** para marcar/desmarcar mods, ajustar valores mínimos e clicar em **Rebuscar**.
2. **Quer comprar um item para melhorar seu set (quanto custa?):**
   - Abra o Hub → aba **Mercado** → **Simular Compra ("Quanto Custa?")** — ou clique direto em **Ver Preço de Compra** dentro de qualquer slot na aba **Meu Set**.
   - Clique em **Ideais da Build** (ou digite o nome de um Unique), ajuste os valores mínimos e clique em **Calcular Quanto Custa Comprar**.
   - Clique em **Abrir no Trade Oficial ↗** para ir direto à página do Trade 2 com a busca pronta.

---

## 🏗️ Arquitetura do Projeto

```text
Auxiliar-POE2/
├── Iniciar-POE2-HUD.bat          # Atalho rápido no Windows
├── src/
│   ├── core/
│   │   ├── market-price.js       # Motor de preços (Trade2 API + poe.ninja + filtro de price-fixers)
│   │   ├── item-evaluator.js     # Parser PT-BR/EN de itens, pDPS, moedas e avaliação por slot
│   │   ├── ptbr-dict.js          # Dicionário bilíngue (classes, raridades, afixos, gemas, atos)
│   │   ├── build-planner.js      # Exportação/importação oficial .build e progresso da árvore
│   │   ├── filter-generator.js   # Gerador de filtro híbrido FilterBlade
│   │   ├── client-watcher.js     # Monitor em tempo real do Client.txt
│   │   ├── mobalytics-importer.js# Captura e parse de builds do Mobalytics
│   │   ├── build-store.js        # Persistência local (builds, Meu Set, histórico de mercado)
│   │   └── default-build.js      # Preset Acidic Concoction Pathfinder (LV 1 -> Endgame)
│   ├── main/
│   │   ├── index.js              # Processo principal Electron, janelas, clipboard e atalhos globais
│   │   ├── preload.js            # Bridge segura (contextIsolation) para Overlay e Hub
│   │   └── browser-preload.js    # Bridge do navegador embutido do Mobalytics
│   └── renderer/
│       ├── overlay.{html,js,css} # Overlay HUD transparente + Drawer interativo de Price Check
│       ├── hub.{html,js,css}     # Janela Hub (Meu Set, Mercado, Skills, Árvore, Filtro, Import, Live)
│       ├── poe-icons.js          # Catálogo de ícones oficiais WebP e micro-ícones SVG de atributos
│       └── assets/icons/         # 38 ícones oficiais locais do Path of Exile 2 (WebP)
├── docs/images/                  # Screenshots reais da interface
├── tests/core.test.js            # Suíte de testes unitários (node:test)
├── VERSION                       # Versão atual (SemVer)
└── CHANGELOG.md                  # Histórico completo de versões
```

---

## 🔒 Privacidade, Segurança e APIs

- **100% local:** nenhum dado pessoal ou token é enviado para servidores de terceiros.
- **Respeito às APIs oficiais:** consulta apenas endpoints públicos oficiais do Path of Exile 2 Trade (`pathofexile.com/api/trade2`) e cotações públicas do `poe.ninja`, com cache em disco/memória e proteção automática contra *rate limit*.
- **Zero automação proibida:** o aplicativo apenas lê o `Client.txt` e o clipboard (`Ctrl+C`) — não envia inputs automáticos ao jogo nem modifica arquivos binários do cliente.

---

## 📄 Histórico de Versões

Consulte o [CHANGELOG.md](CHANGELOG.md) para detalhes de todas as versões (`v0.1.0` → `v0.5.0`).
