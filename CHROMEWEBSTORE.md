# Chrome Web Store Listing — SGD Monitor — Solicitações

> Last Updated: 2026-12-04

## Store Listing

**Extension Name** [REQUIRED]
SGD Monitor — Solicitações

**Short Description** [REQUIRED]
Monitora solicitações no SGD por classificação e situação, com alertas instantâneos, filtro por setor e painel rápido.

**Detailed Description** [REQUIRED]
Acompanhe novas solicitações e atualizações no SGD em tempo real, filtrando apenas as classificações e situações do seu setor.

RECURSOS PRINCIPAIS
• Monitoramento por classificação — escolha apenas as classificações do seu setor (como Relatório, Conversão, Atend-Externo, Funcional, Técnica, Performance ou Secundários)
• Filtro flexível de situações — acompanhe Todas, o preset Não Concluídas (que oculta encerradas e respondidas ao cliente) ou combine várias situações específicas
• Alertas inteligentes — receba notificações quando uma nova solicitação entrar no seu setor, mudar de classificação, receber retorno do cliente ou for atribuída ao seu usuário
• Etiqueta Novo (até 5 min) — destaque imediato para solicitações recém-criadas ou com retorno recente do cliente
• Painel flutuante rápido na tela do SGD — botão discreto no canto inferior direito com contador incremental e acesso rápido às 8 últimas solicitações modificadas
• Notificações laterais clicáveis — até 3 avisos flutuantes no canto direito da tela do SGD; clique para abrir a solicitação ou no botão X para dispensar
• Controle de foco — modo Não Perturbe (30 min, 1 hora ou até o fim do dia), filtro de quem dispara alerta (todas, sem responsável/minhas ou apenas minhas) e horário comercial configurável
• Perfis por setor e Tema Escuro — exporte e importe configurações em arquivo JSON para padronizar a equipe e alterne entre tema Claro, Escuro ou Automático

COMO USAR
1. Instale a extensão e mantenha sua conta conectada em uma aba do SGD
2. Na primeira abertura, selecione as classificações e a situação padrão do seu setor
3. Use o ícone na barra do navegador ou o botão de sininho na tela do SGD para consultar a fila e abrir qualquer solicitação com um clique
4. Ajuste intervalo de verificação, alertas, horário comercial e tema na aba Configurações

PRIVACIDADE
Esta extensão não coleta, não armazena em servidores externos e não compartilha nenhum dado pessoal ou conteúdo de solicitações com terceiros. Todas as configurações, filtros e histórico recente ficam salvos exclusivamente no seu próprio navegador. A extensão utiliza apenas a sua sessão já autenticada no portal do SGD e nunca solicita nem armazena sua senha.

PERMISSÕES
• Acesso ao endereço sgd.dominiosistemas.com.br — necessário para consultar a lista de solicitações da sua sessão ativa e exibir o painel rápido e os avisos flutuantes dentro do SGD
• Notificações — emite avisos no navegador quando novas solicitações ou movimentações são detectadas
• Alarmes — executa verificações periódicas no intervalo escolhido pelo usuário (a partir de 1 minuto)
• Armazenamento local — guarda suas preferências, filtros do setor e histórico recente de alertas no próprio dispositivo

SUPORTE
Dúvidas, sugestões ou relato de problemas: entre em contato pelo e-mail [PREENCHER SEU E-MAIL DE SUPORTE].

Versão 2.1.0 — Novo visual organizado em sub-abas, botão flutuante com contador zerável, modo Não Perturbe, horário comercial, alertas de atribuição, exportação de perfil por setor e suporte a tema escuro.

**Category** [REQUIRED]
Productivity (Produtividade)

**Single Purpose** [REQUIRED]
Monitora solicitações de suporte no portal SGD conforme as classificações e situações escolhidas pelo usuário e emite notificações quando há novas entradas, transferências ou atualizações.

