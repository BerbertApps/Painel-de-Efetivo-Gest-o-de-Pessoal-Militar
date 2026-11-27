// Testes end-to-end dos três níveis de acesso do Painel de Efetivo.
// Executa o HTML final em um navegador real e valida a matriz de permissões.
//
//   npm run build && npm run test:access
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const EDGE = process.env.EDGE_PATH
  || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const APP = pathToFileURL(resolve(process.argv[2] || 'index.html')).href + '?semCsv=1';

let failures = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
  if (!cond) failures++;
};

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'shell',
  args: ['--allow-file-access-from-files', '--no-sandbox'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });

const browserErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error') browserErrors.push(message.text());
});
page.on('pageerror', (error) => browserErrors.push('pageerror: ' + error.message));

async function waitFor(fn, arg, description, timeout = 8000) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeout) {
    last = await page.evaluate(fn, arg);
    if (last) return true;
    await new Promise((resolveWait) => setTimeout(resolveWait, 60));
  }
  ok(description + ' (timeout; último valor: ' + JSON.stringify(last) + ')', false);
  return false;
}

// Clica em Imprimir relação sem abrir a caixa de impressão do navegador e lê o
// documento montado. O afterprint sintético devolve o painel ao estado normal.
async function imprimirRelacaoTeste() {
  return page.evaluate(() => {
    const original = window.print;
    let chamadas = 0;
    window.print = () => {
      chamadas++;
      window.dispatchEvent(new Event('afterprint'));
    };
    document.getElementById('btnPrintRelacao').click();
    const linhas = [...document.querySelectorAll('#printArea tbody tr')]
      .map((tr) => tr.children[2].textContent.trim());
    const resultado = {
      chamadas,
      linhas,
      filtros: document.querySelector('#printArea .print-filtros').textContent.trim(),
      printing: document.body.classList.contains('printing'),
    };
    window.print = original;
    document.getElementById('printArea').innerHTML = '';
    return resultado;
  });
}

async function closeDialogs() {
  await page.evaluate(() => {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  });
}

async function estadoSaidaUsuario() {
  return page.evaluate(() => ({
    confirmacaoAberta: document.getElementById('dlgSaidaUsuario').open,
    logado: document.documentElement.classList.contains('logado'),
    fichaAberta: document.getElementById('ficha').open,
    formularioAberto: document.getElementById('dlgForm').open,
    titulo: document.getElementById('saidaUsuarioTitle').textContent,
    mensagem: document.getElementById('saidaUsuarioMensagem').textContent,
    continuar: !document.getElementById('saidaUsuarioContinuar').hidden,
    semSalvar: !document.getElementById('saidaUsuarioSemSalvar').hidden,
    salvar: !document.getElementById('saidaUsuarioSalvar').hidden,
    confirmar: !document.getElementById('saidaUsuarioConfirmar').hidden,
  }));
}

async function login(usuario, senha) {
  await closeDialogs();
  await page.waitForSelector('#loginForm');
  await page.$eval('#loginUser', (input) => { input.value = ''; });
  await page.$eval('#loginPass', (input) => { input.value = ''; });
  await page.type('#loginUser', usuario);
  await page.type('#loginPass', senha);
  await page.click('#loginSubmit');
  const entrou = await waitFor(
    () => document.documentElement.classList.contains('logado'),
    null,
    `login de ${usuario}`,
  );
  if (!entrou) return false;
  await page.waitForFunction(() => document.querySelector('#sessionRole').textContent !== '—');
  return true;
}

async function tentarLogin(usuario, senha) {
  await closeDialogs();
  await page.$eval('#loginUser', (input) => { input.value = ''; });
  await page.$eval('#loginPass', (input) => { input.value = ''; });
  await page.type('#loginUser', usuario);
  await page.type('#loginPass', senha);
  await page.click('#loginSubmit');
  await page.waitForFunction(
    () => document.documentElement.classList.contains('logado')
      || !document.getElementById('loginError').hidden,
    { timeout: 5000 },
  ).catch(() => {});
  return page.evaluate(() => ({
    entrou: document.documentElement.classList.contains('logado'),
    erro: document.getElementById('loginError').textContent,
  }));
}

async function logout() {
  await closeDialogs();
  await page.click('#btnLogout');
  const pediuConfirmacao = await page.evaluate(() =>
    document.getElementById('dlgSaidaUsuario').open);
  if (pediuConfirmacao) {
    await page.click('#saidaUsuarioConfirmar');
  }
  await page.waitForFunction(() => !document.documentElement.classList.contains('logado'));
}

async function createMilitaryWithAccess(
  nome = 'Militar Individual E2E',
  nip = '98.7654.32',
  tipoAcesso = 'usuario',
  usuario = 'militar.e2e',
  senha = 'Teste@123',
) {
  await page.click('#btnAdd');
  await page.waitForSelector('#dlgForm[open]');
  await page.select('#fTipoAcesso', tipoAcesso);
  await page.type('#fAcessoUsuario', usuario);
  await page.type('#fAcessoSenha', senha);
  await page.select('#fPosto', 'Segundo-Tenente');
  await page.type('#fNome', nome);
  await page.$eval('#fIdade', (element) => { element.value = '30'; });
  await page.type('#fIdentidade', nip);
  await page.$eval('#fInicio', (element) => { element.value = '2026-01-01'; });
  await page.$eval('#fFim', (element) => { element.value = '2027-01-01'; });
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);
  return {
    nome,
    usuario,
    senha,
    modalAutomatico: await page.evaluate(() => document.getElementById('dlgCredencial').open),
  };
}

