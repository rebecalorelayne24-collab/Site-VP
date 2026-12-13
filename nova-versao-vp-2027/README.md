# Sistema de Gestão da Vice-Presidência — 2027

Nova aplicação em desenvolvimento, isolada do sistema Streamlit atual.

## Estado atual
Esta pasta contém o primeiro esqueleto visual em Next.js. A tela inicial é apenas uma proposta de interface: ainda não há autenticação, banco de dados, dados reais nem integrações ativas.

## Decisões de arquitetura
- Aplicação web responsiva, preparada para evoluir como PWA.
- Next.js com App Router e TypeScript.
- Supabase/PostgreSQL e autenticação com MFA serão integrados em uma etapa posterior.
- Google Drive, Pipefy e Google Calendar serão conectados após validação técnica e definição de permissões.
- O sistema antigo e seu banco permanecem separados; nenhuma migração histórica é realizada nesta etapa.
- Segredos e credenciais devem ficar em variáveis de ambiente e nunca no repositório.

## Executar localmente
Requer Node.js 20.9 ou superior.

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Próximas etapas
1. Validar a identidade visual e a navegação.
2. Implementar autenticação segura para as cinco integrantes da VP.
3. Criar o modelo de dados e as permissões.
4. Desenvolver os módulos gradualmente.
5. Testar integrações e só então planejar a migração histórica.