**Primary Language** [REQUIRED]
Português (Brasil)

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `extension/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ⬜ Capturar antes do envio | `store-assets/screenshot-1-lista.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ⬜ Capturar antes do envio | `store-assets/screenshot-2-config.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ⬜ Capturar antes do envio | `store-assets/screenshot-3-painel-sgd.png` |
| Small Promo Tile [RECOMMENDED] | 440×280 PNG | ✅ Ready | `store-assets/promo-small-440x280.png` |

### Screenshot Notes
Antes de subir, tire 2 ou 3 capturas em **1280×800** (lembre-se de ocultar/borrar nomes reais de clientes se for publicação pública ou se quiser manter sigilo):
1. **Screenshot 1:** Tela do SGD com o popup da extensão aberto na aba **Solicitações** mostrando filtros rápidos (`Novos`, `Minhas`, `Sem resp.`) e a lista limpa.
2. **Screenshot 2:** Popup da extensão na aba **Configurações** (mostrando a seleção de classificações e situações *Não Concluídas*).
3. **Screenshot 3:** Tela do SGD mostrando o **botão de sininho flutuante** aberto com as últimas modificadas e um **toast lateral** à direita.

---

## Permissions Justification

Copie e cole cada justificativa abaixo no campo correspondente da aba **Práticas de privacidade** no Chrome Web Store Developer Dashboard:

| Permission | Type | Justification |
|------------|------|---------------|
| `alarms` | permissions | Schedules periodic background checks (at the user-configured interval, minimum 1 minute) to detect new, reclassified, assigned, or updated support tickets in the SGD portal. |
| `notifications` | permissions | Displays native desktop notifications when new or updated support tickets match the user's selected classifications and notification rules; clicking a notification opens the ticket directly. |
| `storage` | permissions | Stores user preferences (selected classifications, situations, theme, working hours, do-not-disturb state), quick filter states, and the local snapshot/history of seen tickets strictly on the user's device. |
| `offscreen` | permissions | Plays a short user-configurable audio chime via Web Audio API when a new matching ticket notification is triggered, since Manifest V3 service workers cannot access audio playback APIs directly. |
| `tabs` | permissions | Finds an open SGD portal tab (`https://sgd.dominiosistemas.com.br/*`) to perform same-origin checks using the user's active authenticated session, syncs floating alerts across open SGD tabs, and opens tickets in a new tab when clicked. |
| `scripting` | permissions | Injects the extension's content script into already-open `https://sgd.dominiosistemas.com.br/*` tabs immediately after installation or update so monitoring and floating notifications work without requiring the user to manually reload their SGD tabs. |
| `https://sgd.dominiosistemas.com.br/*` | host_permissions | Strictly scoped to the SGD portal domain so the extension can read the ticket listing filtered by the user's selected classifications/situations using their active session and render the optional floating quick-list drawer and toast notifications on SGD pages. |

### Remote Code Justification (Dashboard Checkbox)
- **Are you using remote code?** **No, I am not using remote code.**
- All JavaScript, CSS, and HTML files are bundled directly inside the extension package. No external scripts, CDNs, or dynamic code evaluation are used.

---

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** **No** (todos os dados lidos das páginas do SGD permanecem 100% locais no navegador do usuário e nunca são enviados a servidores externos, analytics ou terceiros).

> **Nota para o formulário da CWS:** Como a extensão lê conteúdo da página do SGD localmente para exibir a lista e notificações, caso queira ser 100% conservador no formulário de declaração, você pode manter **"Não coletamos dados do usuário"** (já que a definição da CWS considera "coleta" o envio de dados para fora do dispositivo do usuário) e reforçar isso na Política de Privacidade pública.

### Data Use Certification
Marque as 3 certificações obrigatórias no painel:
- [x] Não vendemos nem transferimos dados do usuário para terceiros fora dos casos de uso aprovados
- [x] Não usamos nem transferimos dados do usuário para finalidades não relacionadas à função principal do item
- [x] Não usamos nem transferimos dados do usuário para determinar capacidade de crédito ou empréstimos

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
`[INSERIR URL PÚBLICA APÓS HOSPEDAR docs/privacidade.html]`

> Um arquivo pronto foi criado em `docs/privacidade.html`. Você pode hospedá-lo gratuitamente em 1 minuto usando **GitHub Pages**, **Netlify Drop** (`app.netlify.com/drop`), **Google Sites** ou no site da sua empresa.

---

## Distribution

- **Visibility (Recomendado para uso da empresa):** **Unlisted (Não listado)** — só quem receber o link direto da loja consegue instalar, e todos recebem atualizações automáticas do Chrome. *(Se quiser disponibilizar para qualquer usuário do SGD no Brasil, escolha **Public**.)*
- **Regions:** Brasil (ou Todas as regiões).

---

## Developer Info

- **Publisher Name** [REQUIRED]: `[PREENCHER SEU NOME OU NOME DA EMPRESA]`
- **Contact Email** [REQUIRED]: `[PREENCHER E-MAIL MONITORADO]`
- **Support Email / URL** [RECOMMENDED]: `[PREENCHER E-MAIL OU URL DE SUPORTE]`

---

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 2.1.0 | 2026-12-04 | Lançamento inicial para Chrome Web Store: monitoramento por classificação e situação, preset Não Concluídas, alertas de nova entrada/transferência/atribuição/retorno do cliente, etiqueta Novo (5 min), botão flutuante com contador zerável e top 8 modificadas, toasts laterais, Não Perturbe, horário comercial, tema escuro, proteção anti-429 e exportação/importação de perfil JSON. | Draft |

---

## Review Notes

### Known Issues / Limitations
- Requer que o usuário possua conta ativa no portal `sgd.dominiosistemas.com.br` e mantenha pelo menos uma aba do portal aberta no navegador para que a consulta ocorra na sessão autenticada.
- Para revisores da Chrome Web Store (campo *Instruções para teste*): explicar que se trata de uma ferramenta de produtividade voltada para usuários autenticados do portal corporativo SGD (`sgd.dominiosistemas.com.br`); sem login no SGD, o popup de onboarding, a tela de configurações, os filtros, o tema escuro, a importação/exportação de perfil e o botão "Testar alerta" podem ser testados livremente.
