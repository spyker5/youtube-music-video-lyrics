# Integração e validação

## Fontes consultadas em 2026-12-08

- [LRCLIB — documentação oficial](https://lrclib.net/docs.md): contrato estável de `GET /api/search`, campos `syncedLyrics`, parâmetros de busca, identificação do cliente e `Retry-After`.
- [Chrome — requisições de rede](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests): requisições executadas no service worker com permissão somente para o LRCLIB.
- [Chrome — content scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts): leitura dos metadados no mundo MAIN e código privilegiado em contexto isolado.

O Orbit encontrou o recurso `urn:orbit:endpoint:v1:aNSr7K2aCOmsAZRxPF8wnx4AKDJGLPRH:crowd:search-for-lyrics-record`, relativo a `/api/v2/search`. O brief avaliou esse endpoint como atendimento parcial: é beta e retorna resumos sem o texto da letra. Por isso foi mantido `/api/search`, cujo contrato estável foi confirmado diretamente na documentação oficial. O mock beta encontrado não foi usado para validar o endpoint v1.

O Postman disponível no ambiente inicial não reconheceu `postman status`; busca autenticada, Context Graph e descoberta de mocks de outras equipes foram omitidos. Não há dependências privadas nem credenciais neste projeto.

## Verificação reproduzível

`npm run check` testa parsing de timestamps, sincronização após seek, seleção por metadados e duração, fallback de busca, cancelamento, cache, mensagens do service worker, validação de respostas e respeito a `Retry-After`, inclusive depois de reiniciar o worker.

`npm run test:browser` carrega o pacote MV3 real em um perfil temporário do Chromium. A página imita o DOM do player e fornece metadados sintéticos. Somente o fetch do provedor no worker é substituído por respostas sintéticas. O teste verifica a comunicação entre contextos, CC, ajuste de tempo, aparência, seleção de versão, persistência após reload, anúncios, navegação SPA, mudança de título no mesmo vídeo e estados sem letra / erro.

Esses testes não comprovam a compatibilidade com o DOM atual do site ao vivo nem a disponibilidade do LRCLIB em tempo real. Não foi feita validação com a conta pessoal do usuário. Depois da instalação, conferir um videoclipe, uma troca de faixa, tela cheia e o ajuste de Sync na sessão real. Os seletores e o método de metadados do player não têm garantia pública de estabilidade.

## Organização

`bridge.ts` lê os metadados públicos do player no contexto MAIN e publica apenas os dados da faixa. `player.ts` valida a mensagem no contexto isolado. `network.ts` solicita a busca ao service worker. `background.ts` valida origem e parâmetros e usa um endereço HTTPS fixo, sem receber URLs arbitrárias. Ajustes usam armazenamento da extensão e não o armazenamento da página.

Requisições de buscas canceladas podem terminar no worker, mas o resultado é descartado pelo content script. Cada consulta tem timeout de 12 segundos. Requisições entre abas são serializadas; cooldown do provedor é persistido. Não há retentativa automática indefinida.

## Correção dos cliques — versão 0.1.1

Os controles antes eram filhos de `#movie_player`. Foi reproduzido o bloqueio com o player em um contexto de empilhamento e uma camada irmã cobrindo a área do vídeo: o Chromium identificou a camada irmã como interceptadora dos eventos, mesmo com `z-index: 100000` nos botões. O deslocamento vertical não resolve essa relação de empilhamento. Esse cenário é uma reprodução controlada do sintoma relatado; não foi inspecionada a sessão real do usuário.

Os controles agora são montados fora da árvore interna do player, usando um popover manual na camada superior do navegador quando disponível. A posição segue a área do vídeo, incluindo scroll, resize e tela cheia. Em navegadores sem Popover API, o elemento usa posição fixa e z-index no body. O fundo não intercepta os cliques do player. O auto-hide mantém controles sob o mouse ou com foco acessíveis.

O teste de regressão primeiro falhou com a versão anterior por interceptação da camada nativa simulada. Depois da correção, cliques reais em CC e configurações, hit-testing por `elementFromPoint`, cliques na área nativa, entrada e saída de tela cheia e resize passaram com a mesma camada presente. Os demais cenários do teste do navegador também passaram. Referência: [Popover API e camada superior](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using).
