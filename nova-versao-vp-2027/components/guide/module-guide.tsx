"use client";
import {useEffect,useMemo,useState} from "react";
import {usePathname} from "next/navigation";

type Step={title:string;description:string;target:string;tip?:string};
const guides:Record<string,{title:string;intro:string;steps:Step[]}>={
 "/precificacao":{title:"Precificação",intro:"Aprenda a estruturar uma proposta, conferir os parâmetros e preparar os documentos.",steps:[
  {title:"Visão geral da precificação",description:"Este módulo apoia a formação do preço dos serviços e a preparação das propostas. Trabalhe com os dados do serviço correto e revise os resultados antes de compartilhar qualquer valor.",target:".pricing-panel"},
  {title:"Dados do lead",description:"Informe o nome do lead ou da empresa e os dados solicitados no início da calculadora. Esses dados identificam a proposta e ajudam a manter o histórico organizado.",target:".pricing-panel"},
  {title:"Escolha da modalidade",description:"Selecione a modalidade de serviço disponível. Serviços autorais e terceirizados podem ter estruturas de custo diferentes; não misture parâmetros de modalidades distintas.",target:".pricing-panel"},
  {title:"Serviço autoral e parâmetros",description:"Quando a modalidade for autoral, selecione o serviço e confira os custos e parâmetros apresentados. Verifique se os valores correspondem ao escopo e à realidade do orçamento atual antes de calcular.",target:".pricing-grid",tip:"Se algum parâmetro parecer incompatível com o orçamento, pare e revise os dados antes de gerar a proposta."},
  {title:"Serviço terceirizado e orçamento",description:"Para serviços terceirizados, confira os valores e as informações do fornecedor/orçamento. Considere todos os custos aplicáveis e valide os dados extraídos de documentos antes de utilizá-los no cálculo.",target:".pricing-panel"},
  {title:"Resultado e revisão",description:"Analise os valores calculados, os custos considerados e as condições comerciais. O resultado deve ser conferido antes de ser apresentado ou aprovado.",target:".pricing-panel"},
  {title:"Documentos da proposta",description:"A área de documento descritivo prepara o material destinado ao cliente. Não inclua cálculos, margens ou informações internas na versão externa. A proposta comercial interna deve ser tratada separadamente.",target:".pricing-panel",tip:"A diagramação e a geração DOCX estão em revisão posterior; não use o tutorial como confirmação de que o arquivo final está visualmente aprovado."}
 ]},
 "/painel-executivo":{title:"Painel Executivo",intro:"Acompanhe todas as metas do plano de ação da Vice-Presidência e, em uma área separada, os indicadores financeiros.",steps:[
  {title:"Visão geral do plano de ação",description:"A primeira área reúne os indicadores de todas as frentes do seu plano de candidatura, com progresso médio, quantidade de metas, andamento, conclusões e atrasos.",target:"#metas-plano-acao"},
  {title:"Frentes e metas transversais",description:"As metas estão separadas por frente. As metas transversais aparecem identificadas porque dependem de parceria com outros departamentos e não são execução exclusiva da VP.",target:".ap-filters"},
  {title:"Atualizar o acompanhamento",description:"Em cada indicador, informe o resultado atual, o percentual de progresso, a situação e observações com evidências, justificativas ou próximos passos. Salve o acompanhamento para registrar a atualização.",target:".ap-goal-list"},
  {title:"Histórico de atualizações",description:"Abra o histórico para consultar mudanças anteriores de progresso, situação, resultado e observações. Atualize os dados somente após conferir a fonte do indicador.",target:".ap-history"},
  {title:"Indicadores financeiros",description:"Abaixo do plano de ação está o painel financeiro detalhado, com filtros de período e conta, receitas, despesas, resultado e saldo consolidado estimado.",target:".finance-dashboard-heading"},
  {title:"Filtros de período e conta",description:"Escolha as datas inicial e final para analisar uma competência ou intervalo. Selecione uma conta para restringir a análise ou mantenha Todas as contas para a visão consolidada. Clique em Atualizar painel após alterar os filtros.",target:".finance-dashboard-filters"},
  {title:"Receitas, despesas e resultado",description:"Receitas e despesas mostram as entradas e saídas confirmadas no período. O resultado operacional corresponde à diferença entre elas, e a margem indica a proporção do resultado em relação às receitas.",target:".finance-dashboard-kpis"},
  {title:"Saldo consolidado estimado",description:"O saldo é estimado com base nos saldos iniciais ajustados e nas movimentações confirmadas retornadas para o período. Não substitui a conferência dos saldos diretamente nos bancos nem a conciliação dos extratos.",target:".finance-dashboard-kpis",tip:"Confira a data de referência dos saldos iniciais e mantenha as contas conciliadas."},
  {title:"Indicadores complementares",description:"Acompanhe a quantidade de movimentações confirmadas, o ticket médio das receitas, o número de contas cadastradas e as despesas sem categoria. Use esses dados para identificar cadastros que precisam de revisão.",target:".finance-dashboard-secondary"},
  {title:"Evolução mensal",description:"O gráfico compara receitas e despesas por mês dentro do período selecionado. Meses sem movimentações não aparecem; confira a legenda e os valores ao passar sobre as barras.",target:".finance-dashboard-grid"},
  {title:"Despesas por categoria e diretoria",description:"Os rankings mostram onde as despesas estão concentradas. Classifique corretamente os lançamentos para que a análise por categoria e diretoria seja útil.",target:".finance-dashboard-grid"},
  {title:"Reservas e fundos",description:"Acompanhe os saldos destinados aos fundos e suas metas. Para consultar ou alterar cadastros e destinações, acesse a Gestão Financeira.",target:".finance-dashboard-grid"},
  {title:"Interpretação e atualização",description:"Rascunhos e lançamentos estornados não entram nos totais. Antes de apresentar os números, atualize o painel, confira o período e verifique se as movimentações estão confirmadas e conciliadas.",target:".finance-dashboard-footnote"}
 ]},
 "/gestao-financeira":{title:"Gestão Financeira",intro:"Conheça o fluxo de contas, extratos, movimentações, conciliação, reservas e relatórios.",steps:[
  {title:"Painel Executivo",description:"Comece pelos filtros de período e conta. Os indicadores mostram receitas e despesas confirmadas, resultado operacional e saldo consolidado estimado. Use Atualizar após alterar os filtros.",target:"#painel-executivo"},
  {title:"Contas bancárias",description:"Cadastre cada conta separadamente, mesmo quando duas contas pertencem ao mesmo banco. Confira nome, banco, agência, número, tipo, saldo inicial e data de referência. O saldo inicial precisa corresponder à data informada.",target:"#contas"},
  {title:"Importação de extratos",description:"Selecione o arquivo do banco e confira as informações identificadas: conta, período, saldo e movimentações. Revise datas, descrições, valores e tipo antes de confirmar a importação. Não confirme dados incorretos.",target:"#extratos"},
  {title:"Movimentações",description:"Consulte e registre receitas e despesas, classificando conta, data, valor, categoria, diretoria e projeto/atividade quando aplicável. Use rascunho quando a informação ainda precisar de conferência; confirme somente após validar os dados.",target:"#movimentacoes"},
  {title:"Conciliação bancária",description:"Compare os lançamentos do sistema com as linhas do extrato. Relacione cada item correspondente, investigue diferenças e evite cadastrar novamente uma movimentação que já exista. A conciliação de vendas ajuda a relacionar recebimentos às vendas registradas.",target:"#conciliacao"},
  {title:"Reservas, fundos e orçamento",description:"Acompanhe os fundos, metas, reservas obrigatórias e destinações. Preserve primeiro as reservas obrigatórias; o excedente deve considerar a situação financeira geral, sem contar transferências internas como receita ou despesa. Confira conta de origem e justificativa de cada destinação.",target:"#fundos"},
  {title:"Relatórios e fluxo de caixa",description:"Defina o período e, se necessário, filtre por conta. Gere o relatório para consultar receitas, despesas, saldos, projetos, categorias, diretorias, fundos e orçamento. Exporte para Excel ou imprima/salve em PDF após conferir o período.",target:"#relatorios"},
  {title:"Cuidados essenciais",description:"Rascunhos e lançamentos estornados não entram nos totais confirmados. Transferências entre contas não devem inflar receitas e despesas. Guarde comprovantes e mantenha rastreabilidade de correções e vínculos.",target:".finance-module-intro"}
 ]},
 "/eventos":{title:"Planejamento de Eventos",intro:"Aprenda a cadastrar um evento e acompanhar orçamento, despesas, vendas e resultado.",steps:[
  {title:"Lista de eventos",description:"A página reúne os eventos cadastrados pela Vice-Presidência. Selecione um evento para abrir seus dados e acompanhamento ou use o botão de novo evento para iniciar um cadastro.",target:".section-heading"},
  {title:"Cadastro do evento",description:"Preencha a identificação do evento e os campos solicitados no formulário. Use um nome claro e registre as datas e informações de planejamento com atenção para que o acompanhamento posterior fique vinculado ao evento correto.",target:".section-heading"},
  {title:"Planejamento financeiro",description:"Organize o orçamento previsto antes da realização. Registre despesas estimadas e categorias de custo de forma coerente; diferencie previsão de gasto efetivamente realizado.",target:".shell"},
  {title:"Despesas e comprovantes",description:"Ao longo do evento, registre os gastos realizados com valores e descrições corretos e mantenha os comprovantes. Evite lançar o mesmo gasto duas vezes.",target:".shell"},
  {title:"Vendas e receitas",description:"Registre as vendas e receitas associadas ao evento, mantendo data, valor e identificação suficientes para conferência. Depois, relacione os recebimentos com a movimentação financeira correspondente quando aplicável.",target:".shell"},
  {title:"Resultado e pendências",description:"Compare receitas e despesas para acompanhar o resultado do evento. Revise pendências, dados ausentes e comprovantes antes de considerar o fechamento concluído.",target:".shell"}
 ]},
 "/reembolsos":{title:"Reembolsos",intro:"Entenda o cadastro feito pela assessora, a decisão da Vice-Presidente e o acompanhamento do pagamento.",steps:[
  {title:"Como funciona o fluxo",description:"O membro não abre a solicitação no site. Ele procura diretamente a assessora responsável, que recebe as informações e cadastra o pedido na plataforma.",target:".module-header"},
  {title:"Indicadores e período",description:"Os indicadores resumem solicitações e valores do mês. Use o filtro de relatório mensal para consultar outro período; os pedidos pendentes também permanecem no acompanhamento.",target:".goal-card"},
  {title:"Cadastrar solicitação",description:"A assessora seleciona Novo reembolso e preenche os dados recebidos do membro, como identificação, descrição, valor, data e documentação solicitada. Confira os comprovantes e a consistência dos dados antes de salvar.",target:".summary-grid"},
  {title:"Analisar e decidir",description:"A Vice-Presidente revisa o pedido e os documentos. Registre a justificativa e aprove ou recuse conforme as regras internas; a decisão deve ser fundamentada e rastreável.",target:".report-content"},
  {title:"Registrar pagamento",description:"Depois da aprovação e da realização do pagamento, a Vice-Presidente registra o pagamento e anexa o comprovante. Não marque como pago antes de o dinheiro ter sido efetivamente transferido.",target:".report-content"},
  {title:"Acompanhar e conferir",description:"Consulte a tabela de reembolsos para acompanhar status, valores e pendências. Se o pagamento aparecer no extrato, a assessora pode relacioná-lo à solicitação existente, confirmando o vínculo para evitar duplicidade.",target:".report-content"}
 ]},
 "/contratos":{title:"Gestão de Contratos",intro:"Conheça as abas de visão geral, contratos, recebimentos e documentos.",steps:[
  {title:"Visão geral",description:"Acompanhe os valores contratados e recebidos e os indicadores resumidos. Considere que os totais dependem dos contratos e recebimentos registrados corretamente.",target:".contract-tabs"},
  {title:"Cadastro de contratos",description:"Na aba Contratos, cadastre os dados do cliente, serviço, valores, condições, datas e vínculo com o card de origem no Pipefy, quando aplicável. Revise as informações antes de salvar.",target:".contract-tabs"},
  {title:"Ficha contratual",description:"Abra um contrato para consultar seus dados e histórico. Mantenha o registro atualizado quando houver alteração formal de escopo, valor, prazo ou condição.",target:".contract-tabs"},
  {title:"Previsão de recebimentos",description:"Na aba Recebimentos, registre as parcelas previstas com vencimentos e valores. Isso permite acompanhar o que ainda deve entrar e identificar atrasos.",target:".contract-tabs"},
  {title:"Conciliação de pagamentos",description:"Quando uma parcela for paga, relacione o recebimento à movimentação já registrada na Gestão Financeira. Confira conta, data e valor e evite criar uma segunda entrada para o mesmo pagamento.",target:".contract-tabs"},
  {title:"Documentos",description:"Vincule a proposta comercial, contrato assinado, notas fiscais, boletos e comprovantes ao contrato correspondente. Use os arquivos corretos e mantenha a documentação organizada.",target:".contract-tabs"}
 ]},
 "/documentos":{title:"Gestão Documental",intro:"Aprenda a navegar pelas pastas, localizar arquivos e enviar documentos ao Drive.",steps:[
  {title:"Estrutura de pastas",description:"A tela apresenta a estrutura do Drive. Abra uma pasta para visualizar suas subpastas e arquivos. Use os caminhos de navegação para voltar a níveis anteriores.",target:".documents-hero"},
  {title:"Navegação e localização",description:"A trilha de navegação mostra em qual pasta você está. O botão para abrir a pasta no Google Drive leva ao local correspondente no Drive.",target:".documents-toolbar"},
  {title:"Busca",description:"Digite um termo no campo de busca para filtrar os itens exibidos na pasta atual. Se não encontrar, confira se está no diretório correto ou volte à estrutura principal.",target:".documents-toolbar"},
  {title:"Adicionar documento",description:"Clique em Novo documento ou na área de envio. Primeiro selecione a pasta e as subpastas de destino; depois escolha o arquivo no dispositivo.",target:".documents-upload-inline"},
  {title:"Conferir destino e enviar",description:"Antes de enviar, confira o caminho exibido como destino e o nome do arquivo selecionado. Clique em Enviar documento e aguarde a confirmação. O envio cria uma cópia no Drive e não substitui os arquivos existentes.",target:".documents-upload-inline"},
  {title:"Organização e cuidado",description:"Escolha a área e o período adequados. Extratos ficam em Controle Financeiro; documentos de reembolso permanecem na pasta de Reembolsos; atas gerais da VP devem ficar em Gestão de Conhecimento > Reuniões VP. Não mova ou exclua arquivos sem autorização.",target:".documents-panel"}
 ]},
 "/equipe":{title:"Gestão e Desenvolvimento da Equipe",intro:"Aprenda a selecionar uma integrante e registrar avaliações, metas e acompanhamentos.",steps:[
  {title:"Selecionar integrante",description:"A lista Equipe ativa apresenta as integrantes disponíveis. Selecione uma pessoa para abrir seu acompanhamento individual. A foto e os dados ajudam a identificar o perfil correto.",target:".team-members"},
  {title:"Visão geral individual",description:"A visão geral reúne um resumo das avaliações, metas e acompanhamentos da integrante selecionada. Use-a para entender o histórico antes de criar um novo registro.",target:".team-profile"},
  {title:"Avaliações",description:"Na aba Avaliações, crie um registro para o período correspondente. Avalie cada competência na escala apresentada e descreva pontos fortes, aspectos a desenvolver e observações com exemplos objetivos.",target:".team-tabs"},
  {title:"Metas e desenvolvimento",description:"Na aba Metas e desenvolvimento, registre um objetivo claro, sua descrição, plano de ação e prazo. Atualize o progresso conforme as ações forem realizadas.",target:".team-tabs"},
  {title:"Acompanhamentos e feedbacks",description:"Registre conversas, reconhecimentos e orientações com contexto e data. Escreva de forma respeitosa, específica e útil para o desenvolvimento da integrante.",target:".team-tabs"},
  {title:"Salvar e preservar histórico",description:"Confira a integrante e o tipo de registro antes de salvar. Avaliações, metas e acompanhamentos ficam no histórico individual para apoiar a continuidade da gestão.",target:".team-tabs"}
 ]},
 "/processos":{title:"Tarefas e Processos",intro:"Aprenda a distribuir demandas, acompanhar prazos e manter o histórico das atividades.",steps:[
  {title:"Quadro de tarefas",description:"As tarefas ficam organizadas por etapa: A fazer, Em andamento e Concluída. Os cartões mostram informações como prioridade, prazo, responsável e solicitante.",target:".kanban-grid"},
  {title:"Criar tarefa",description:"Clique em Nova tarefa e informe um título claro e uma descrição com contexto, entregável e orientações. Uma boa descrição reduz dúvidas durante a execução.",target:".section-heading"},
  {title:"Responsável e prazo",description:"Escolha uma integrante responsável ou destine a tarefa a todas as assessoras quando a demanda for coletiva. Defina um prazo realista e uma prioridade compatível com a urgência.",target:".task-filters"},
  {title:"Filtrar e localizar",description:"Use a busca e os filtros de prioridade, responsável e prazo para encontrar tarefas específicas, inclusive as atrasadas ou que vencem hoje.",target:".task-filters"},
  {title:"Atualizar andamento",description:"Edite os dados quando necessário e mova o cartão para A fazer, Em andamento ou Concluir. Cancele apenas quando a demanda deixar de ser necessária; tarefas canceladas permanecem registradas.",target:".kanban-grid"},
  {title:"Histórico de atividades",description:"Consulte o histórico para acompanhar alterações, conclusões, cancelamentos e notificações. Esse registro ajuda a manter a rastreabilidade e a continuidade dos processos.",target:".history-panel"}
 ]},
 "/academia":{title:"Academia da VP",intro:"Conheça os conteúdos de capacitação e acompanhe seu progresso.",steps:[
  {title:"Meu progresso",description:"A área de progresso mostra o acompanhamento individual dos conteúdos concluídos. Use-a para identificar o que já estudou e o que ainda está pendente.",target:".academy-progress"},
  {title:"Trilhas e categorias",description:"Os materiais são agrupados por categoria ou trilha. Abra os conteúdos na sequência recomendada quando houver uma ordem de aprendizagem.",target:".academy-progress"},
  {title:"Materiais e links",description:"Abra documentos, vídeos e links cadastrados para estudar. Confira o título e a descrição para entender o objetivo de cada conteúdo.",target:".academy-progress"},
  {title:"Registrar conclusão",description:"Depois de concluir um material, utilize a opção de conclusão disponível no próprio conteúdo para atualizar seu progresso. Marque como concluído somente o que realmente estudou.",target:".academy-progress"},
  {title:"Gestão de conteúdos",description:"Para perfis administradores, Adicionar conteúdo permite cadastrar título, categoria, tipo e endereço ou material de apoio. Revise os links e a descrição antes de publicar.",target:".academy-adminbar"}
 ]},
 "/auditoria":{title:"Auditoria",intro:"Consulte o histórico de ações registradas e entenda os filtros e detalhes disponíveis.",steps:[
  {title:"Objetivo da Auditoria",description:"Este módulo permite consultar registros de ações gravados pelos módulos integrados. Ele ajuda a identificar o responsável, a área afetada, o registro relacionado e o momento da ocorrência. A auditoria é somente para consulta.",target:".audit-welcome"},
  {title:"Indicadores do histórico",description:"Os cartões mostram quantos registros foram carregados, quantos tipos de ação e quantas áreas aparecem no conjunto consultado. Eles representam os registros disponíveis, não uma garantia de que toda ação da plataforma já esteja integrada.",target:".audit-summary"},
  {title:"Busca por palavras",description:"Use o campo de busca para localizar responsável, ação, área, código do registro ou texto presente nos detalhes. A busca considera os registros carregados na tela.",target:".audit-search"},
  {title:"Filtros por ação e área",description:"Selecione um tipo de ação ou uma área para restringir os resultados. Você pode combinar esses filtros com a busca e com o período.",target:".audit-filter-grid"},
  {title:"Período",description:"Informe as datas inicial e final para consultar eventos ocorridos dentro do intervalo desejado. Use Limpar filtros para voltar à consulta completa.",target:".audit-filter-grid"},
  {title:"Ler um registro",description:"Cada item apresenta a ação, data e hora, responsável e área afetada. Quando houver uma usuária relacionada, o nome também será exibido. O identificador do registro ajuda a localizar o item no módulo de origem.",target:".audit-history"},
  {title:"Consultar detalhes",description:"Clique em Ver detalhes para expandir as informações adicionais registradas em formato estruturado. Confira esses dados com cuidado, pois podem conter contexto operacional da ação.",target:".audit-details-toggle"},
  {title:"Integridade e limites",description:"Os registros existentes são protegidos contra edição e exclusão. A tela não altera o histórico nem cria eventos retroativos. A consulta atual apresenta até 500 registros mais recentes; ações de módulos ainda não integrados não aparecerão aqui.",target:".audit-privacy-note",tip:"Se uma ação esperada não aparecer, isso pode indicar que o módulo de origem ainda precisa ser integrado à auditoria."}
 ]},

 "/planejamento-departamental":{title:"Planejamento Financeiro dos Departamentos",intro:"Cadastre o orçamento anual de cada departamento e acompanhe as previsões mensais.",steps:[
  {title:"Criar um planejamento",description:"Informe o nome do departamento, o ano e o objetivo do planejamento. Cada departamento deve ter um planejamento por ano. O cadastro inicial fica como rascunho.",target:".dp-create"},
  {title:"Selecionar um departamento",description:"A lista lateral reúne os planejamentos cadastrados. Selecione a área que deseja acompanhar para consultar suas previsões e indicadores.",target:".dp-list"},
  {title:"Cadastrar previsões mensais",description:"Adicione cada previsão por competência, tipo (receita ou despesa), categoria, descrição e valor. Separe categorias diferentes para que a análise de desvios seja útil.",target:".dp-add"},
  {title:"Comparar previsto e realizado",description:"A tabela apresenta os valores previstos e as movimentações confirmadas associadas ao departamento. Para alimentar o realizado, classifique a movimentação na Gestão Financeira com o departamento e a categoria/atividade correspondentes.",target:".dp-table-wrap",tip:"O vínculo automático do realizado ainda depende da qualidade da classificação nos lançamentos; revise os valores antes de usar em relatórios."},
  {title:"Enviar e aprovar",description:"Use Enviar para aprovação quando o orçamento estiver revisado. A Vice-Presidência pode aprovar ou devolver para ajustes. A situação do planejamento fica visível no cabeçalho.",target:".dp-actions"},
  {title:"Acompanhar os desvios",description:"Compare os valores previstos e realizados por competência e categoria. Investigue diferenças e registre justificativas nas movimentações e nos controles de acompanhamento da área.",target:".dp-kpis"}
 ]},

 "/agenda":{title:"Agenda e Calendário da VP",intro:"Centralize reuniões, eventos, prazos e compromissos importantes da Vice-Presidência.",steps:[
  {title:"Visão mensal",description:"O calendário apresenta o mês selecionado. Use as setas para navegar entre os meses e o botão Hoje para retornar ao mês atual.",target:".agenda-calendar"},
  {title:"Selecionar um dia",description:"Clique em uma data para consultar os compromissos daquele dia no painel lateral. Os marcadores mostram quantos compromissos estão cadastrados em cada data.",target:".agenda-days"},
  {title:"Cadastrar compromisso",description:"Clique em Novo compromisso e informe título, categoria, início, término opcional, responsável, local ou link e descrição. Marque Dia inteiro quando não houver horário específico.",target:".agenda-form"},
  {title:"Categorias e informações",description:"Use categorias como reunião, prazo, evento, financeiro e contrato para organizar os compromissos. Inclua local ou link para facilitar a participação e o responsável pelo acompanhamento.",target:".agenda-fields"},
  {title:"Acompanhar o dia",description:"No painel Compromissos do dia, confira horário, categoria, descrição, local e responsável. Use o filtro para visualizar apenas uma categoria.",target:".agenda-day-panel"},
  {title:"Concluir ou cancelar",description:"Quando a atividade terminar, marque Concluir. Se deixar de acontecer, marque Cancelar. Os registros permanecem no histórico da agenda e não são apagados.",target:".agenda-event-actions"},
  {title:"Próximos compromissos",description:"A seção Próximos compromissos mostra os itens agendados mais próximos. Clique em um deles para abrir a data correspondente no calendário.",target:".agenda-upcoming"},
  {title:"Integração com outros módulos",description:"A agenda centraliza manualmente os compromissos cadastrados nesta primeira versão. A integração automática com vencimentos de contratos, reembolsos, eventos e tarefas ainda será desenvolvida; não considere que esses prazos já são importados automaticamente.",target:".agenda-footnote",tip:"Até a integração automática ser implementada, cadastre aqui os prazos importantes que precisam de acompanhamento."}
 ]},

 "/compras":{title:"Compras e Solicitações",intro:"Acompanhe o pedido de compra desde a justificativa até a entrega e a conciliação financeira.",steps:[
  {title:"Enviar uma solicitação",description:"Informe o item, departamento, solicitante, valor estimado, prioridade e data de necessidade. A justificativa deve explicar por que a compra é necessária e qual o impacto de não realizá-la.",target:".buy-create"},
  {title:"Localizar e acompanhar pedidos",description:"Use a busca e o filtro para localizar solicitações por item, departamento, código ou situação. Selecione um pedido para consultar seus dados e valores.",target:".buy-list"},
  {title:"Comparar orçamentos",description:"Cadastre cada fornecedor, valor, prazo de entrega e link do orçamento. Compare as opções antes de encaminhar a decisão; registre observações que expliquem a escolha.",target:".buy-quotes"},
  {title:"Analisar e aprovar",description:"A Vice-Presidência pode colocar o pedido em análise, aprovar ou recusar. Informe o valor aprovado e registre observações para manter a decisão documentada.",target:".buy-action-row"},
  {title:"Acompanhar compra e entrega",description:"Após a aprovação, atualize as etapas para Em compra, Pedido realizado e Recebida. Só confirme o recebimento quando os itens tiverem sido conferidos.",target:".buy-detail"},
  {title:"Conciliação financeira",description:"Depois que o pagamento estiver registrado e confirmado na Gestão Financeira, vincule a movimentação existente. O sistema confere tipo, situação, departamento e valor e não cria um segundo lançamento.",target:".buy-linked",tip:"A vinculação exige permissão de conciliação financeira. Se a movimentação não aparecer ou não corresponder aos dados, revise o lançamento antes de relacionar."},
  {title:"Histórico e rastreabilidade",description:"Consulte o histórico para acompanhar envio, orçamentos, decisões, mudanças de etapa e vínculo financeiro. Os registros ajudam a preservar a justificativa e a responsabilidade por cada ação.",target:".buy-history"}
 ]},

 "/conhecimento":{title:"Gestão do Conhecimento e Transição",intro:"Preserve procedimentos, decisões e aprendizados e organize a passagem de responsabilidades para a próxima gestão.",steps:[
  {title:"Biblioteca de conhecimento",description:"A biblioteca reúne procedimentos, processos, aprendizados, decisões, manuais e referências. Use a busca para localizar conteúdos por título, área, tipo ou palavra-chave.",target:".knowledge-main"},
  {title:"Registrar procedimento ou aprendizado",description:"Preencha título, tipo, área, responsável, resumo e conteúdo. Descreva etapas e critérios de forma clara para que outra integrante consiga executar a atividade sem depender apenas de explicações verbais.",target:".knowledge-form"},
  {title:"Manter conteúdos atualizados",description:"Revise os registros quando houver mudança de processo. Use Ativo para conteúdos vigentes, Em revisão quando precisarem de conferência e Arquivado quando deixarem de ser aplicáveis.",target:".knowledge-detail"},
  {title:"Checklist de transição",description:"Na aba Transição de gestão, cadastre atividades, pendências e entregas que precisam ser concluídas ou repassadas. Inclua área, descrição, responsáveis atual e futuro, prazo e prioridade.",target:".handover-layout"},
  {title:"Acompanhar o repasse",description:"Atualize cada item para Pendente, Em andamento, Concluído ou Repassado. Registre responsáveis com clareza e confirme que a próxima gestão recebeu os documentos e orientações necessários.",target:".handover-list"},
  {title:"Preparar a próxima gestão",description:"Antes do encerramento do mandato, revise itens pendentes, conteúdos em revisão e responsabilidades sem sucessora definida. O módulo organiza a memória institucional; a conferência final do repasse deve ser feita pela equipe.",target:".knowledge-wrap"}
 ]},
 "/riscos":{title:"Gestão de Riscos e Conformidade",intro:"Registre ameaças, avalie criticidade e acompanhe planos de resposta.",steps:[
  {title:"Mapa de riscos",description:"Consulte os riscos cadastrados e os indicadores de acompanhamento. O módulo é destinado à gestão da Vice-Presidência.",target:".content"},
  {title:"Registrar um risco",description:"Informe título, categoria, área afetada, responsável e prazo. Descreva o evento de risco com clareza, sem misturar causas, consequências e ações.",target:".panel"},
  {title:"Avaliar probabilidade e impacto",description:"Atribua notas de 1 a 5 para probabilidade e impacto. A criticidade é calculada pela multiplicação das duas notas: 15 a 25 crítico, 8 a 14 alto, 4 a 7 moderado e 1 a 3 baixo.",target:".content"},
  {title:"Plano de resposta e evidências",description:"Registre as medidas previstas no plano de ação e mantenha evidências ou observações úteis para acompanhar a resposta.",target:".content"},
  {title:"Atualizar situação",description:"Altere a situação conforme o andamento: identificado, em tratamento, monitoramento, resolvido ou aceito. Atualize o registro quando houver mudança relevante.",target:".content"}
 ]},

};
export default function ModuleGuide(){
 const pathname=usePathname();
 const config=guides[pathname];
 const [open,setOpen]=useState(false),[index,setIndex]=useState(0),[highlight,setHighlight]=useState<Element|null>(null);
 const storageKey=useMemo(()=> "vp-module-guide-v1:"+pathname,[pathname]);
 useEffect(()=>{setOpen(false);setIndex(0);},[pathname]);
 useEffect(()=>{
  if(!open||!config)return;
  const selector=config.steps[index]?.target;
  const element=selector?document.querySelector(selector):null;
  highlight?.classList.remove("vp-tour-highlight");
  setHighlight(element);
  if(element){element.classList.add("vp-tour-highlight");element.scrollIntoView({behavior:"smooth",block:"center"});}
  return()=>{element?.classList.remove("vp-tour-highlight");};
 },[open,index,pathname,config,highlight]);
 if(!config)return null;
 const step=config.steps[index];
 function close(){setOpen(false);setHighlight(null);}
 return <><button type="button" className="module-guide-launcher" onClick={()=>{setIndex(0);setOpen(true);}}>✦ Tutorial deste módulo</button>{open&&<div className="module-guide-backdrop"><section className="module-guide-dialog" role="dialog" aria-modal="true" aria-labelledby="module-guide-title"><header><div><span>GUIA INTERATIVO · FARMÁCIA JR.</span><small>{config.title}</small></div><button type="button" aria-label="Fechar tutorial" onClick={close}>×</button></header><div className="module-guide-progress"><i style={{width:((index+1)/config.steps.length*100)+"%"}}/></div><div className="module-guide-body"><span className="eyebrow">ETAPA {index+1} DE {config.steps.length}</span><h2 id="module-guide-title">{step.title}</h2><p>{step.description}</p>{step.tip&&<aside>{step.tip}</aside>}<small className="module-guide-intro">{config.intro}</small></div><footer><button type="button" className="secondary-button" onClick={close}>Sair do tutorial</button><div><button type="button" className="secondary-button" disabled={index===0} onClick={()=>setIndex(v=>Math.max(0,v-1))}>Voltar</button><button type="button" className="primary-button" onClick={()=>index===config.steps.length-1?close():setIndex(v=>Math.min(config.steps.length-1,v+1))}>{index===config.steps.length-1?"Concluir":"Próximo"}</button></div></footer></section></div>}</>;
}
