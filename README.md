# 🏐 Pelada Vôlei

Aplicativo mobile-first para organizar pelada de vôlei: cadastro de jogadores, sorteio de times,
tabela de jogos, placar e histórico. Funciona **100% offline** (dados no `localStorage`, sem
backend e sem login) e é empacotado como APK Android com Capacitor.

## Funcionalidades

- **Jogadores:** nome, iniciante, "convidado de…", presença do dia, colar, copiar e compartilhar a
  lista.
- **Regras do sorteio:** pares de jogadores que ficam **sempre juntos** ou **sempre separados**.
- **Sorteio:** por jogadores por time (6x6, 4x4, 3x3) ou quantidade de times, com coringas
  opcionais para completar times.
- **Ajuste manual:** depois do sorteio, troque ou mova jogadores entre os times (o app avisa se
  isso quebra alguma regra).
- **Times personalizados:** nome e cor de cada time, usados nos jogos, no ranking e nos textos.
- **Jogos:** todos contra todos, com ranking por vitórias e saldo de pontos. Dá para inverter os
  lados de um jogo (time A x B vira B x A).
- **Placar:** meta configurável, toque longo desfaz ponto, vibração e tela sempre ligada. Uma
  barra fixa mostra o jogo em andamento em qualquer aba.
- **Histórico:** salva as últimas 50 peladas. Permite corrigir vencedor e placar de uma pelada
  salva, filtrar por período e jogador, e apagar tudo.
- **Estatísticas por jogador:** presenças, % de frequência, vitórias, derrotas e aproveitamento,
  calculados a partir do histórico.
- **Compartilhar:** menu nativo do Android (ou copiar o texto) para times, resumos e lista.
- **Visual:** estilo iOS, com tema claro e escuro. Responsivo: no celular usa a barra de abas
  embaixo; em tablet e computador, menu lateral e telas em colunas.
- **Segurança de uso:** confirmações próprias nas ações perigosas e aviso com **Desfazer** ao
  excluir.

### Regras do sorteio

1. Só entram os jogadores marcados como presentes.
2. Convidado e anfitrião **sempre** ficam no mesmo time (prioridade máxima), assim como os pares
   marcados como "juntos".
3. Pares marcados como "separados" caem em times diferentes sempre que for possível; se não for,
   o app avisa.
4. Iniciantes são separados em times diferentes; se houver mais iniciantes que times, ou
   anfitrião e convidado iniciantes, o app avisa.

## Versão web

A versão web é publicada automaticamente no **GitHub Pages** a cada atualização da branch `main`
(workflow `.github/workflows/pages.yml`): <https://carloosf.github.io/volei-times/>.

Os dados ficam no `localStorage` do navegador usado (não são enviados a nenhum servidor), então
cada aparelho e cada navegador têm a sua própria lista e o seu próprio histórico. Na web, vibração
e tela sempre ligada não funcionam, e "Compartilhar" cai em copiar o texto quando o navegador não
oferece o menu de compartilhar.

### Layout de computador (a partir de 1280 px)

No computador o site não é o app esticado: o layout muda para o jeito de usar com mouse e teclado
(celular e telas menores continuam iguais).

- **Mesa de jogo (aba Times):** configuração e sorteio à esquerda, os times no centro e, à direita,
  ranking e jogos com o jogo em andamento fixo no topo. Arraste um jogador para outro time para
  movê-lo, ou solte sobre outro jogador para trocar.
- **Placar em tela cheia (TV):** botão "Tela cheia" ou tecla `F`. Clique soma ponto, clique
  direito tira; `Esc` sai.
- **Atalhos do placar** (modo placar ligado): `←` e `→` somam ponto para cada lado (`Shift` tira),
  `Z` desfaz, `Espaço` finaliza o jogo, `I` inverte os lados, `?` mostra a lista.
- **Jogadores em tabela:** presença, nome (edita na linha), iniciante, convidado de e regras num
  lugar só; busca sem acento (`/`) e ordenação por nome ou presença.
- **Histórico:** lista de peladas ao lado do detalhe; estatísticas em tabela ordenável.
- **Menu lateral:** mostra a situação da sincronização e abre o convite do grupo (código e QR).

A lógica do placar (`src/lib/scoring.ts`), dos atalhos (`src/lib/shortcuts.ts`) e da busca de
jogadores (`src/lib/playerView.ts`) é pura e tem testes; o detector de tela larga é `useWide()`
em `src/lib/useMedia.ts`.

