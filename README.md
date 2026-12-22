# SGD Monitor — Solicitações

Extensão para **Google Chrome / Microsoft Edge** (Manifest V3) que monitora solicitações do **SGD (Domínio Sistemas)** por classificação e situação, com alertas instantâneos, filtro por setor e painel rápido.

> **Versão atual:** `v2.3.1` · **Download direto:** [`dist/sgd-monitor-v2.3.1.zip`](https://github.com/Lamezon/SGD-Notify/raw/main/dist/sgd-monitor-v2.3.1.zip)

---

## Principais recursos

### Monitoramento e filtros
- **Classificações do seu setor:** escolha exatamente quais acompanhar (`FUNCIONAL`, `TÉCNICA`, `RELATÓRIO`, `CONVERSÃO`, `SECUNDARIOS`, `PERFORMANCE`, `ATEND-EXTERNO`).
- **Situações flexíveis:** preset **Não Concluídas**, **Pendentes** ou seleção individual das situações do SGD.
- **Filtros inteligentes:**
  - Ignorar concluídas, canceladas e estados de versão liberada (`Versão Liberada`, `Liberado em versões anteriores`, `Liberado antecipadamente`).
  - Ignorar pendentes na Domínio / Suporte (`Pendente - Domínio Sistemas`, `Pendente Suporte Nível 1/2`, `Aguardando Versão`, `Versão em Desenvolvimento`).
- **Período de busca configurável:** `90 dias`, `180 dias`, `365 dias` ou `Sem limite de data` (útil para não perder chamados antigos reabertos).
- **Filtro por módulo e responsável**, além de filtros rápidos (*Novos*, *Minhas*, *Sem resp.*, *SLA*).

### Alertas em tempo real
- **Detalhe do que mudou:** identifica e exibe o motivo em cada alerta (`Entrou como …`, `De X → você`, `Classificação A → B`, `Situação anterior → nova` ou `+N trâmite(s)`).
- **Canais integrados:** notificações nativas do sistema, toasts laterais no SGD (máximo de 3 visíveis), sininho flutuante acima do robozinho com lista de notificações e alerta sonoro discreto.
- **Limpeza sincronizada:** botão **Limpar** apaga a lista de notificações, fecha os toasts, limpa as notificações nativas e zera os contadores do sininho e do ícone da extensão. Descarte individual (`×`) por item.
- **Não Perturbe (DND):** silencie por 30 min, 1 h ou até o fim do dia — o selo `SIL` expira automaticamente no horário certo.
- **Horário comercial:** pause consultas fora do expediente configurado.

### Produtividade no atendimento
- **Destaque e filtro de SLA:** tempo colorido em âmbar/vermelho configurável (*Atenção* padrão `2h`, *Urgente* padrão `24h`, ou `0` para desativar) apenas para chamados que aguardam ação.
- **Ordenação:** *Recentes*, *Antigas* ou *Críticas* no topo.
- **Ações por chamado (ao passar o mouse):**
  - `★` Fixar chamado no topo da lista.
  - `✎` Adicionar nota rápida local (ex.: *"aguardando retorno às 15h"*).
  - `🔔 / 🔕` Silenciar alertas de um `#SSC` específico sem afetar a classificação inteira.
- **Copiar `#SSC` com 1 clique** direto na lista.
- **Resumo expansível da fila** com contagem por situação e por responsável.
- **Foco inteligente de abas:** clicar em um chamado ou em *Abrir SGD* traz a aba já aberta para frente em vez de duplicá-la.
- **Atalho de teclado:** `Alt+Shift+S` abre o painel já focado na busca; `Enter` abre o primeiro chamado listado.

### Estabilidade e gestão de equipe
- **Pausa com PC ocioso / bloqueado:** reduz requisições desnecessárias, renovações de WAF e risco de Erro 429; ao voltar, consulta automaticamente.
- **Proteção contra Erro 429 / WAF:** intervalo mínimo de 1 minuto, espaçamento entre requisições, backoff exponencial e liberação imediata ao recarregar a aba do SGD (`F5`).
- **Perfis rápidos:** salve até 8 combinações locais (ex.: *Plantão*, *Só minhas*) e alterne em 1 clique.
- **Exportar / Importar `.json`:** compartilhe a configuração padrão do seu setor com novos integrantes.
- **Aviso automático de atualização:** verifica `version.json` no GitHub a cada 12h e exibe o selo `Nova vX.Y.Z ↓` no rodapé quando houver versão mais recente (também há verificação manual em *Configurações → Visual & Perfil*).
- **Tema Claro / Escuro / Automático.**

---

## Como instalar (Chrome / Edge)

1. Baixe o arquivo [`sgd-monitor-v2.3.1.zip`](https://github.com/Lamezon/SGD-Notify/raw/main/dist/sgd-monitor-v2.3.1.zip).
2. Clique com o botão direito no `.zip` e escolha **Extrair Tudo…** em uma pasta fixa do computador (ex.: `C:\SGD-Monitor`).
   - **Importante:** não apague essa pasta depois, pois o navegador lê a extensão diretamente dela. Evite pastas de rede que possam oscilar.
3. No navegador, acesse:
   - **Google Chrome:** `chrome://extensions`
   - **Microsoft Edge:** `edge://extensions`
4. Ative o **Modo do desenvolvedor** (canto superior direito).
5. Clique em **Carregar sem compactação** e selecione a pasta extraída (onde está o `manifest.json`).
6. Fixe o ícone do **SGD Monitor** na barra de extensões (ícone de quebra-cabeça → alfinete).
7. Abra o plugin, selecione as classificações do seu setor e clique em **Começar a monitorar**.
8. Mantenha **uma aba do SGD aberta e logada** no navegador para o monitoramento funcionar.

---

## Como atualizar

1. Quando aparecer o selo **`Nova vX.Y.Z ↓`** no rodapé do plugin (ou em *Configurações → Visual & Perfil → Verificar atualizações*), clique para baixar o novo `.zip`.
2. Extraia substituindo os arquivos dentro da **mesma pasta** onde instalou (`C:\SGD-Monitor`).
3. Abra `chrome://extensions` (ou `edge://extensions`) e clique no ícone de **atualizar (↻)** no cartão do SGD Monitor.
4. Dê `F5` na aba do SGD. Suas configurações, notas e perfis salvos são mantidos.

---

## Privacidade e segurança

- **100% local no navegador:** configurações, alertas, notas e perfis ficam apenas no armazenamento local da extensão.
- **Sem coleta de credenciais:** a extensão utiliza apenas a sessão que já está aberta e autenticada na sua aba do SGD. Nenhum dado de solicitação sai do seu computador.
- **Única comunicação externa:** leitura do arquivo [`version.json`](version.json) neste repositório para verificar se há nova versão disponível.
- Veja também [`docs/privacidade.html`](docs/privacidade.html).

---

## Publicar uma nova versão (mantenedores)

1. Atualize o campo `"version"` em [`extension/manifest.json`](extension/manifest.json).
2. Execute o script de empacotamento na raiz do projeto:
   ```powershell
   .\package-extension.ps1
   ```
   Ele remove ZIPs antigos em `dist/`, gera `dist/sgd-monitor-vX.Y.Z.zip` e atualiza automaticamente o [`version.json`](version.json).
3. Atualize o número de versão em [`dist/COMO-INSTALAR.txt`](dist/COMO-INSTALAR.txt) e neste `README.md`.
4. Envie para o GitHub:
   ```powershell
   git add .
   git commit -m "Release vX.Y.Z"
   git push
   ```

---

## Estrutura do repositório

```text
extension/               Código-fonte da extensão (Manifest V3)
  background/            Service worker (agendamento, alertas, SLA, idle, updates)
  content/               Bridge na página do SGD (toasts laterais e sininho flutuante)
  icons/                 Ícones 16x16, 48x48 e 128x128
  lib/                   Regras de domínio e parser HTML do SGD
  offscreen/             Alerta sonoro via Web Audio API
  popup/                 Interface do popup (Solicitações, Alertas, Configurações)
dist/                    Pacote .zip pronto para uso e guia COMO-INSTALAR.txt
docs/                    Página de política de privacidade
store-assets/            Assets promocionais
package-extension.ps1    Script para gerar novo .zip e sincronizar version.json
version.json             Metadados da versão atual para verificação de atualizações
```
