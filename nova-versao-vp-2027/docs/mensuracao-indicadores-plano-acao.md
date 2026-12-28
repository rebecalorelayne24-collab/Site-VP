# Plano de mensuração dos indicadores — Gestão 2027

Este documento define onde cada indicador nasce, como deve ser calculado e o que falta integrar. A primeira entrega cadastrou a origem e o critério de mensuração no Painel Executivo. **Nenhum indicador foi marcado como automático nesta etapa**: os dados precisam ser validados e as integrações construídas no módulo de origem antes de ativar cálculo automático.

## Critérios por indicador

| Código | Módulo de origem | Critério de mensuração |
|---|---|---|
| FIN01 | Gestão Financeira + Planejamento Departamental | Desvio absoluto entre realizado e previsto por categoria/competência; justificar acima de 10%. |
| FIN02 | Gestão Financeira | Receitas confirmadas menos despesas confirmadas no semestre e ano; justificar meses negativos. |
| FIN03 | Gestão Financeira · Reservas e Fundos | Saldo da reserva de segurança, meta de R$ 20.000 e histórico de uso/recomposição. |
| FIN04 | Gestão Financeira · Contas e Fluxo de Caixa | Saldo disponível dividido pela média mensal de despesas fixas; meses de cobertura. |
| FIN05 | Gestão Financeira · Reservas e Fundos | Saldo da reserva da gestão seguinte contra marcos de R$ 2.500 e R$ 5.000. |
| FIN06 | Gestão Financeira · Relatórios | Data de entrega do relatório mensal contra o 10º dia útil. |
| FIN07 | Gestão Financeira · Reservas e Fundos | 10% do excedente elegível após despesas e reservas obrigatórias; acompanhar aplicação. |
| EVT01 | Planejamento de Eventos | Desvio percentual entre despesas realizadas e orçamento aprovado por evento. |
| EVT02 | Planejamento de Eventos | Ponto de equilíbrio calculado e aprovado antes do primeiro compromisso com fornecedor. |
| EVT03 | Planejamento de Eventos + Gestão Financeira | Resultado e margem realizados versus planejados no fechamento. |
| EVT04 | Planejamento de Eventos | Comparação de margem e resultado entre edições do mesmo evento. |
| EVT05 | Planejamento de Eventos | Eventos com planejamento aprovado e prestação de contas em até cinco dias úteis. |
| SRV01 | Precificação | Margem de contribuição por serviço a partir de receita e custos variáveis; meta inicial de 30%. |
| SRV02 | Precificação + Gestão de Contratos + Gestão Financeira | Projetos com resultado positivo dividido pelo total de projetos concluídos. |
| SRV03 | Precificação + Tarefas e Processos | Prazo entre conclusão do serviço e avaliação; percentual avaliado em até cinco dias úteis. |
| SRV04 | Gestão Financeira + Gestão de Contratos | Receita da maior solução dividida pela receita total semestral; limite de 50%. |
| SRV05 | Gestão Financeira + Planejamento de Eventos | Receita de eventos dividida pela receita total; reduzir de 83% para até 70%. |
| SRV06 | Precificação + Gestão Financeira | Margem média semestral dos serviços versus semestre anterior. |
| DEP01 | Planejamento Financeiro dos Departamentos | Departamentos com planejamento aprovado dividido pelo total elegível; meta de 90% até o fim do 1º trimestre. |
| DEP02 | Planejamento Financeiro dos Departamentos | Desvio percentual entre orçamento e realizado por departamento; limite de 10%. |
| DEP03 | Tarefas e Processos | Solicitações respondidas em até dez dias úteis dividido pelo total recebido. |
| DEP04 | Gestão e Desenvolvimento da Equipe | Presenças registradas dividido pelo total esperado nas reuniões mensais; meta de 80%. |
| EQP01 | Gestão e Desenvolvimento da Equipe | Reuniões individuais realizadas dividido pelo total previsto no mês; RID atualizado. |
| EQP02 | Gestão e Desenvolvimento da Equipe + Tarefas e Processos | Planejamentos mensais entregues no prazo dividido pelo total de integrantes. |
| EQP03 | Gestão e Desenvolvimento da Equipe | Acompanhar carga de tarefas por integrante e sinalizar sobrecarga por mais de dois meses sem redistribuição. |
| EQP04 | Gestão e Desenvolvimento da Equipe | Média das respostas válidas da pesquisa de satisfação. |
| DOC01 | Gestão Financeira + Gestão Documental | Movimentações com comprovante arquivado e controle fechado até o 5º dia útil dividido pelo total. |
| DOC02 | Gestão Documental + Tarefas e Processos | Conferir marcos do manual no 3º, 6º e 12º meses. |
| DOC03 | Tarefas e Processos | Entregas concluídas dentro do prazo dividido pelo total previsto no calendário. |
| DOC04 | Reembolsos | Pedidos completos com decisão em até cinco dias úteis dividido pelo total de pedidos completos. |
| EDU01 | Academia da VP + Gestão e Desenvolvimento da Equipe | Pesquisa de compreensão dos critérios de gastos; percentual de respostas positivas. |
| EDU02 | Gestão Financeira | Despesas dentro do fluxo previsto dividido pelo total de despesas analisadas. |
| EDU03 | Academia da VP + Gestão e Desenvolvimento da Equipe | Presença nas ATPs e contagem de newsletters; metas de 60% e seis edições. |
| EDU04 | Academia da VP | Capacitações concluídas entre as seis previstas. |
| EDU05 | Gestão e Desenvolvimento da Equipe | Nota média de reconhecimento na escala de 1 a 5. |
| TRV01 | Planejamento Financeiro dos Departamentos + Planejamento de Eventos | Orçamento conjunto do projeto de impacto/projeto âncora aprovado até o fim do 1º trimestre. |
| TRV02 | Gestão de Contratos + Precificação | Início documentado da modelagem financeira de contratos/projetos colaborativos até o 3º mês. |
| TRV03 | Gestão Financeira · Reservas e Fundos | Recursos de D&I e participação no MEJ previstos no Fundo e percentual aplicado até o fim. |
| TRV04 | Gestão de Contratos + Precificação | Taxa de coleta e nota CSAT em cada um dos 12 relatórios mensais; cruzar nota e margem no semestre. |

