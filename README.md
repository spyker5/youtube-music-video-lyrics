# YouTube Music Video Lyrics

Extensão de navegador que exibe letras sincronizadas sobre o player do **YouTube Music**. Projeto independente do Spotify Video Lyrics.

## Instalar — Chrome, Brave ou Edge

A pasta `dist/` já contém a extensão compilada. Não é necessário instalar Node.js, Spicetify ou fornecer chaves de API para usar.

1. Abra `chrome://extensions` no Chrome, `brave://extensions` no Brave ou `edge://extensions` no Edge.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta `dist/` deste projeto.
4. Abra ou recarregue <https://music.youtube.com/> e reproduza um videoclipe. Mova o mouse sobre o vídeo para encontrar **CC** e **⚙**.

Se recebeu o arquivo `youtube-music-video-lyrics-0.1.1.tgz`, extraia-o primeiro e selecione `package/dist/` no passo 3. Não selecione o arquivo compactado nem a pasta do projeto que fica acima de `dist/`.

## Usar

| Controle | O que faz |
| --- | --- |
| **CC** | Ativa e desativa as legendas. |
| **⚙ → Visual** | Ajusta fonte, cor, fundo e posição vertical. |
| **⚙ → Sync** | Adianta ou atrasa a legenda em passos de 0,1 ou 1 segundo. O ajuste fica salvo por vídeo. |
| **⚙ → Letras** | Mostra as versões compatíveis do LRCLIB e permite selecionar uma delas. A seleção fica salva por vídeo. |
| **Buscar novamente** | Consulta novamente o LRCLIB, ignorando o cache da aba. |

Um ajuste positivo exibe a letra mais cedo; um negativo exibe mais tarde. Vídeos com introduções, cortes ou versões diferentes do áudio podem precisar de ajuste manual. Não há alinhamento automático de edições diferentes.

As legendas são suspensas durante anúncios e trocas de faixa. O identificador do vídeo em reprodução tem prioridade sobre a URL da página, pois é possível navegar no YouTube Music sem trocar a música.

## Compatibilidade e limites

O pacote é destinado ao YouTube Music no desktop com navegadores baseados em Chromium. Chrome, Brave e Edge usam o mesmo formato de extensão; o teste automatizado usa Chromium. Firefox e navegadores móveis não fazem parte desta versão.

A extensão depende de uma letra com timestamps no [LRCLIB](https://lrclib.net/). Letras somente em texto, transmissões ao vivo e faixas sem resultados compatíveis não geram legendas. Não altera a disponibilidade de videoclipes na sua conta. O overlay acompanha o player; modos de áudio que ocultam o player e o Picture-in-Picture nativo não são destinos de exibição suportados.

O YouTube Music não oferece um contrato estável para a interface do player. A extensão lê os elementos da página e os metadados de reprodução; alterações no site podem exigir atualização. A validação automatizada usa um player de teste e respostas sintéticas de letras. A reprodução no site real com a sua conta deve ser conferida após instalar.

## Dados e permissões

O script atua somente em `https://music.youtube.com/*`. O serviço da extensão consulta apenas `https://lrclib.net/api/search`, enviando título e artista para buscar letras. Não envia cookies da sua conta nessas consultas.

Preferências, ajustes de sincronização e escolhas de letras ficam em `chrome.storage.local`, no perfil do navegador. O cache de resultados fica na memória da aba. A extensão identifica o cliente nas consultas, limita requisições simultâneas e respeita o cabeçalho `Retry-After` do provedor. Não há analytics, servidor próprio, acesso a cookies ou acesso geral às outras páginas.

## Desenvolver

Use Node.js 22 ou superior e npm. A versão inicial foi verificada com Node.js 26.

```bash
npm ci
npm run check
```

`check` verifica TypeScript, executa os testes locais e gera `dist/`. Depois de modificar o código, execute `npm run build`, recarregue a extensão na tela de extensões e recarregue a aba do YouTube Music.

Para testar a extensão real em um perfil descartável do Chromium, usando uma página de teste e letras sintéticas:

```bash
npx playwright install chromium
npm run build
npm run test:browser
```

Se já tem uma instalação compatível do Chromium, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE` com o caminho do executável. O teste não acessa a sua sessão pessoal e não testa a API real do LRCLIB. O navegador precisa poder iniciar processos e usar os recursos de sistema que não estão disponíveis em alguns sandboxes.

Para gerar um pacote compilado para compartilhar:

```bash
npm run package
```

O resultado fica em `artifacts/`. O pacote contém `dist/`, README, licença e metadados npm; quem recebe não precisa compilar.

## Resolver problemas

| Local / sintoma | Causa provável | Correção |
| --- | --- | --- |
| Tela de extensões: manifest não encontrado | Pasta incorreta | Selecione `dist/`, onde está `manifest.json`. |
| Player: botões não aparecem | Aba aberta antes da instalação, anúncio ou player oculto | Recarregue a aba, aguarde o anúncio terminar e abra um videoclipe no player. |
| Letras: nenhuma letra compatível | Registro ausente ou metadados diferentes | Confira o título e artista mostrados na aba Letras e use Buscar novamente. |
| Legenda fora do tempo | Introdução ou edição diferente | Ajuste Sync ou selecione outra versão em Letras. |
| Letras: erro de rede ou provedor ocupado | Falha de conexão, timeout ou limite do LRCLIB | Aguarde o tempo informado e clique em Buscar novamente. Se a extensão foi atualizada, recarregue a página. |

Para desativar, use o interruptor da extensão na tela de extensões do navegador. Para remover, use **Remover** nessa mesma tela.

## Referências da implementação

As decisões e limites da integração estão registrados em [docs/integration.md](docs/integration.md).