**Ativar o Pages (uma vez só):** no GitHub, abra **Settings > Pages** do repositório e, em
**Build and deployment > Source**, escolha **GitHub Actions**.

## Rodar em outra máquina

### Para mexer no app (web)

Precisa de [Git](https://git-scm.com) e [Node.js](https://nodejs.org) 20 ou superior.

```bash
git clone https://github.com/carloosf/volei-times.git
cd volei-times
npm ci
npm run dev
```

O endereço local aparece no terminal (normalmente `http://localhost:5173`).

### Para gerar o APK

Além do Node, precisa de:

- **JDK 17**
- **Android SDK** com `platforms;android-34`, `build-tools;34.0.0` e `platform-tools`
  (o jeito mais fácil é instalar o [Android Studio](https://developer.android.com/studio))
- Variável `ANDROID_HOME` apontando para o SDK, ou o arquivo `android/local.properties` com
  `sdk.dir=CAMINHO_DO_SDK` (o Android Studio cria sozinho)

Depois de clonar e rodar `npm ci`:

```bash
npm run cap:sync
cd android
./gradlew assembleDebug        # no Windows: .\gradlew.bat assembleDebug
```

O APK sai em `android/app/build/outputs/apk/debug/app-debug.apk`. Se preferir o Android Studio:
`npm run cap:open` e **Build > Build APK(s)**.

> **Atenção ao atualizar o app no celular:** o APK de debug é assinado com uma chave própria de
> cada computador. Um APK gerado em outra máquina não instala por cima do anterior, e
> **desinstalar apaga os dados do app** (jogadores e histórico). Para manter a mesma assinatura,
> copie o arquivo `~/.android/debug.keystore` da máquina antiga para a nova (não o envie ao
> GitHub).

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento |
| `npm test` | testes (Vitest) |
| `npm run lint` | checagem do Biome |
| `npm run format` | corrige a formatação |
| `npm run build` | checa os tipos e gera `dist/` |
| `npm run cap:sync` | build + cópia para o projeto Android |
| `npm run cap:open` | abre no Android Studio |

## Estrutura

```
src/
  lib/          regras puras e testadas
    drawTeams.ts   sorteio, coringas, ajuste manual e avisos
    rules.ts       regras juntos/separados entre jogadores
    teams.ts       nome e cor dos times
    schedule.ts    tabela de jogos, ranking e placar
    history.ts     histórico (edição de jogos, filtros)
    stats.ts       estatísticas por jogador
    utils.ts       persistência, textos para WhatsApp
    device.ts      vibração, tela ligada, toque longo, compartilhar
    sync/          camada única de dados (ver abaixo)
  components/   telas e componentes (ui.tsx = base do visual, feedback.tsx = diálogos e avisos)
  index.css     cores dos temas claro e escuro
assets/         ícone e splash de origem
scripts/        make-assets.mjs gera os PNGs de assets/
android/        projeto nativo do Capacitor
```

### Camada de dados (`src/lib/sync/`)

As telas não usam `localStorage` direto: leem e gravam pelo hook `useSynced(K.players)` (mesma forma
do `useState`). `keys.ts` lista todos os dados do app, com o escopo de cada um (`shared` = dado do
grupo, `device` = preferência do aparelho) e as mesmas chaves `vt.*` de sempre. `store.ts` define
a interface `DataStore`; hoje a única implementação é o `LocalStore` (tudo no aparelho). Isso
prepara o app para a sincronização em tempo real sem mexer nas telas.

Para refazer ícone e splash:

```bash
node scripts/make-assets.mjs
npx capacitor-assets generate --android
```

## Problemas comuns

**Gradle falha com `PKIX path building failed`:** algum antivírus ou proxy está inspecionando o
HTTPS. Crie uma cópia do `cacerts` do JDK com o certificado raiz dele (`keytool -importcert`) e
aponte para ela no `gradle.properties` do **seu usuário** (`~/.gradle/gradle.properties`), sem
alterar o do projeto:

```properties
systemProp.javax.net.ssl.trustStore=CAMINHO/truststore.jks
systemProp.javax.net.ssl.trustStorePassword=changeit
```

**`invalid source release: 21`:** algum plugin do Capacitor foi atualizado para uma versão do
Capacitor 7 ou mais novo. Este projeto usa o Capacitor 6 (ex.:
`@capacitor-community/keep-awake@5`).

## Sincronização em tempo real (grupo)

O app pode sincronizar os dados do grupo pela nuvem (Firebase/Firestore, plano gratuito). É opcional: sem grupo, tudo continua só neste aparelho.

- **Grupo:** o botão com a bolinha de conexão (no topo) abre a tela do grupo. Um aparelho cria o grupo, e os outros entram com o **código** (ou o link/QR). Não há contas: quem tem o código lê e edita tudo.
- **Entrar:** digitando/colando o código ou o link, ou lendo o QR com a câmera (dentro do app, em "Ler QR", ou com a câmera do celular, que abre o link da versão web).
- **Primeira sincronização:** se o aparelho já tinha jogadores e o grupo também, o app mostra a regra antes de aplicar: jogadores com o mesmo nome (sem diferenciar maiúsculas, acentos e espaços) viram um só, valendo o cadastro do grupo; os novos e as regras novas são adicionados; sorteio e configurações do grupo valem. Antes de juntar, uma cópia fica em `vt.backup.premigration` (`src/lib/sync/migration.ts`).
- **Compartilhado:** jogadores (inclusive presença), regras juntos/separados, sorteio atual, placar, configurações do sorteio e o histórico (as estatísticas por jogador são calculadas dele, então valem para todo o grupo). Preferências pessoais (tema, modo placar, meta de pontos) ficam em cada aparelho.
- **Offline primeiro:** o `localStorage` continua sendo o cache. Sem sinal o app funciona e as mudanças sobem quando a conexão volta.
- **Placar por eventos:** cada ponto é um evento, então dois toques ao mesmo tempo em celulares diferentes somam (`src/lib/sync/matchEvents.ts`).
- **Privacidade:** com um grupo, nomes, times e resultados ficam num servidor do Google. O código vai no endereço depois do `#`, que o navegador não envia a servidor nenhum.

### Backups

O primeiro aparelho que abrir o app no dia, já online e sincronizado, grava um backup (`backups/dia-AAAA-MM-DD`) com jogadores, regras, histórico e configurações. As regras do Firestore (`firestore.rules`) não deixam alterar um backup e só deixam apagar os que têm mais de 30 dias, então o app apaga os vencidos sozinho. Na tela do grupo dá para **salvar um backup agora**, **ver a lista** e **restaurar uma data**: antes de restaurar o app tira uma foto dos dados atuais ("antes de restaurar"), e a restauração passa pelo caminho normal de sincronização, então todos os aparelhos recebem. O sorteio atual não faz parte do backup.

Limite: o backup mora no mesmo projeto Firebase dos dados. Ele protege de erros de uso (apagar, editar errado), não da perda do projeto inteiro; para isso existe o **backup manual em arquivo**.

**Exportar e importar (JSON):** na mesma tela (botão com a bolinha de conexão, no topo; funciona também sem grupo) há "Exportar" (baixa `pelada-volei-backup-AAAA-MM-DD.json` na web; no Android abre o menu de compartilhar) e "Importar arquivo" (ou colar o texto). O arquivo é conferido antes (itens inválidos são descartados e contados), a importação pede confirmação e tem "Desfazer". Se o aparelho está num grupo, a importação vale para todos (passa pelo caminho normal de sincronização). O sorteio atual não entra no backup (`src/lib/backupFile.ts`).

### Configuração (nada de segredos no repositório)

As chaves do Firebase vêm de variáveis `VITE_FIREBASE_*` (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`). Elas só identificam o projeto; a proteção está em `firestore.rules`.

| Onde | De onde vêm |
|---|---|
| `npm run dev` | `.env.development.local` (projeto de **testes**, fora do git) |
| `npm run build` local / APK | `.env.production.local` (projeto de **produção**, fora do git) |
| GitHub Pages | variáveis do repositório (Settings > Secrets and variables > Actions > Variables) |

Regras do Firestore: `firebase deploy --only firestore --project <dev|prod>` (projetos em `.firebaserc`).

### Testes com o emulador

`npm test` roda só a lógica pura. Os testes das regras de segurança e da sincronização entre aparelhos usam o emulador do Firestore (precisa de Java):

```bash
npm run test:emulator
```
