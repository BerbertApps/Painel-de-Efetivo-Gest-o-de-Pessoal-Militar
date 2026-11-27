# Painel de Efetivo — Gestão de Pessoal Militar

Aplicação autocontida em HTML único, sem internet, para acompanhar a distribuição de militares. Inclui mapa, indicadores, cronograma, fichas, importação/exportação CSV e três níveis de acesso.

## Executar

Abra `dashboard-militares.html` diretamente no navegador. Não é necessário servidor nem conexão com a internet: fontes, mapa e imagem de login estão embutidos no próprio arquivo.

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

Quando a build roda na Vercel, o script também gera `public/index.html`, e o `vercel.json` define `public` como diretório de saída. Como `EMBUTIR_CSV` não é definido lá, a versão publicada não contém os dados reais do CSV.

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

## Estrutura

- `src/app.html` — fonte da aplicação (HTML, CSS e JavaScript).
- `tools/build.mjs` — embute fontes, mapa e imagem de login no HTML final.
- `tools/e2e-access.mjs` — testes end-to-end de acesso.
- `assets/` — fontes, traçado do mapa e imagens usadas na build.
- `dashboard-militares.html` — aplicação pronta para uso, gerada pela build.
- `ACESSOS.md` — detalhamento dos níveis e regras de acesso.

A relação real contendo nomes e NIPs não é versionada. Use os dados de exemplo ou importe uma planilha localmente.
