# Níveis de acesso do Painel de Militares

O painel trabalha com três níveis de acesso:

| Nível | Permissões |
|---|---|
| **Admin** | Acesso total: cadastrar, editar, excluir, importar, exportar, imprimir, carregar exemplos, limpar a relação e gerenciar acessos. No cadastro de militar, pode atribuir os tipos **Usuário, Gestor ou Admin**. |
| **Gestor** | Acesso total à relação, igual ao Admin, mas **não cadastra gestores nem admins**. No cadastro de militar, pode atribuir somente o tipo **Usuário**. |
| **Usuário** | É o acesso individual de cada militar. Ao entrar, visualize **somente a própria ficha** e seu modal de edição. Não acessa mapa, estatísticas, cronograma, relação completa nem ações administrativas. No próprio modal, pode atualizar os dados autorizados e o **login e a senha da sua conta**. |

## Tipo de acesso no cadastro de militar

O modal de cadastro e edição possui o campo **Tipo de acesso**, imediatamente antes de **Posto/Graduação**. Depois do seletor, os campos **Usuário** e **Senha** são exibidos para definir manualmente a credencial:

- **Admin:** pode selecionar `Usuário`, `Gestor` ou `Admin` e preencher o usuário e a senha.
- **Gestor:** o nível fica bloqueado com a única opção `Usuário`, mas ainda preenche o usuário e a senha do novo acesso.
- **Usuário:** o seletor de tipo fica oculto e bloqueado, mas os campos **Usuário** e **Senha** ficam disponíveis para editar a credencial da própria conta.

A opção escolhida e as credenciais informadas são aplicadas à conta vinculada ao militar. Ao editar um cadastro, o usuário atual aparece preenchido e a senha fica em branco para permitir sua manutenção; para trocar o usuário, é necessário informar uma nova senha. O Admin também pode alterar o nível da conta vinculada. O sistema impede a alteração do tipo da conta que está em uso e impede rebaixar o último Admin ativo.

## Acesso individual automático

Todo militar cadastrado recebe automaticamente **uma conta individual**, vinculada um-a-um ao respectivo cadastro militar.

- No cadastro manual, o Admin/Gestor informa o **Usuário** e a **Senha** que serão usados para entrar.
- A senha deve ter pelo menos 8 caracteres; o usuário deve ter de 3 a 32 caracteres.
- Nos exemplos, importações e cadastros legados sem credenciais informadas, o sistema ainda gera um usuário e uma senha temporária automaticamente; nesse caso, use **Editar** em “Usuários e níveis de acesso” para definir uma senha conhecida.
- Nos exemplos, importações e cadastros legados sem tipo explícito, o nível padrão é **Usuário**.
- Ao excluir um militar, sua conta individual também é removida.
- O acesso pode ter nível Usuário, Gestor ou Admin, mas continua vinculado ao militar correspondente.

## Credenciais da própria conta do Usuário

No modal de edição da própria ficha, o acesso **Usuário** pode atualizar o próprio login e a própria senha:

- O campo **Usuário** mostra o login atual e pode ser alterado.
- O campo **Senha** começa vazio; deixar em branco mantém a senha atual.
- É possível trocar somente a senha, informando uma nova senha com pelo menos 8 caracteres.
- Para trocar o login, é obrigatório informar uma nova senha. A nova senha passa a validar o novo login.
- O tipo de acesso e o vínculo da conta com o militar continuam bloqueados; o nível **Usuário** não pode ser alterado nesse modal.
- Após a troca, o cabeçalho da sessão e o login usado no próximo acesso são atualizados.

## Saída segura do nível Usuário

Ao clicar em **Fechar** na ficha ou em **Cancelar/Fechar** no modal de edição, o acesso **Usuário** sempre deve confirmar a intenção de encerrar a sessão:

- **Sem alterações pendentes:** o usuário pode **Continuar no sistema** ou **Sair do aplicativo**.
- **Com alterações não salvas:** o usuário pode **Continuar no sistema**, **Salvar e sair** ou **Sair sem salvar**.
- Em **Salvar e sair**, a sessão só é encerrada depois que o formulário for validado e gravado com sucesso. Se houver algum erro, o usuário permanece no modal para corrigi-lo.
- Em **Sair sem salvar**, a alteração pendente é descartada, sem alterar o último conteúdo gravado da ficha.
- A tecla `Esc` aplica a mesma confirmação nos modais da ficha, da edição e da própria confirmação de saída.

## Acessos de teste

A tela inicial contém botões que preenchem automaticamente estas credenciais:

| Nível | Usuário | Senha |
|---|---|---|
| Admin | `admin` | `marinha2026` |
| Gestor | `gestor` | `gestor2026` |
| Usuário | `usuario` | `usuario2026` |

O acesso de exemplo `usuario` fica vinculado ao cadastro de exemplo **João Vitor Alencar**. Em um navegador sem dados salvos, carregue os exemplos como Admin antes de entrar com esse usuário.

Também é possível cadastrar novos acessos:

- **Admin:** pode administrar usuários, gestores e admins; novos acessos Admin são criados no cadastro do militar, escolhendo o tipo **Admin**;
- **Gestor:** pode cadastrar e administrar somente usuários comuns;
- **Usuário:** não acessa a área de segurança.

## Como executar os testes

```powershell
npm run build
npm run test:access
```

O teste automatizado abre o HTML final em um navegador real e verifica:

- login e logout dos três níveis;
- criação automática de um acesso individual para cada militar;
- vínculo único entre militar e conta;
- posição e opções do seletor **Tipo de acesso**;
- exibição dos campos **Usuário** e **Senha** para Admin e Gestor;
- aplicação das credenciais informadas e login com a nova senha;
- aplicação do tipo escolhido à conta criada;
- bloqueio de atribuição de Gestor/Admin pelo Gestor;
- cadastro de gestor pelo Admin;
- tela do Usuário restrita à própria ficha;
- bloqueio de ficha e edição de outros militares;
- edição do próprio login e da própria senha pelo nível Usuário;
- recusa de troca de login sem uma nova senha;
- confirmação de saída ao fechar a ficha ou a edição do Usuário;
- alternativas de continuar, salvar e sair ou sair sem salvar com alterações pendentes;
- edição permitida dos campos autorizados e preservação dos campos bloqueados;
- ausência de erros de JavaScript.

## Observação de segurança

Este projeto continua sendo um **HTML local, sem servidor**. As permissões são aplicadas na interface e em todas as rotinas de escrita do aplicativo, mas um usuário técnico ainda pode alterar o JavaScript no navegador. Para uso institucional com dados sensíveis, a matriz deve ser repetida no backend, com autenticação, banco de dados e autorização no servidor. Os acessos e senhas de demonstração devem então ser removidos ou trocados.