try {
  await page.goto(APP, { waitUntil: 'load' });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload({ waitUntil: 'load' });

  ok('abre na tela de acesso', await page.$eval('#loginScreen', (element) => !element.hidden));
  ok('exibe os três acessos de teste', (await page.$$('.login-example')).length === 3);

  // ------------------------------------------------------------- Admin
  ok('Admin entra com a credencial de exemplo', await login('admin', 'marinha2026'));
  ok('a sessão identifica o nível Admin',
    await page.$eval('#sessionRole', (element) => element.textContent === 'Admin'));

  const adminButtons = await page.evaluate(() => ({
    add: document.querySelector('#btnAdd').hidden,
    importCsv: document.querySelector('#btnImport').hidden,
    exportCsv: document.querySelector('#btnExport').hidden,
    print: document.querySelector('#btnPrintRelacao').hidden,
    sample: document.querySelector('#btnSample').hidden,
    clear: document.querySelector('#btnClear').hidden,
    accounts: document.querySelector('#accountsSection').hidden,
    addManager: document.querySelector('#btnAddContaGestor').hidden,
    addUser: document.querySelector('#btnAddContaUsuario').hidden,
  }));
  ok('Admin vê todas as operações administrativas',
    Object.values(adminButtons).every((hidden) => hidden === false),
    JSON.stringify(adminButtons));

  const coberturaExemplo = await page.evaluate(() => ({
    total: registrosDeExemplo().length,
    localidades: AME_FATORES_TEXTO.trim().split(/\r?\n/).length,
    eua: EXEMPLO_EUA.length,
    casosEspeciais: EXEMPLO_CASOS_ESPECIAIS.length
  }));
  ok('o exemplo cobre todas as localidades da tabela, os EUA e casos especiais',
    coberturaExemplo.total === 8 + coberturaExemplo.localidades
      + coberturaExemplo.eua + coberturaExemplo.casosEspeciais,
    JSON.stringify(coberturaExemplo));

  const moedaExemplo = await page.evaluate(() => {
    const registros = registrosDeExemplo();
    const comAluguel = registros.filter((m) => m.alugouCasa);
    const csvBRL = 'posto;nome;alugouCasa;valorAluguel;moedaAluguel\n'
      + 'Capitão;Moeda E2E;sim;2.500,00;BRL\n';
    const importado = registrosDeCSV(csvBRL).registros[0];
    const migrado = migrarAluguel({ alugouCasa: true, valorAluguel: '2.500,00',
      valorMensalAluguel: '', moedaAluguel: 'EUR' });
    return {
      comAluguel: comAluguel.length,
      todasUSD: comAluguel.every((m) => m.moedaAluguel === 'USD'),
      importada: importado && importado.moedaAluguel,
      valorImportado: importado && importado.valorAluguel,
      migrada: migrado.moedaAluguel,
      valorMigrado: migrado.valorAluguel,
    };
  });
  ok('exemplo, importação e registros antigos mantêm o aluguel em USD',
    moedaExemplo.comAluguel > 0 && moedaExemplo.todasUSD
      && moedaExemplo.importada === 'USD' && moedaExemplo.valorImportado === '2.500,00'
      && moedaExemplo.migrada === 'USD' && moedaExemplo.valorMigrado === '2.500,00',
    JSON.stringify(moedaExemplo));

  await page.click('#btnSample');
  await waitFor((total) => document.querySelectorAll('#rosterBody tr').length === total,
    coberturaExemplo.total, 'Admin carrega os dados de exemplo');
  await waitFor(() => militares.every((m) =>
    contas.filter((c) => c.papel === 'usuario' && c.militarId === m.id).length === 1),
  null, 'Admin cria um acesso individual para cada militar');

  const painelFinanceiro = await page.evaluate(() => {
    const card = document.getElementById('statFinanceiro');
    const anterior = card && card.previousElementSibling;
    let ame = 0;
    let aluguel = 0;
    for (const m of militares) {
      const a = ameMensal(m);
      if (a.valor != null) ame += Math.round(a.valor * 100);
      const al = aluguelMensalCentavos(m);
      if (al != null) aluguel += al;
    }
    const linhas = card ? [...card.querySelectorAll('.total-linha')].map((r) => ({
      rotulo: r.querySelector('span').textContent.trim(),
      valor: r.querySelector('strong').textContent.trim(),
    })) : [];
    const ca = card && card.getBoundingClientRect();
    const pa = anterior && anterior.getBoundingClientRect();
    const hero = document.querySelector('#stats .stat.hero');
    const ha = hero && hero.getBoundingClientRect();
    const linhasNoCard = card
      ? [...card.querySelectorAll('.total-linha')].every((r) => {
        const ra = r.getBoundingClientRect();
        const forte = r.querySelector('strong');
        const fa = forte.getBoundingClientRect();
        return ra.left >= ca.left && ra.right <= ca.right
          && fa.left >= ca.left && fa.right <= ca.right
          && r.scrollWidth <= r.clientWidth + 1
          && forte.scrollWidth <= forte.clientWidth + 1;
      })
      : false;
    const valorEfetivo = hero && hero.querySelector('.value');
    const valorStatus = document.querySelector('#stats .stat:nth-child(2) .value');
    return {
      cartoes: document.querySelectorAll('#stats .stat').length,
      anterior: anterior && anterior.querySelector('.eyebrow').textContent.trim(),
      rotulo: card && card.querySelector('.eyebrow').textContent.trim(),
      mesmaLinha: !!(ca && pa && Math.abs(ca.top - pa.top) < 2),
      efetivoLargura: ha && ha.width,
      financeiroLargura: ca && ca.width,
      financeiroMaisLargo: !!(ha && ca && ca.width > ha.width * 1.5),
      efetivoMenor: !!(valorEfetivo && valorStatus
        && parseFloat(getComputedStyle(valorEfetivo).fontSize)
          < parseFloat(getComputedStyle(valorStatus).fontSize)),
      linhasNoCard,
      linhas,
      diferencaSubtraiTotais: linhas.length === 3
        && linhas[2].valor === formatarUSD(ame - aluguel),
      esperado: {
        ame: formatarUSD(ame),
        aluguel: formatarUSD(aluguel),
        diferenca: formatarUSD(ame - aluguel),
      },
    };
  });
  ok('o dashboard tem um container financeiro ao lado de Programa concluído',
    painelFinanceiro.cartoes === 5
      && painelFinanceiro.anterior === 'Programa concluído'
      && painelFinanceiro.mesmaLinha
      && painelFinanceiro.rotulo.includes('US$')
      && painelFinanceiro.linhas.length === 3
      && painelFinanceiro.linhas[0].valor === painelFinanceiro.esperado.ame
      && painelFinanceiro.linhas[1].valor === painelFinanceiro.esperado.aluguel
      && painelFinanceiro.linhas[2].valor === painelFinanceiro.esperado.diferenca,
    JSON.stringify(painelFinanceiro));
  ok('Diferença total é AME total menos Aluguel total',
    painelFinanceiro.diferencaSubtraiTotais,
    JSON.stringify(painelFinanceiro));
  ok('Efetivo total ficou menor e os totais mensais cabem no container',
    painelFinanceiro.financeiroMaisLargo
      && painelFinanceiro.efetivoMenor
      && painelFinanceiro.linhasNoCard,
    JSON.stringify(painelFinanceiro));

  const nomesVisiveis = await page.evaluate(() =>
    [...document.querySelectorAll('#rosterBody tr')]
      .map((tr) => tr.querySelector('.nm-btn').textContent.trim()));
  const impressaoTodos = await imprimirRelacaoTeste();
  ok('sem filtro e sem seleção imprime a relação que está aparecendo',
    impressaoTodos.chamadas === 1 && !impressaoTodos.printing
      && JSON.stringify(impressaoTodos.linhas) === JSON.stringify(nomesVisiveis)
      && !impressaoTodos.filtros.includes('Seleção:'),
    JSON.stringify({ visiveis: nomesVisiveis.length, impressao: impressaoTodos }));

  const nomesSelecionados = [];
  for (let i = 0; i < 3; i++) {
    nomesSelecionados.push(await page.evaluate((indice) => {
      const tr = document.querySelectorAll('#rosterBody tr')[indice];
      const nome = tr.querySelector('.nm-btn').textContent.trim();
      tr.querySelector('input[type=checkbox]').click();
      return nome;
    }, i));
  }
  const impressaoSelecionados = await imprimirRelacaoTeste();
  ok('linhas selecionadas são impressas apenas elas',
    impressaoSelecionados.chamadas === 1 && !impressaoSelecionados.printing
      && JSON.stringify(impressaoSelecionados.linhas) === JSON.stringify(nomesSelecionados)
      && impressaoSelecionados.filtros.includes('Seleção: linhas selecionadas'),
    JSON.stringify({ selecionados: nomesSelecionados, impressao: impressaoSelecionados }));

  await page.evaluate(() => {
    selected.clear();
    renderRoster();
    const filtro = document.getElementById('filterStatus');
    filtro.value = 'vermelho';
    filtro.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const nomesFiltrados = await page.evaluate(() =>
    [...document.querySelectorAll('#rosterBody tr')]
      .map((tr) => tr.querySelector('.nm-btn').textContent.trim()));
  const impressaoFiltrados = await imprimirRelacaoTeste();
  ok('sem seleção imprime apenas as linhas filtradas',
    nomesFiltrados.length > 0 && nomesFiltrados.length < nomesVisiveis.length
      && impressaoFiltrados.chamadas === 1 && !impressaoFiltrados.printing
      && JSON.stringify(impressaoFiltrados.linhas) === JSON.stringify(nomesFiltrados)
      && impressaoFiltrados.filtros.includes('status Programa concluído')
      && !impressaoFiltrados.filtros.includes('Seleção:'),
    JSON.stringify({ filtrados: nomesFiltrados.length, impressao: impressaoFiltrados }));

  const nomeSelecionadoFiltrado = await page.evaluate(() => {
    const tr = document.querySelectorAll('#rosterBody tr')[1];
    const nome = tr.querySelector('.nm-btn').textContent.trim();
    tr.querySelector('input[type=checkbox]').click();
    return nome;
  });
  const impressaoFiltradaComSelecao = await imprimirRelacaoTeste();
  ok('com filtro e seleção imprime somente a linha selecionada',
    impressaoFiltradaComSelecao.chamadas === 1 && !impressaoFiltradaComSelecao.printing
      && JSON.stringify(impressaoFiltradaComSelecao.linhas)
        === JSON.stringify([nomeSelecionadoFiltrado])
      && impressaoFiltradaComSelecao.filtros.includes('Seleção: linhas selecionadas'),
    JSON.stringify({
      selecionado: nomeSelecionadoFiltrado,
      filtrados: nomesFiltrados.length,
      impressao: impressaoFiltradaComSelecao,
    }));

  await page.evaluate(() => {
    selected.clear();
    el.search.value = '';
    el.filterStatus.value = '';
    el.filterStatus.dispatchEvent(new Event('change', { bubbles: true }));
  });

  ok('todo militar cadastrado recebe exatamente uma conta do tipo Usuário',
    await page.evaluate(() => militares.every((m) => {
      const vinculados = contas.filter((c) => c.militarId === m.id);
      return vinculados.length === 1 && vinculados[0].papel === 'usuario';
    })));
  ok('as contas individuais não ficam sem vínculo',
    await page.evaluate(() => contas.filter((c) => c.papel === 'usuario')
      .every((c) => !!c.militarId)));
  ok('a conta de exemplo fica vinculada ao João Vitor Alencar',
    await page.evaluate(() => {
      const conta = contas.find((c) => c.usuario === 'usuario');
      const militar = militares.find((m) => m.id === conta.militarId);
      return !!militar && militar.nome === 'João Vitor Alencar';
    }));

  const ameCobertura = await page.evaluate(() => {
    const registros = registrosDeExemplo();
    return {
      exata: ameMensal(registros.find((m) => m.pais === 'EUA' && m.cidade === 'Nova York')),
      fcg: ameMensal(registros.find((m) => m.pais === 'Estados Unidos' && m.estado === 'Kansas')),
      semFator: ameMensal(registros.find((m) => m.pais === 'Brasil'))
    };
  });
  ok('o exemplo exercita cidade exata, FCG e ausência de fator',
    ameCobertura.exata.fator === 108 && ameCobertura.exata.localidade === 'Nova York'
      && ameCobertura.fcg.fator === 69 && /Boston/.test(ameCobertura.fcg.localidade)
      && ameCobertura.semFator.valor === null,
    JSON.stringify(ameCobertura));

  const amesPadraoPais = await page.evaluate(() => ({
    russia: ameMensal({ posto: 'Primeiro-Tenente', pais: 'Rússia', estado: 'Distrito Sul',
      cidade: '', dependentes: false, qtdDep: 0 }),
    timor: ameMensal({ posto: 'Primeiro-Tenente', pais: 'Timor-Leste', estado: 'Distrito Sul',
      cidade: '', dependentes: false, qtdDep: 0 })
  }));
  ok('estado fora da tabela usa o fator tabelado do país',
    amesPadraoPais.russia.fator === 128 && amesPadraoPais.russia.valor === 10240
      && /Moscou/.test(amesPadraoPais.russia.localidade)
      && amesPadraoPais.timor.fator === 69 && amesPadraoPais.timor.valor === 5520
      && /Díli/.test(amesPadraoPais.timor.localidade),
    JSON.stringify(amesPadraoPais));

  await page.click('#btnAdd');
  await page.waitForSelector('#dlgForm[open]');
  const seletorAdmin = await page.evaluate(() => {
    const blocos = [...document.querySelectorAll('#dlgForm .form-grid > div')];
    const select = document.getElementById('fTipoAcesso');
    return {
      antesDoPosto: blocos[0].contains(select) && blocos[1].contains(document.getElementById('fPosto')),
      opcoes: [...select.options].map((option) => option.value),
      selecionado: select.value,
      desabilitado: select.disabled,
      credenciaisVisiveis: !document.getElementById('wrapAcessoCredenciais').hidden
        && !document.getElementById('fAcessoUsuario').disabled
        && !document.getElementById('fAcessoSenha').disabled,
      senhaOculta: document.getElementById('fAcessoSenha').type === 'password',
    };
  });
  ok('o tipo de acesso aparece antes de Posto/Graduação',
    seletorAdmin.antesDoPosto, JSON.stringify(seletorAdmin));
  ok('o Admin pode selecionar Usuário, Gestor ou Admin no cadastro',
    seletorAdmin.opcoes.join('|') === 'usuario|gestor|admin'
      && seletorAdmin.selecionado === 'usuario' && !seletorAdmin.desabilitado,
    JSON.stringify(seletorAdmin));
  ok('os campos Usuário e Senha aparecem para o Admin',
    seletorAdmin.credenciaisVisiveis && seletorAdmin.senhaOculta,
    JSON.stringify(seletorAdmin));
  await page.click('#fCancel');

  const credencialGestorMilitar = await createMilitaryWithAccess(
    'Militar Gestor E2E', '97.6543.21', 'gestor', 'gestor_militar_e2e');
  ok('o tipo de acesso escolhido determina o nível da conta criada',
    await page.evaluate(() => {
      const militar = militares.find((m) => m.nome === 'Militar Gestor E2E');
      const conta = contas.find((c) => c.militarId === militar.id);
      return !!conta && conta.papel === 'gestor' && conta.usuario === 'gestor_militar_e2e';
    }), JSON.stringify(credencialGestorMilitar));
  ok('as credenciais informadas são usadas sem gerar senha automática',
    credencialGestorMilitar.modalAutomatico === false,
    JSON.stringify(credencialGestorMilitar));

  await page.evaluate(() => {
    const militar = militares.find((m) => m.nome === 'Helena Vasconcelos');
    abrirForm(militar.id);
  });
  await page.waitForSelector('#dlgForm[open]');
  const credenciaisExistentes = await page.evaluate(() => ({
    visiveis: !document.getElementById('wrapAcessoCredenciais').hidden,
    usuario: document.getElementById('fAcessoUsuario').value,
    senha: document.getElementById('fAcessoSenha').value,
    senhaObrigatoria: document.getElementById('fAcessoSenha').required,
  }));
  ok('a edição mostra o usuário atual e mantém a senha em branco',
    credenciaisExistentes.visiveis && !!credenciaisExistentes.usuario
      && credenciaisExistentes.senha === '' && !credenciaisExistentes.senhaObrigatoria,
    JSON.stringify(credenciaisExistentes));
  await page.select('#fTipoAcesso', 'gestor');
  await page.$eval('#fAcessoUsuario', (element) => { element.value = ''; });
  await page.type('#fAcessoUsuario', 'helena.gerente_e2e');
  await page.type('#fAcessoSenha', 'NovaSenha@123');
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);
  ok('o Admin altera o tipo de uma conta já vinculada',
    await page.evaluate(() => {
      const militar = militares.find((m) => m.nome === 'Helena Vasconcelos');
      const conta = contas.find((c) => c.militarId === militar.id);
      return !!conta && conta.papel === 'gestor';
    }));
  ok('o Admin atualiza o usuário e a senha da conta vinculada',
    await page.evaluate(() => {
      const militar = militares.find((m) => m.nome === 'Helena Vasconcelos');
      const conta = contas.find((c) => c.militarId === militar.id);
      return !!conta && conta.usuario === 'helena.gerente_e2e';
    }));

  await page.click('#btnAddContaGestor');
  await page.waitForSelector('#dlgConta[open]');
  await page.type('#contaNome', 'Gestor E2E');
  await page.type('#contaUsuario', 'gestor_e2e');
  await page.type('#contaSenha', 'Teste@123');
  await page.select('#contaPapel', 'gestor');
  await page.click('#contaSalvar');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#accountsBody tr')].some((row) => row.textContent.includes('gestor_e2e')));
  ok('Admin cadastra um gestor',
    await page.evaluate(() => [...document.querySelectorAll('#accountsBody tr')]
      .some((row) => row.textContent.includes('gestor_e2e') && row.textContent.includes('Gestor'))));

  await logout();

  ok('a conta vinculada entra com o usuário e a senha atualizados',
    await login('helena.gerente_e2e', 'NovaSenha@123'));
  ok('a conta atualizada mantém o nível Gestor',
    await page.$eval('#sessionRole', (element) => element.textContent === 'Gestor'));
  await logout();

  // ------------------------------------------------------------- Gestor
  ok('Gestor de exemplo entra com a credencial exibida', await login('gestor', 'gestor2026'));
  ok('a sessão do Gestor de exemplo mostra o nível Gestor',
    await page.$eval('#sessionRole', (element) => element.textContent === 'Gestor'));

  const gestorButtons = await page.evaluate(() => ({
    add: document.querySelector('#btnAdd').hidden,
    importCsv: document.querySelector('#btnImport').hidden,
    exportCsv: document.querySelector('#btnExport').hidden,
    print: document.querySelector('#btnPrintRelacao').hidden,
    sample: document.querySelector('#btnSample').hidden,
    clear: document.querySelector('#btnClear').hidden,
    accounts: document.querySelector('#accountsSection').hidden,
    addManager: document.querySelector('#btnAddContaGestor').hidden,
    addUser: document.querySelector('#btnAddContaUsuario').hidden,
  }));
  ok('Gestor mantém as operações sobre a relação',
    ['add', 'importCsv', 'exportCsv', 'print', 'sample', 'clear', 'accounts', 'addUser']
      .every((key) => gestorButtons[key] === false),
    JSON.stringify(gestorButtons));
  ok('Gestor não vê o cadastro de gestor', gestorButtons.addManager === true);
  ok('a rotina de cadastro de gestor também é negada ao Gestor',
    await page.evaluate(() => abrirConta(null, 'gestor') === false));

  await page.click('#btnAdd');
  await page.waitForSelector('#dlgForm[open]');
  const seletorGestor = await page.evaluate(() => {
    const select = document.getElementById('fTipoAcesso');
    return {
      opcoes: [...select.options].map((option) => option.value),
      selecionado: select.value,
      desabilitado: select.disabled,
      credenciaisVisiveis: !document.getElementById('wrapAcessoCredenciais').hidden
        && !document.getElementById('fAcessoUsuario').disabled
        && !document.getElementById('fAcessoSenha').disabled,
    };
  });
  ok('o Gestor só pode selecionar o tipo Usuário no cadastro',
    seletorGestor.opcoes.join('|') === 'usuario'
      && seletorGestor.selecionado === 'usuario' && seletorGestor.desabilitado,
    JSON.stringify(seletorGestor));
  ok('os campos Usuário e Senha aparecem para o Gestor',
    seletorGestor.credenciaisVisiveis, JSON.stringify(seletorGestor));
  await page.click('#fCancel');

  await page.evaluate(() => {
    const militar = militares.find((m) => m.nome === 'Helena Vasconcelos');
    abrirForm(militar.id);
  });
  await page.waitForSelector('#dlgForm[open]');
  const seletorGestorExistente = await page.evaluate(() => ({
    valor: document.getElementById('fTipoAcesso').value,
    desabilitado: document.getElementById('fTipoAcesso').disabled,
  }));
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);
  ok('o Gestor não rebaixa uma conta já vinculada como Gestor',
    seletorGestorExistente.valor === 'usuario'
      && seletorGestorExistente.desabilitado
      && await page.evaluate(() => {
        const militar = militares.find((m) => m.nome === 'Helena Vasconcelos');
        const conta = contas.find((c) => c.militarId === militar.id);
        return !!conta && conta.papel === 'gestor';
      }),
    JSON.stringify(seletorGestorExistente));

  const credencialManual = await createMilitaryWithAccess(
    'Militar Individual E2E', '98.7654.32', 'usuario', 'usuario_individual_e2e');
  ok('Gestor cadastra um militar com as credenciais informadas',
    !!credencialManual && credencialManual.usuario === 'usuario_individual_e2e'
      && credencialManual.modalAutomatico === false,
    JSON.stringify(credencialManual));
  ok('o acesso manual fica vinculado ao novo militar',
    await page.evaluate(() => {
      const militar = militares.find((m) => m.nome === 'Militar Individual E2E');
      const conta = contas.find((c) => c.usuario === 'usuario_individual_e2e');
      return !!militar && !!conta && conta.papel === 'usuario' && conta.militarId === militar.id;
    }));

  await logout();

  // ------------------------------------------ Usuário criado automaticamente
  ok('Usuário criado com credenciais informadas consegue entrar',
    await login(credencialManual.usuario, credencialManual.senha));
  ok('a sessão identifica o nível Usuário',
    await page.$eval('#sessionRole', (element) => element.textContent === 'Usuário'));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });
  ok('o Usuário entra diretamente na própria ficha',
    await page.$eval('#fichaNome', (element) => element.textContent === 'Militar Individual E2E'));

  // ------------------------------------------- Saída segura do nível Usuário
  await page.click('#fichaFechar');
  const confirmacaoFicha = await estadoSaidaUsuario();
  ok('fechar a ficha solicita confirmação antes de sair do aplicativo',
    confirmacaoFicha.confirmacaoAberta && confirmacaoFicha.logado
      && confirmacaoFicha.confirmar && !confirmacaoFicha.salvar
      && !confirmacaoFicha.semSalvar && /realmente sair/.test(confirmacaoFicha.mensagem),
    JSON.stringify(confirmacaoFicha));
  ok('a ficha permanece aberta enquanto a saída não é confirmada',
    confirmacaoFicha.fichaAberta && !confirmacaoFicha.formularioAberto,
    JSON.stringify(confirmacaoFicha));
  await page.click('#saidaUsuarioContinuar');
  const fichaContinuada = await estadoSaidaUsuario();
  ok('continuar no sistema cancela a saída e mantém a ficha aberta',
    !fichaContinuada.confirmacaoAberta && fichaContinuada.logado
      && fichaContinuada.fichaAberta,
    JSON.stringify(fichaContinuada));

  await page.click('#fichaFechar');
  await page.click('#saidaUsuarioConfirmar');
  await page.waitForFunction(() => !document.documentElement.classList.contains('logado'));
  ok('confirmar a saída encerra a sessão do Usuário',
    await page.evaluate(() => !document.documentElement.classList.contains('logado')));

  ok('o Usuário pode entrar novamente após confirmar a saída',
    await login(credencialManual.usuario, credencialManual.senha));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });
  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  await page.click('#fCancel');
  const confirmacaoEdicaoLimpa = await estadoSaidaUsuario();
  ok('fechar a edição sem alterações também confirma a saída do aplicativo',
    confirmacaoEdicaoLimpa.confirmacaoAberta && confirmacaoEdicaoLimpa.logado
      && confirmacaoEdicaoLimpa.formularioAberto && confirmacaoEdicaoLimpa.confirmar
      && !confirmacaoEdicaoLimpa.salvar && !confirmacaoEdicaoLimpa.semSalvar
      && /realmente sair/.test(confirmacaoEdicaoLimpa.mensagem),
    JSON.stringify(confirmacaoEdicaoLimpa));
  await page.click('#saidaUsuarioContinuar');
  const edicaoContinuada = await estadoSaidaUsuario();
  ok('continuar mantém o formulário de edição aberto',
    !edicaoContinuada.confirmacaoAberta && edicaoContinuada.logado
      && edicaoContinuada.formularioAberto,
    JSON.stringify(edicaoContinuada));

  await page.type('#fTelefone', '+55 51 90000-0001');
  await page.click('#fCancel');
  const confirmacaoComAlteracoes = await estadoSaidaUsuario();
  ok('fechar a edição com alterações oferece salvar, sair sem salvar ou continuar',
    confirmacaoComAlteracoes.confirmacaoAberta && confirmacaoComAlteracoes.logado
      && confirmacaoComAlteracoes.formularioAberto
      && confirmacaoComAlteracoes.salvar && confirmacaoComAlteracoes.semSalvar
      && confirmacaoComAlteracoes.continuar && !confirmacaoComAlteracoes.confirmar
      && /não salvas/.test(confirmacaoComAlteracoes.mensagem),
    JSON.stringify(confirmacaoComAlteracoes));
  await page.click('#saidaUsuarioContinuar');
  const alteracaoMantida = await page.evaluate(() => ({
    estado: {
      confirmacaoAberta: document.getElementById('dlgSaidaUsuario').open,
      logado: document.documentElement.classList.contains('logado'),
      formularioAberto: document.getElementById('dlgForm').open,
    },
    telefone: document.getElementById('fTelefone').value,
  }));
  ok('continuar preserva a edição não salva no formulário',
    !alteracaoMantida.estado.confirmacaoAberta && alteracaoMantida.estado.logado
      && alteracaoMantida.estado.formularioAberto
      && alteracaoMantida.telefone === '+55 51 90000-0001',
    JSON.stringify(alteracaoMantida));

  await page.click('#fCancel');
  await page.click('#saidaUsuarioSalvar');
  await page.waitForFunction(() => !document.documentElement.classList.contains('logado'));
  const telefoneSalvo = await page.evaluate(() => {
    const militar = militares.find((m) => m.nome === 'Militar Individual E2E');
    return militar && militar.telefone;
  });
  ok('salvar e sair grava as alterações antes de encerrar a sessão',
    telefoneSalvo === '+55 51 90000-0001'
      && await page.evaluate(() => !document.documentElement.classList.contains('logado')),
    JSON.stringify({ telefoneSalvo }));

  ok('o Usuário entra novamente depois de salvar e sair',
    await login(credencialManual.usuario, credencialManual.senha));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });
  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  await page.$eval('#fTelefone', (element) => { element.value = ''; });
  await page.type('#fTelefone', '+55 51 90000-9999');
  await page.click('#fCancel');
  const confirmacaoParaDescartar = await estadoSaidaUsuario();
  ok('uma nova alteração sem salvar apresenta as três opções de saída',
    confirmacaoParaDescartar.salvar && confirmacaoParaDescartar.semSalvar
      && confirmacaoParaDescartar.continuar,
    JSON.stringify(confirmacaoParaDescartar));
  await page.click('#saidaUsuarioSemSalvar');
  await page.waitForFunction(() => !document.documentElement.classList.contains('logado'));
  const telefoneSemSalvar = await page.evaluate(() => {
    const militar = militares.find((m) => m.nome === 'Militar Individual E2E');
    return militar && militar.telefone;
  });
  ok('sair sem salvar descarta somente a alteração pendente',
    telefoneSemSalvar === '+55 51 90000-0001'
      && await page.evaluate(() => !document.documentElement.classList.contains('logado')),
    JSON.stringify({ telefoneSemSalvar }));

  ok('o Usuário entra novamente depois de sair sem salvar',
    await login(credencialManual.usuario, credencialManual.senha));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });

  await page.keyboard.press('Escape');
  const confirmacaoEscFicha = await estadoSaidaUsuario();
  ok('Esc na ficha abre a mesma confirmação de saída',
    confirmacaoEscFicha.confirmacaoAberta && confirmacaoEscFicha.fichaAberta
      && confirmacaoEscFicha.logado && confirmacaoEscFicha.confirmar,
    JSON.stringify(confirmacaoEscFicha));
  await page.keyboard.press('Escape');
  const cancelamentoEsc = await estadoSaidaUsuario();
  ok('Esc na confirmação volta ao sistema sem encerrar a sessão',
    !cancelamentoEsc.confirmacaoAberta && cancelamentoEsc.logado
      && cancelamentoEsc.fichaAberta,
    JSON.stringify(cancelamentoEsc));

  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  await page.keyboard.press('Escape');
  const confirmacaoEscEdicao = await estadoSaidaUsuario();
  ok('Esc na edição abre a mesma confirmação de saída',
    confirmacaoEscEdicao.confirmacaoAberta && confirmacaoEscEdicao.formularioAberto
      && confirmacaoEscEdicao.logado && confirmacaoEscEdicao.confirmar,
    JSON.stringify(confirmacaoEscEdicao));
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    el.dlgForm.close();
    abrirFichaDoUsuario();
  });
  await page.waitForSelector('#ficha[open]');

  const telaIndividual = await page.evaluate(() => ({
    stats: document.querySelector('#stats').hidden,
    map: document.querySelector('#mapSection').hidden,
    level: document.querySelector('#levelSection').hidden,
    progress: document.querySelector('#progressSection').hidden,
    roster: document.querySelector('#rosterSection').hidden,
    accounts: document.querySelector('#accountsSection').hidden,
    myFicha: document.querySelector('#btnMinhaFicha').hidden,
    mapButton: document.querySelector('#fichaMapa').hidden,
    rosterRows: document.querySelectorAll('#rosterBody tr').length,
    pins: document.querySelectorAll('#pins .pin').length,
    cards: document.querySelectorAll('#levelGrid .level-card').length,
    ganttRows: document.querySelectorAll('#ganttBody .gantt-row').length,
  }));
  ok('o Usuário vê somente a própria ficha, sem painel coletivo',
    ['stats', 'map', 'level', 'progress', 'roster', 'accounts', 'mapButton']
      .every((key) => telaIndividual[key] === true)
      && ['rosterRows', 'pins', 'cards', 'ganttRows']
        .every((key) => telaIndividual[key] === 0),
    JSON.stringify(telaIndividual));
  ok('o botão de retorno abre somente a ficha individual',
    telaIndividual.myFicha === false);

  const acessoNegado = await page.evaluate(() => {
    const proprio = militarDaConta(contaAtual);
    const outro = militares.find((m) => m.id !== (proprio && proprio.id));
    document.getElementById('ficha').close();
    abrirFicha(outro.id);
    const fichaOutro = document.getElementById('ficha').open;
    abrirForm(outro.id);
    const formOutro = document.getElementById('dlgForm').open;
    return {
      fichaOutro,
      formOutro,
      aviso: document.getElementById('toast').textContent,
    };
  });
  ok('o Usuário não consegue abrir a ficha de outro militar',
    acessoNegado.fichaOutro === false && /própria/.test(acessoNegado.aviso),
    JSON.stringify(acessoNegado));
  ok('o Usuário não consegue abrir o modal de edição de outro militar',
    acessoNegado.formOutro === false);

  const totalAntes = await page.evaluate(() => militares.length);
  await page.evaluate(() => abrirForm(null));
  ok('o Usuário não consegue cadastrar outro militar',
    await page.evaluate(() => !document.getElementById('dlgForm').open)
      && await page.evaluate(() => militares.length) === totalAntes);

  await logout();

  // ------------------------------------------------- Usuário de exemplo
  ok('Usuário de exemplo entra com a credencial exibida', await login('usuario', 'usuario2026'));
  ok('a sessão do Usuário de exemplo mostra o nível Usuário',
    await page.$eval('#sessionRole', (element) => element.textContent === 'Usuário'));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });
  ok('o Usuário de exemplo vê somente a ficha do João Vitor Alencar',
    await page.$eval('#fichaNome', (element) => element.textContent === 'João Vitor Alencar'));

  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  const formularioUsuario = await page.evaluate(() => {
    const visivel = (id) => {
      const control = document.getElementById(id);
      const bloco = control.closest('.form-grid > div');
      return !bloco.hidden && !control.disabled;
    };
    const bloqueado = (id) => {
      const control = document.getElementById(id);
      const bloco = control.closest('.form-grid > div');
      return bloco.hidden && control.disabled;
    };
    return {
      permitidos: ['fAcessoUsuario', 'fAcessoSenha', 'fPosto', 'fIdade', 'fTelefone', 'fEmail',
        'fDependentes', 'fQtdDep', 'fAlugouCasa', 'fEnderecoAluguel', 'fValorAluguel'].every(visivel),
      bloqueados: ['fNome', 'fIdentidade', 'fPais', 'fCidade', 'fPortaria', 'fPrograma',
        'fInicio', 'fFim', 'fObs', 'fFotoFile'].every(bloqueado),
      tipoOculto: document.getElementById('wrapSeletorTipoAcesso').hidden
        && document.getElementById('fTipoAcesso').disabled,
      credenciais: {
        visiveis: !document.getElementById('wrapAcessoCredenciais').hidden,
        usuario: document.getElementById('fAcessoUsuario').value,
        senha: document.getElementById('fAcessoSenha').value,
        senhaObrigatoria: document.getElementById('fAcessoSenha').required,
        senhaOculta: document.getElementById('fAcessoSenha').type === 'password',
      },
      aviso: !document.getElementById('formPermissionNote').hidden,
      moeda: (() => {
        const campo = document.getElementById('fMoedaAluguel');
        const antes = campo.value;
        campo.value = 'EUR';
        syncAluguel();
        const depois = campo.value;
        campo.value = antes;
        return {
          valor: antes,
          bloqueada: campo.disabled && campo.readOnly,
          visivel: !document.getElementById('wrapMoedaAluguel').hidden,
          reaplicada: depois,
          rotulo: document.querySelector('label[for="fValorAluguel"]').textContent,
        };
      })(),
    };
  });
  ok('o Usuário vê os campos autorizados e as próprias credenciais',
    formularioUsuario.permitidos, JSON.stringify(formularioUsuario));
  ok('o Usuário não consegue editar os demais campos', formularioUsuario.bloqueados);
  ok('o tipo de acesso continua oculto e bloqueado para o Usuário',
    formularioUsuario.tipoOculto, JSON.stringify(formularioUsuario));
  ok('o modal mostra o login atual e mantém a senha em branco',
    formularioUsuario.credenciais.visiveis
      && formularioUsuario.credenciais.usuario === 'usuario'
      && formularioUsuario.credenciais.senha === ''
      && !formularioUsuario.credenciais.senhaObrigatoria
      && formularioUsuario.credenciais.senhaOculta,
    JSON.stringify(formularioUsuario.credenciais));
  ok('o Usuário recebe aviso sobre o limite de edição', formularioUsuario.aviso);
  ok('a moeda do aluguel fica visível, fixa em USD e sem edição',
    formularioUsuario.moeda.visivel && formularioUsuario.moeda.valor === 'USD'
      && formularioUsuario.moeda.bloqueada
      && formularioUsuario.moeda.reaplicada === 'USD'
      && /\(USD\)/.test(formularioUsuario.moeda.rotulo),
    JSON.stringify(formularioUsuario.moeda));

  const hashSenhaOriginal = await page.evaluate(() =>
    contas.find((c) => c.id === contaAtual.id).senhaHash);
  await page.type('#fAcessoSenha', 'NovaSenhaUsuario@2026');
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);
  const senhaAtualizada = await page.evaluate(() => {
    const conta = contas.find((c) => c.id === contaAtual.id);
    return {
      usuario: conta.usuario,
      papel: conta.papel,
      hash: conta.senhaHash,
      sessao: document.getElementById('sessionUser').textContent,
    };
  });
  ok('o Usuário altera a própria senha sem precisar trocar o login',
    senhaAtualizada.usuario === 'usuario' && senhaAtualizada.papel === 'usuario'
      && senhaAtualizada.hash !== hashSenhaOriginal
      && senhaAtualizada.sessao.includes('(usuario)'),
    JSON.stringify(senhaAtualizada));

  await logout();
  const senhaAntigaRecusada = await tentarLogin('usuario', 'usuario2026');
  ok('a senha antiga do Usuário deixa de funcionar depois da troca',
    !senhaAntigaRecusada.entrou && /inválidos/.test(senhaAntigaRecusada.erro),
    JSON.stringify(senhaAntigaRecusada));
  ok('o Usuário entra com a nova senha',
    await login('usuario', 'NovaSenhaUsuario@2026'));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });

  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  await page.$eval('#fAcessoUsuario', (element) => { element.value = 'usuario.incompleto'; });
  await page.click('#fSave');
  await page.waitForFunction(() =>
    document.getElementById('toast').textContent.includes('nova senha'));
  const trocaIncompleta = await page.evaluate(() => ({
    formularioAberto: document.getElementById('dlgForm').open,
    aviso: document.getElementById('toast').textContent,
    usuario: contas.find((c) => c.id === contaAtual.id).usuario,
  }));
  ok('trocar o login sem informar uma nova senha é recusado',
    trocaIncompleta.formularioAberto && /nova senha/i.test(trocaIncompleta.aviso)
      && trocaIncompleta.usuario === 'usuario',
    JSON.stringify(trocaIncompleta));

  await page.$eval('#fAcessoUsuario', (element) => { element.value = ''; });
  await page.type('#fAcessoUsuario', 'usuario.e2e');
  await page.type('#fAcessoSenha', 'LoginE2E@2026');
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);
  const loginEUsuarioAlterados = await page.evaluate(() => {
    const conta = contas.find((c) => c.id === contaAtual.id);
    return {
      usuario: conta.usuario,
      papel: conta.papel,
      hash: conta.senhaHash,
      sessao: document.getElementById('sessionUser').textContent,
    };
  });
  ok('o Usuário altera o próprio login e a senha',
    loginEUsuarioAlterados.usuario === 'usuario.e2e'
      && loginEUsuarioAlterados.papel === 'usuario'
      && loginEUsuarioAlterados.hash !== hashSenhaOriginal
      && loginEUsuarioAlterados.sessao.includes('(usuario.e2e)'),
    JSON.stringify(loginEUsuarioAlterados));

  await logout();
  const loginAntigoRecusado = await tentarLogin('usuario', 'NovaSenhaUsuario@2026');
  ok('o login antigo do Usuário deixa de funcionar depois da troca',
    !loginAntigoRecusado.entrou && /inválidos/.test(loginAntigoRecusado.erro),
    JSON.stringify(loginAntigoRecusado));
  ok('o Usuário entra com o novo login e a nova senha',
    await login('usuario.e2e', 'LoginE2E@2026'));
  await page.waitForSelector('#ficha[open]', { timeout: 10000 });
  await page.click('#fichaEditar');
  await page.waitForSelector('#dlgForm[open]');
  const credenciaisReabertas = await page.evaluate(() => ({
    usuario: document.getElementById('fAcessoUsuario').value,
    senha: document.getElementById('fAcessoSenha').value,
  }));
  ok('a edição reabre com o login novo e a senha preservada em branco',
    credenciaisReabertas.usuario === 'usuario.e2e' && credenciaisReabertas.senha === '',
    JSON.stringify(credenciaisReabertas));
  await page.click('#fCancel');
  await page.click('#saidaUsuarioContinuar');

  const antesDaEdicao = await page.evaluate(() => {
    const registro = militares.find((m) => m.nome === 'João Vitor Alencar');
    return {
      id: registro.id,
      nome: registro.nome,
      cidade: registro.cidade,
      inicio: registro.inicio,
      fim: registro.fim,
      programa: registro.programa,
      posto: registro.posto,
      idade: registro.idade,
      telefone: registro.telefone,
      email: registro.email,
      endereco: registro.enderecoAluguel,
      valor: registro.valorAluguel,
      moeda: registro.moedaAluguel,
    };
  });
  await page.evaluate(() => {
    document.getElementById('fNome').value = 'NOME ALTERADO';
    document.getElementById('fCidade').value = 'CIDADE ALTERADA';
    document.getElementById('fInicio').value = '2030-01-01';
    document.getElementById('fFim').value = '2030-12-31';
    document.getElementById('fPosto').value = 'Primeiro-Tenente';
    document.getElementById('fIdade').value = '41';
    document.getElementById('fTelefone').value = '+55 51 98888-7777';
    document.getElementById('fEmail').value = 'teste.e2e@exemplo.gov.br';
    document.getElementById('fEnderecoAluguel').value = 'Rua Teste E2E, 100';
    document.getElementById('fValorAluguel').value = '2.500,00';
    document.getElementById('fMoedaAluguel').value = 'EUR';
  });
  await page.click('#fSave');
  await page.waitForFunction(() => !document.getElementById('dlgForm').open);

  const depoisDaEdicao = await page.evaluate((id) => {
    const registro = militares.find((m) => m.id === id);
    return {
      nome: registro.nome,
      cidade: registro.cidade,
      inicio: registro.inicio,
      fim: registro.fim,
      programa: registro.programa,
      posto: registro.posto,
      idade: registro.idade,
      telefone: registro.telefone,
      email: registro.email,
      endereco: registro.enderecoAluguel,
      valor: registro.valorAluguel,
      moeda: registro.moedaAluguel,
      historico: registro.observacoes,
    };
  }, antesDaEdicao.id);

  ok('o Usuário altera Posto, Idade, Telefone e Email da própria ficha',
    depoisDaEdicao.posto === 'Primeiro-Tenente' && depoisDaEdicao.idade === 41
      && depoisDaEdicao.telefone === '+55 51 98888-7777'
      && depoisDaEdicao.email === 'teste.e2e@exemplo.gov.br',
    JSON.stringify(depoisDaEdicao));
  ok('o Usuário altera o aluguel da própria ficha',
    depoisDaEdicao.endereco === 'Rua Teste E2E, 100' && depoisDaEdicao.valor === '2.500,00');
  ok('a tentativa de trocar a moeda no DOM não altera o registro',
    antesDaEdicao.moeda === 'USD' && depoisDaEdicao.moeda === 'USD',
    JSON.stringify({ antes: antesDaEdicao.moeda, depois: depoisDaEdicao.moeda }));
  ok('o Usuário não consegue alterar campos bloqueados da própria ficha',
    depoisDaEdicao.nome === antesDaEdicao.nome
      && depoisDaEdicao.cidade === antesDaEdicao.cidade
      && depoisDaEdicao.inicio === antesDaEdicao.inicio
      && depoisDaEdicao.fim === antesDaEdicao.fim
      && depoisDaEdicao.programa === antesDaEdicao.programa,
    JSON.stringify(depoisDaEdicao));
  ok('o histórico identifica o usuário que fez a alteração',
    depoisDaEdicao.historico.includes('usuario'));
  const hashCredencialPreservada = await page.evaluate(() =>
    contas.find((c) => c.id === contaAtual.id).senhaHash);
  ok('a senha atual é preservada quando o campo Senha fica em branco',
    hashCredencialPreservada === loginEUsuarioAlterados.hash);

  const outroMilitarPreservado = await page.evaluate(() => {
    const militar = militares.find((m) => m.nome === 'Militar Individual E2E');
    return militar && militar.nome === 'Militar Individual E2E'
      && militar.posto === 'Segundo-Tenente' && militar.idade === 30;
  });
  ok('a edição do Usuário não altera a ficha de outro militar', outroMilitarPreservado);

  await logout();
  ok('Admin volta a entrar após trocar de sessão', await login('admin', 'marinha2026'));
  ok('a relação continua completa para o Admin',
    await page.evaluate((total) => militares.length === total,
      coberturaExemplo.total + 2));
  ok('os acessos individuais continuam vinculados aos respectivos militares',
    await page.evaluate(() => militares.every((m) =>
      contas.filter((c) => c.militarId === m.id).length === 1)));

  const colunasRoster = await page.evaluate(() =>
    [...document.querySelectorAll('#rosterTable thead th')].map((th) => th.textContent));
  const idxAme = colunasRoster.findIndex((t) => t.includes('AME mensal'));
  const idxAluguel = colunasRoster.findIndex((t) => t.includes('Aluguel'));
  const idxDif = colunasRoster.findIndex((t) => t.includes('Diferença'));
  const idxStatus = colunasRoster.findIndex((t) => t.includes('Status'));
  ok('a coluna NIP não é exibida na relação',
    !colunasRoster.some((t) => t.trim() === 'NIP'),
    colunasRoster.join(' | '));
  ok('as colunas AME, Aluguel e Diferença ficam antes do Status',
    idxAme >= 0 && idxAluguel === idxAme + 1
      && idxDif === idxAme + 2 && idxStatus === idxAme + 3,
    colunasRoster.join(' | '));

  const consultaNip = await page.evaluate(() => {
    const alvo = militares.find((m) => m.identidade
      && militares.filter((x) => x.identidade === m.identidade).length === 1);
    if (!alvo) return { erro: 'nenhum NIP único no exemplo' };
    abrirFicha(alvo.id);
    const celulas = [...document.querySelectorAll('#fichaGrid .ficha-cell')];
    const linhaNip = celulas.find((c) =>
      c.querySelector('dt').textContent.trim() === 'NIP');
    const fichaNip = linhaNip && linhaNip.querySelector('dd').textContent.trim();
    document.getElementById('ficha').close();

    montarPrintRelacao([alvo]);
    const printCols = [...document.querySelectorAll('#printArea thead th')]
      .map((th) => th.textContent.trim());
    const printLinha = [...document.querySelectorAll('#printArea tbody td')]
      .map((td) => td.textContent.trim());
    document.getElementById('printArea').innerHTML = '';

    const busca = document.getElementById('search');
    busca.value = alvo.identidade;
    busca.dispatchEvent(new Event('input', { bubbles: true }));
    const resultado = {
      nome: alvo.nome,
      nip: alvo.identidade,
      fichaNip,
      printCols,
      printLinha,
      aluguelEsperado: formatarUSD(aluguelMensalCentavos(alvo)),
      diferencaEsperada: formatarUSD(diferencaAluguel(alvo, ameMensal(alvo))),
      linhasFiltradas: document.querySelectorAll('#rosterBody tr').length,
      nomeFiltrado: document.querySelector('#rosterBody .nm-btn')
        ? document.querySelector('#rosterBody .nm-btn').textContent.trim() : '',
    };
    busca.value = '';
    busca.dispatchEvent(new Event('input', { bubbles: true }));
    return resultado;
  });
  ok('o NIP continua consultável na ficha e pela busca',
    consultaNip.fichaNip === consultaNip.nip
      && consultaNip.linhasFiltradas === 1
      && consultaNip.nomeFiltrado === consultaNip.nome,
    JSON.stringify(consultaNip));
  ok('a relação impressa também não exibe o NIP',
    !consultaNip.printCols.includes('NIP')
      && !consultaNip.printLinha.includes(consultaNip.nip),
    JSON.stringify(consultaNip));
  ok('a impressão inclui Aluguel e Diferença em USD após o AME',
    consultaNip.printCols.indexOf('Aluguel (US$)')
      === consultaNip.printCols.indexOf('AME mensal') + 1
      && consultaNip.printCols.indexOf('Diferença (US$)')
        === consultaNip.printCols.indexOf('Aluguel (US$)') + 1
      && consultaNip.printLinha[7] === consultaNip.aluguelEsperado
      && consultaNip.printLinha[8] === consultaNip.diferencaEsperada,
    JSON.stringify(consultaNip));

  const ameExemplo = await page.evaluate(() => ameMensal({
    posto: 'Primeiro-Sargento', pais: 'Argentina', cidade: 'Mar del Plata',
    dependentes: true, qtdDep: 2
  }));
  ok('AME usa índice do posto, FCG e acréscimo por dependentes',
    ameExemplo.valor === 1837.5 && ameExemplo.texto === 'US$ 1.837,50',
    JSON.stringify(ameExemplo));

  const indicesTenente = await page.evaluate(() => ({
    primeiro: ameIndicePosto('Primeiro-Tenente'),
    segundo: ameIndicePosto('Segundo-Tenente'),
    primeiroAbreviado: ameIndicePosto('1º Tenente'),
    segundoAbreviado: ameIndicePosto('2º Tenente'),
  }));
  ok('Primeiro-Tenente e Segundo-Tenente usam índice 80',
    Object.values(indicesTenente).every((indice) => indice === 80),
    JSON.stringify(indicesTenente));

  const ameSemFator = await page.evaluate(() => ameMensal({
    posto: 'Segundo-Tenente', pais: 'Brasil', cidade: 'Recife',
    dependentes: false, qtdDep: 0
  }));
  ok('AME fica sem valor quando não há fator de conversão',
    ameSemFator.valor === null && ameSemFator.texto === '—',
    JSON.stringify(ameSemFator));

  const aluguelCalculo = await page.evaluate(() => {
    const ame = ameMensal({ posto: 'Primeiro-Tenente', pais: 'EUA',
      cidade: 'Nova York', dependentes: false, qtdDep: 0 });
    const mensal = { alugouCasa: true, contratoAluguel: 'Mensal',
      valorAluguel: '1.200,50', valorMensalAluguel: '' };
    const anual = { alugouCasa: true, contratoAluguel: 'Anual',
      valorAluguel: '18.000,00', valorMensalAluguel: '1.500,00' };
    const semAluguel = { alugouCasa: false, valorAluguel: '1.200,50' };
    const semAme = { ...mensal };
    return {
      ame: ame.texto,
      mensalCentavos: aluguelMensalCentavos(mensal),
      anualCentavos: aluguelMensalCentavos(anual),
      mensalTexto: formatarUSD(aluguelMensalCentavos(mensal)),
      diffMensal: formatarUSD(diferencaAluguel(mensal, ame)),
      diffAnual: formatarUSD(diferencaAluguel(anual, ame)),
      semAluguel: formatarUSD(aluguelMensalCentavos(semAluguel)),
      diffSemAluguel: formatarUSD(diferencaAluguel(semAluguel, ame)),
      diffSemAme: formatarUSD(diferencaAluguel(semAme, { valor: null })),
      negativo: formatarUSD(-150000),
    };
  });
  ok('aluguel mensal e diferença usam o valor efetivo do contrato',
    aluguelCalculo.ame === 'US$ 8.640,00'
      && aluguelCalculo.mensalCentavos === 120050
      && aluguelCalculo.anualCentavos === 150000
      && aluguelCalculo.mensalTexto === 'US$ 1.200,50'
      && aluguelCalculo.diffMensal === 'US$ 7.439,50'
      && aluguelCalculo.diffAnual === 'US$ 7.140,00'
      && aluguelCalculo.semAluguel === '—'
      && aluguelCalculo.diffSemAluguel === '—'
      && aluguelCalculo.diffSemAme === '—'
      && aluguelCalculo.negativo === '-US$ 1.500,00',
    JSON.stringify(aluguelCalculo));

  const celulasAluguel = await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#rosterBody tr')];
    const linha = linhas.find((tr) => {
      const tds = tr.querySelectorAll('td');
      return tds[6].textContent.trim() !== '—' && tds[7].textContent.trim() !== '—';
    });
    if (!linha) return null;
    const tds = linha.querySelectorAll('td');
    const nome = linha.querySelector('.nm-btn').textContent.trim();
    const m = militares.find((x) => x.nome === nome);
    const ame = ameMensal(m);
    return {
      nome,
      ame: tds[6].textContent.trim(),
      aluguel: tds[7].textContent.trim(),
      diferenca: tds[8].textContent.trim(),
      aluguelEsperado: formatarUSD(aluguelMensalCentavos(m)),
      diferencaEsperada: formatarUSD(diferencaAluguel(m, ame)),
    };
  });
  ok('a relação exibe o aluguel e a diferença calculados na linha',
    celulasAluguel && celulasAluguel.ame !== '—'
      && celulasAluguel.aluguel === celulasAluguel.aluguelEsperado
      && celulasAluguel.diferenca === celulasAluguel.diferencaEsperada,
    JSON.stringify(celulasAluguel));

  const datasEmpilhadas = await page.evaluate(() => {
    const linha = document.querySelector('#rosterBody tr');
    if (!linha) return null;
    const celula = linha.querySelector('.cell-periodo');
    const datas = celula ? [...celula.querySelectorAll('.periodo-data')] : [];
    if (datas.length !== 2) return { quantidade: datas.length };
    const nome = linha.querySelector('.nm-btn').textContent.trim();
    const m = militares.find((x) => x.nome === nome);
    const [a, b] = datas.map((d) => d.getBoundingClientRect());
    return {
      inicio: datas[0].textContent.trim(),
      fim: datas[1].textContent.trim(),
      inicioEsperado: m && brDate(m.inicio),
      fimEsperado: m && brDate(m.fim),
      display: getComputedStyle(datas[0]).display,
      empilhadas: b.top >= a.bottom - 1,
      titulo: celula.title,
    };
  });
  ok('as datas do período ficam uma sobre a outra na relação',
    datasEmpilhadas && datasEmpilhadas.display === 'block'
      && datasEmpilhadas.empilhadas
      && datasEmpilhadas.inicio === datasEmpilhadas.inicioEsperado
      && datasEmpilhadas.fim === datasEmpilhadas.fimEsperado
      && datasEmpilhadas.titulo.includes(' → '),
    JSON.stringify(datasEmpilhadas));

  await page.evaluate(() => {
    abrirForm(null);
    const dispara = (id, valor, tipo) => {
      const campo = document.getElementById(id);
      campo.value = valor;
      campo.dispatchEvent(new Event(tipo, { bubbles: true }));
    };
    dispara('fPosto', 'Primeiro-Sargento', 'input');
    dispara('fPais', 'Argentina', 'change');
    dispara('fCidade', 'Mar del Plata', 'input');
    const dep = document.getElementById('fDependentes');
    dep.checked = true;
    dep.dispatchEvent(new Event('change', { bubbles: true }));
    dispara('fQtdDep', '2', 'input');
  });
  const ameForm = await page.evaluate(() => {
    const filhos = [...document.getElementById('amePreview').parentElement.children];
    const preview = {
      valor: document.getElementById('amePreviewValor').textContent,
      formula: document.getElementById('amePreviewFormula').textContent,
      local: document.getElementById('amePreviewLocal').textContent,
      depend: document.getElementById('amePreviewDep').textContent,
      antesDoAluguel: filhos.findIndex((d) => d.id === 'amePreview')
        < filhos.findIndex((d) => d.querySelector('#labAlugouCasa'))
    };
    document.getElementById('fCancel').click();
    return preview;
  });
  ok('o cadastro mostra a prévia do cálculo antes do aluguel',
    ameForm.antesDoAluguel && ameForm.valor === 'US$ 1.837,50'
      && ameForm.local === '25 · Córdoba - FCG' && ameForm.depend.startsWith('2 · +5%'),
    JSON.stringify(ameForm));

  const ameLinha = await page.evaluate(() => {
    const btn = document.querySelector('#rosterBody .ame-valor');
    return {
      nome: btn.closest('tr').querySelector('.nm-btn').textContent.trim(),
      valor: btn.textContent.trim()
    };
  });
  await page.click('#rosterBody .ame-valor');
  await page.waitForSelector('#amePop:not([hidden])');
  const popAme = await page.evaluate(() => ({
    nome: document.querySelector('#amePop h3').textContent.trim(),
    posto: document.querySelector('#amePop .prog-pop-posto').textContent.trim(),
    linhas: [...document.querySelectorAll('#amePop dt')].map((dt) => dt.textContent.trim()),
    valores: [...document.querySelectorAll('#amePop dd')].map((dd) => dd.textContent.trim()),
    nota: document.querySelector('#amePop .prog-pop-nota').textContent.trim(),
    expandidos: document.querySelectorAll('.ame-valor[aria-expanded="true"]').length
  }));
  ok('clicar no valor de AME abre o informativo da relação',
    popAme.nome === ameLinha.nome && popAme.valores[0] === ameLinha.valor
      && popAme.linhas.includes('Fator de conversão') && popAme.expandidos === 1,
    JSON.stringify(popAme));

  await page.evaluate(() => document.querySelector('.ame-valor[aria-expanded="true"]').click());
  await page.waitForFunction(() => document.getElementById('amePop').hidden);
  ok('um segundo clique fecha o informativo de AME',
    await page.evaluate(() => document.getElementById('amePop').hidden
      && document.querySelectorAll('.ame-valor[aria-expanded="true"]').length === 0));

  await page.evaluate(() => document.querySelector('#rosterBody .ame-valor').click());
  await page.waitForSelector('#amePop:not([hidden])');
  await page.keyboard.press('Escape');
  ok('Esc fecha o informativo de AME',
    await page.evaluate(() => document.getElementById('amePop').hidden));

  const botoesEmpilhados = await page.evaluate(() => {
    const medir = (seletor) => {
      const botoes = [...document.querySelector(seletor).querySelectorAll('.btn')];
      if (botoes.length < 2) return null;
      const [a, b] = botoes.map((botao) => botao.getBoundingClientRect());
      return {
        botoes: botoes.length,
        display: getComputedStyle(botoes[0]).display,
        empilhados: b.top >= a.bottom - 1,
      };
    };
    return {
      relacao: medir('#rosterBody tr .cell-actions'),
      acessos: medir('#accountsBody tr .account-actions'),
    };
  });
  ok('Editar e Excluir ficam um abaixo do outro nas duas tabelas',
    botoesEmpilhados.relacao && botoesEmpilhados.relacao.empilhados
      && botoesEmpilhados.relacao.display === 'block'
      && botoesEmpilhados.acessos && botoesEmpilhados.acessos.empilhados
      && botoesEmpilhados.acessos.display === 'block',
    JSON.stringify(botoesEmpilhados));

  ok('nenhum erro de JavaScript durante os testes', browserErrors.length === 0,
    browserErrors.join(' | '));
} catch (error) {
  ok('execução do teste de acessos', false, error.stack || error.message);
} finally {
  await browser.close();
}

if (failures) {
  console.error(`\n${failures} teste(s) falharam.`);
  process.exit(1);
}
console.log('\nTodos os testes de acesso passaram.');
