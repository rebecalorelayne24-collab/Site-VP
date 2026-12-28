-- Metas estratégicas do Plano de Ação da Vice-Presidência 2027
create table if not exists public.vp_metas_plano_acao (
 id uuid primary key default gen_random_uuid(),
 codigo text not null unique,
 frente text not null,
 titulo text not null,
 meta text not null,
 frequencia text not null default 'Por marco',
 responsavel text not null default 'Vice-Presidência',
 prazo text not null default 'Ao longo da gestão',
 transversal boolean not null default false,
 valor_atual text not null default '',
 progresso integer not null default 0 check (progresso between 0 and 100),
 status text not null default 'nao_iniciada' check (status in ('nao_iniciada','em_andamento','concluida','atrasada','pausada')),
 observacoes text not null default '',
 atualizado_por uuid,
 atualizado_em timestamptz not null default now()
);
create table if not exists public.vp_metas_plano_acao_historico (
 id uuid primary key default gen_random_uuid(),
 meta_id uuid not null references public.vp_metas_plano_acao(id) on delete cascade,
 valor_anterior text not null default '',
 valor_novo text not null default '',
 progresso_anterior integer not null default 0,
 progresso_novo integer not null default 0,
 status_anterior text not null default 'nao_iniciada',
 status_novo text not null default 'nao_iniciada',
 observacoes text not null default '',
 ator_user_id uuid not null,
 ocorrido_em timestamptz not null default now()
);
alter table public.vp_metas_plano_acao enable row level security;
alter table public.vp_metas_plano_acao_historico enable row level security;
drop policy if exists vp_metas_plano_acao_admin on public.vp_metas_plano_acao;
create policy vp_metas_plano_acao_admin on public.vp_metas_plano_acao for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
drop policy if exists vp_metas_plano_acao_historico_admin on public.vp_metas_plano_acao_historico;
create policy vp_metas_plano_acao_historico_admin on public.vp_metas_plano_acao_historico for all to authenticated using (vp_is_admin()) with check (vp_is_admin());
grant select, insert, update, delete on public.vp_metas_plano_acao to authenticated;
grant select, insert on public.vp_metas_plano_acao_historico to authenticated;
insert into public.vp_metas_plano_acao (codigo,frente,titulo,meta,frequencia,responsavel,prazo,transversal) values
('FIN01','Planejamento Financeiro Institucional','Previsto x realizado','Desvio de até 10% por categoria; justificar desvios superiores.','Mensal','Assessora de Finanças','Mensal',false),
('FIN02','Planejamento Financeiro Institucional','Resultado acumulado','Resultado positivo no semestre e no ano; explicar meses negativos no relatório.','Mensal','Vice-Presidente','Semestral e anual',false),
('FIN03','Planejamento Financeiro Institucional','Reserva de segurança','Saldo mínimo de R$ 20.000,00; 100% dos usos registrados e recompostos.','Mensal','Vice-Presidente','Contínuo',false),
('FIN04','Planejamento Financeiro Institucional','Cobertura de caixa','Reserva cobrindo ao menos 12 meses de despesas fixas.','Mensal','Assessora de Finanças','Contínuo',false),
('FIN05','Planejamento Financeiro Institucional','Reserva da gestão seguinte','R$ 2.500,00 até o 6º mês e R$ 5.000,00 ao fim da gestão.','Trimestral','Vice-Presidente','6º e 12º mês',false),
('FIN06','Planejamento Financeiro Institucional','Relatório mensal à Direx','Entrega até o 10º dia útil em 12 de 12 meses.','Mensal','Vice-Presidente','12 meses',false),
('FIN07','Planejamento Financeiro Institucional','Fundo de Desenvolvimento e Reconhecimento','Percentual inicial de 10% dos excedentes, calibrado nos primeiros 60 dias; 100% do valor destinado aplicado até o fim da gestão.','Semestral','Vice-Presidente','60 dias e 12º mês',false),
('EVT01','Planejamento Financeiro de Eventos','Desvio orçamentário dos eventos','Até 10% por evento; justificar desvios superiores.','Por evento','Responsável pelo evento','Cada evento',false),
('EVT02','Planejamento Financeiro de Eventos','Ponto de equilíbrio','Calculado e aprovado em 100% dos eventos antes de assumir compromissos com fornecedores.','Por evento','Responsável pelo evento','Antes de cada evento',false),
('EVT03','Planejamento Financeiro de Eventos','Resultado e margem dos eventos','Resultado líquido e margem iguais ou superiores aos planejados, sem prejuízo não previsto.','Por evento','Responsável pelo evento','Após cada evento',false),
('EVT04','Planejamento Financeiro de Eventos','Evolução entre edições','Margem positiva e igual ou superior à da edição anterior.','Semestral','Vice-Presidente','Semestral',false),
('EVT05','Planejamento Financeiro de Eventos','Cumprimento do processo de eventos','100% com planejamento aprovado previamente e prestação de contas em até 5 dias úteis.','Por evento','Vice-Diretora','Cada evento',false),
('SRV01','Inteligência Financeira de Serviços','Margem de contribuição','Igual ou superior a 30%, valor inicial a calibrar nos primeiros 60 dias; serviços abaixo seguem para revisão.','Por serviço','Vice-Presidente','60 dias e contínuo',false),
('SRV02','Inteligência Financeira de Serviços','Resultado por serviço','Resultado positivo em pelo menos 90% dos projetos.','Semestral','Vice-Presidente','Semestral',false),
('SRV03','Inteligência Financeira de Serviços','Prazo de avaliação financeira','Avaliar 90% dos serviços em até 5 dias úteis após conclusão.','Por serviço','Assessora de Finanças','Contínuo',false),
('SRV04','Inteligência Financeira de Serviços','Concentração de receita por solução','Nenhuma solução acima de 50% da receita semestral.','Semestral','Vice-Presidente','Semestral',false),
('SRV05','Inteligência Financeira de Serviços','Participação de eventos na receita','Reduzir de 83% para no máximo 70% ao fim da gestão.','Trimestral','Vice-Presidente e Comercial','12º mês',false),
('SRV06','Inteligência Financeira de Serviços','Evolução da rentabilidade','Margem média semestral igual ou superior à do semestre anterior.','Semestral','Vice-Presidente','Semestral',false),
('DEP01','Acompanhamento Financeiro Departamental','Planejamento financeiro departamental','Pelo menos 90% das áreas com planejamento financeiro aprovado até o fim do 1º trimestre.','Trimestral','Vice-Diretora','Fim do 1º trimestre',false),
('DEP02','Acompanhamento Financeiro Departamental','Planejado x realizado por área','Desvio de até 10% por área.','Trimestral','Assessora da área','Trimestral',false),
('DEP03','Acompanhamento Financeiro Departamental','Demandas respondidas','95% das solicitações respondidas em até 10 dias úteis.','Mensal','Vice-Presidente','Mensal',false),
('DEP04','Acompanhamento Financeiro Departamental','Participação nas reuniões departamentais','Presença mínima de 80% nas reuniões mensais.','Mensal','Assessora da área','Mensal',false),
('EQP01','Rotina, Autonomia e Protagonismo da Equipe','Reuniões individuais e RID','Ao menos 90% das reuniões individuais previstas no mês, com RID atualizado.','Mensal','Vice-Presidente','Mensal',false),
('EQP02','Rotina, Autonomia e Protagonismo da Equipe','Planejamento mensal da equipe','90% das integrantes entregando no prazo.','Mensal','Vice-Diretora','Mensal',false),
('EQP03','Rotina, Autonomia e Protagonismo da Equipe','Distribuição de carga','Nenhuma integrante sobrecarregada por mais de dois meses seguidos sem redistribuição.','Mensal','Vice-Diretora','Contínuo',false),
('EQP04','Rotina, Autonomia e Protagonismo da Equipe','Satisfação da equipe','Nota média igual ou superior a 4, em escala de 1 a 5.','Semestral','Vice-Presidente','Semestral',false),
('DOC01','Conformidade, Documentos e Continuidade Digital','Organização documental','95% das movimentações com comprovante arquivado e controles fechados até o 5º dia útil.','Mensal','Assessora de Documentação','Mensal',false),
('DOC02','Conformidade, Documentos e Continuidade Digital','Manual de Procedimentos','Estrutura básica no 3º mês, 100% dos processos no 6º mês e revisão geral no 12º.','Por marco','Assessora de Documentação','3º, 6º e 12º mês',false),
('DOC03','Conformidade, Documentos e Continuidade Digital','Prazos do calendário','Ao menos 95% das entregas dentro do prazo.','Mensal','Vice-Diretora','Mensal',false),
('DOC04','Conformidade, Documentos e Continuidade Digital','Prazo de decisão de reembolsos','Decisão final em até 5 dias úteis em ao menos 90% dos pedidos completos.','Mensal','Vice-Presidente','Mensal',false),
('EDU01','Educação Financeira, Pessoas e Reconhecimento','Compreensão dos fluxos financeiros','Ao menos 80% dos respondentes compreendendo os critérios de gastos.','Semestral','Assessora de Pessoas','Semestral',false),
('EDU02','Educação Financeira, Pessoas e Reconhecimento','Adesão ao fluxo de despesas','Ao menos 90% das despesas dentro do fluxo previsto.','Trimestral','Assessora de Documentação','Trimestral',false),
('EDU03','Educação Financeira, Pessoas e Reconhecimento','Participação nas ATPs e newsletters','Presença mínima de 60% dos membros nas ATPs e ao menos 6 newsletters no ano.','Bimestral','Assessora de Pessoas','Anual',false),
('EDU04','Educação Financeira, Pessoas e Reconhecimento','Capacitações','Ao menos 5 das 6 capacitações previstas, conforme disponibilidade financeira.','Bimestral','Assessora de Pessoas','Ao longo da gestão',false),
('EDU05','Educação Financeira, Pessoas e Reconhecimento','Reconhecimento','Nota média igual ou superior a 4, em escala de 1 a 5.','Semestral','Assessora de Pessoas','Semestral',false),
('TRV01','Metas Transversais','Projeto de Impacto — orçamento do projeto âncora','Estruturar orçamento de um projeto ou evento âncora que cumpra os requisitos da meta, em parceria com Projetos e Negócios.','Por marco','VP + Projetos e Negócios','Fim do 1º trimestre',true),
('TRV02','Metas Transversais','Contratos colaborativos','Iniciar modelagem financeira de projetos e contratos com outras EJs, em parceria com Negócios.','Por marco','VP + Negócios','3º mês',true),
('TRV03','Metas Transversais','D&I e participação no MEJ','Prever recursos no Fundo para inclusão e participação de membros; previsão até o 3º mês e 100% aplicada até o fim da gestão, em parceria com AR e CDI.','Por marco','VP + AR + CDI','3º e 12º mês',true),
('TRV04','Metas Transversais','Acompanhamento do CSAT','Incluir taxa de coleta e nota no relatório mensal e cruzar com a margem dos projetos no relatório semestral; indicador em 12 de 12 relatórios.','Mensal','VP + Comercial','12 meses',true)
on conflict (codigo) do nothing;