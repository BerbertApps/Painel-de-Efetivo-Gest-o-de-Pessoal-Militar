# Painel de Efetivo — Gestão de Pessoal Militar

Aplicação autocontida em HTML único, sem internet, para acompanhar a distribuição de militares. Inclui mapa, indicadores, cronograma, fichas, importação/exportação CSV e três níveis de acesso.

## Executar

Abra `index.html` diretamente no navegador. Não é necessário servidor nem conexão com a internet: fontes, mapa e imagem de login estão embutidos no próprio arquivo.

Para gerar novamente o HTML final a partir de `src/app.html`:

```powershell
npm install
npm run build
```

Para testes locais com a relação real, embuta o CSV (ela só é usada quando o navegador não tem dados salvos):

```powershell
$env:EMBUTIR_CSV = "1"
npm run build
```

O CSV não é versionado. A build padrão nunca inclui esses dados.

## Vercel

Quando a build roda na Vercel, o script gera `index.html` na raiz e copia uma versão limpa para `public/index.html`; o `vercel.json` define `public` como diretório de saída. Como `EMBUTIR_CSV` não é definido lá, a versão publicada não contém os dados reais do CSV.

## Testes

```powershell
npm run build
npm run test:access
```

Os testes abrem o HTML final no Microsoft Edge e verificam login, logout e permissões dos três níveis de acesso.

## Acessos de exemplo

| Nível | Usuário | Senha |
|---|---|---|
| Admin | `admin` | `marinha2026` |
| Gestor | `gestor` | `gestor2026` |
| Usuário | `usuario` | `usuario2026` |

## Dados de exemplo

O botão **Carregar exemplo** gera 214 registros de teste:

- os 8 registros originais (João Vitor Alencar, Helena Vasconcelos etc.), usados também pelos testes de acesso;
- os 6 militares lotados nos Estados Unidos da relação recebida, com posto, idade, estado, cidade, portaria, programa, dependentes e datas preservados. Nomes e NIPs são fictícios e as fotos reais não são copiadas;
- 1 registro para cada uma das 195 localidades da tabela de fatores da Portaria 494/MRE, com postos de todos os índices do AME, três status, programas Curso/Intercâmbio/Conclave, dependentes de 0 a 3, aluguel mensal/anual e permissionamento de saída do país;
- 5 casos especiais: 4 países sem fator na tabela (Brasil, Congo (RDC), Mônaco e Maldivas) e Timor-Leste com a grafia hifenizada, que usa o fator 69 registrado como “Timor Leste”.

Quando a cidade ou o estado informado não está na tabela, o AME usa o FCG do país. Se o país não tiver FCG, usa a localidade única tabelada para ele — por exemplo, Rússia usa Moscou (128) e Timor-Leste usa Díli (69), independentemente do estado selecionado.

A relação também mostra **Aluguel (US$)** e **Diferença (US$)**, na tela e na impressão. O aluguel exibido é o valor mensal efetivo: em contrato anual, usa o valor mensal cadastrado. A diferença é `AME mensal − Aluguel`; quando não há AME ou aluguel, aparece `—`.

O NIP não é exibido na relação nem na relação impressa. Ele continua consultável na ficha do militar (clique no nome) e pela busca da relação.

O botão **Imprimir relação** respeita a seleção: imprime somente as linhas marcadas. Sem linha selecionada, imprime apenas as linhas filtradas; sem filtro, imprime toda a relação que está aparecendo.

Os registros são montados em tempo de execução a partir da própria tabela de fatores, então novas localidades entram no exemplo automaticamente.

## Aluguel

O valor do aluguel é informado em dólares americanos: o campo **Valor** identifica `(USD)` e a moeda fica fixa em `USD`, sem controle para trocá-la. Registros salvos antes dessa regra e linhas importadas com outra sigla são normalizados para `USD` ao carregar ou importar; o número informado não é convertido.

O dashboard traz um card ao lado de **Programa concluído** com os totais mensais em dólar: **AME total**, **Aluguel total** e **Diferença total**. O card de **Efetivo total** é compacto e o de totais ocupa duas colunas, para que os três valores caibam sem cortes. No card, **Diferença total = AME total − Aluguel total**; na relação, a diferença continua sendo calculada por militar.

## Estrutura

- `src/app.html` — fonte da aplicação (HTML, CSS e JavaScript).
- `tools/build.mjs` — embute fontes, mapa e imagem de login no HTML final.
- `tools/e2e-access.mjs` — testes end-to-end de acesso.
- `assets/` — fontes, traçado do mapa e imagens usadas na build.
- `index.html` — aplicação pronta para uso, gerada pela build e ignorada pelo Git (a build local pode conter o CSV real).
- `ACESSOS.md` — detalhamento dos níveis e regras de acesso.

A relação real contendo nomes e NIPs não é versionada. Use os dados de exemplo ou importe uma planilha localmente.