## Sequência de integração

1. **Gestão Financeira e Planejamento Departamental:** previsto x realizado, resultado, reservas, cobertura de caixa e orçamento por área.
2. **Eventos:** orçamento aprovado, ponto de equilíbrio, despesas, receitas, fechamento e prazo de prestação de contas.
3. **Precificação e Contratos:** margem por serviço, resultado de projetos, concentração de receita, avaliações e CSAT.
4. **Reembolsos:** tempo entre recebimento de pedido completo e decisão.
5. **Tarefas e Processos:** solicitações respondidas, entregas no prazo, calendário e manual de procedimentos.
6. **Equipe e Academia:** reuniões individuais, planejamento mensal, carga de trabalho, satisfação, presença, reconhecimento e capacitações.
7. **Painel Executivo:** consumir resultados com período, numerador, denominador, evidência, data de atualização e estado de validação.

## Regras de qualidade

- Não misturar previsão com realizado nem rascunhos/estornos com movimentações confirmadas.
- Definir claramente competência, unidade, numerador, denominador, fonte e responsável por indicador percentual.
- Métricas de percepção (satisfação, reconhecimento, compreensão e CSAT) precisam de pesquisa e regra de anonimização/contagem; não podem ser inferidas de registros financeiros.
- Prazos em dias úteis precisam de calendário de feriados e regra de início/fim do prazo.
- Indicadores transversais devem registrar participação das áreas parceiras.
- O Painel Executivo só deve substituir a conferência manual quando a integração tiver sido testada e validada.

## Estado desta entrega

- Criado o módulo de Planejamento Financeiro dos Departamentos com cadastro de orçamento anual e previsões mensais.
- O realizado é buscado a partir de movimentações confirmadas vinculadas ao departamento e categoria financeira correspondente.
- Os 39 indicadores receberam módulo(s) de origem e critério de mensuração no banco e no Painel Executivo.
- As integrações automáticas dos indicadores nos módulos de origem ainda são etapas de desenvolvimento; por enquanto, a forma de mensuração está documentada e a atualização do Painel Executivo permanece manual.
