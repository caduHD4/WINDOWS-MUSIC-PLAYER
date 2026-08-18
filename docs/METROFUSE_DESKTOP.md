# MetroFuse+ Desktop

Cliente MetroFuse+ para Windows e Linux, construído sobre a interface e as animações do NovaTune. O catálogo inicial é o YouTube Music em português/Brasil e a biblioteca local original permanece disponível.

## Arquitetura

- `main/metrofuse/providers`: registro ordenado, matching, seleção manual e adapters dos oito providers.
- `main/metrofuse/streamCache.js`: protocolo `nova-media`, cache completo/parcial, ranges, preload e decriptação específica.
- `main/metrofuse/credentialVault.js`: cookies, tokens e segredos protegidos pelo `safeStorage` do Electron; nenhum segredo é gravado em `settings.json`.
- `main/metrofuse/integrations`: Discord Rich Presence, Last.fm, Spotify Canvas e protocolo Protobuf do Ouvir Juntos.
- `main/metrofuse/settingsSchema.js`: opções validadas e limites equivalentes aos recursos desktop.

URLs temporárias permanecem somente na memória. O renderer recebe `nova-media://stream/<token>`. A primeira reprodução completa divide os bytes entre playback e cache, sem uma segunda transferência. O preload baixa somente o prefixo adaptativo.

## Providers

| Provider | Implementação desktop |
|---|---|
| YouTube Music | Home, pesquisa, matching e stream progressivo via YouTube.js |
| SoundCloud | descoberta dinâmica do client ID, pesquisa e stream progressivo |
| Deezer | pesquisa, resolvers configuráveis, fallback de qualidade e BF-CBC-STRIPE no cache compartilhado |
| TIDAL | pesquisa pública, resolvers configuráveis, FLAC/AAC progressivo e leitura de manifesto JSON direto |
| Qobuz | instâncias Kenny configuráveis, pesquisa, qualidade 5/6/7/27 e fallback |
| Apple Music | token AMP, pesquisa validada e resolver AAC/AC3/Atmos com fallback |
| Amazon Music | busca Web, resolver ASIN e decriptação CMAF/CENC por FFmpeg empacotado |
| Instagram | pesquisa autenticada e stream progressivo com cookie protegido |

TIDAL e Qobuz não possuem instância pública padrão no código Android: o usuário precisa informar endpoints compatíveis. Streams TIDAL que retornem apenas MPD segmentado são rejeitados com segurança e passam ao próximo provider. O preload Amazon é desativado para CENC; a reprodução continua disponível via FFmpeg e o resultado decodificado pode alimentar o cache.

Em 17/08/2026, os dois resolvers Deezer presentes no Android estavam indisponíveis (um retornava “Site Unavailable” e o espelho Render estava suspenso), e a API Amazon `showSearch` retornava HTTP 500. São dependências externas substituíveis nas configurações, não falhas silenciosamente tratadas como suporte ativo.

## Integrações

- Spotify Canvas: cookie `sp_dc` no cofre, resolução do URI Spotify, endpoint Canvaz/Protobuf e vídeo mudo em loop no player.
- Discord: Rich Presence pelo IPC local do cliente Discord; exige o Application ID configurado pelo proprietário do projeto.
- Last.fm: login móvel, sessão protegida, now-playing, scrobble pelo progresso realmente ouvido e love/unlove.
- Ouvir Juntos: mesmo envelope Protobuf/WebSocket do Android; criar/entrar/sair, aprovação e sincronização de faixa, play, pause, seek e volume.

## Segurança e limites

- Credenciais nunca são incluídas no Git, logs ou arquivo comum de preferências.
- DRM não é burlado. CENC Amazon usa a chave retornada pelo resolver da própria integração e FFmpeg; ausência de chave cancela apenas aquele provider.
- Android Auto, Media3, permissões e serviços Android não se aplicam ao desktop.
- Discord depende do cliente Discord aberto e de um Application ID válido.
- Canvas, Instagram e Last.fm dependem das contas/cookies fornecidos pelo próprio usuário.

## Validação

```bash
npm ci
npm test -- --runInBand
npm run build:main
npm run build:win
npm run build:linux
```

O repositório preserva a licença não comercial e os avisos do NovaTune. Consulte `LICENSE` antes de redistribuir.
