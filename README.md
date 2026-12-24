# LUCAS MOVE

App pessoal (PWA, pt-BR) de musculação pesada com progressão de carga, corrida, RUN CHALLENGE e ABS CHALLENGE.

- **App:** https://ammandaamr-dev.github.io/lucas-move/
- **Frontend:** React + Vite em `web/`, publicado no GitHub Pages pelo workflow `.github/workflows/pages.yml`.
- **Backend:** Supabase (tabelas com prefixo `lm_`, RLS por usuário) em `supabase/migrations/`.
- **Geração semanal:** Edge Function `supabase/functions/lm-generate`, chamada de hora em hora pelo `pg_cron`; renova a semana às 00h de segunda no fuso de cada usuário, mesmo com o app fechado. A IA (Claude, saída JSON estruturada) propõe o plano e o validador determinístico em `shared/engine.js` decide; sem chave de IA, o plano é gerado por regras. Se tudo falhar, um plano seguro é publicado e o sistema tenta de novo.
- **Treino fixo:** `shared/fixed.js` define a semana fixa (segunda a sexta). Enquanto `FIXED_WEEK` existir, a renovação de segunda repete esse treino em vez de usar a IA ou as regras; só as cargas sugeridas, a corrida e as metas dos desafios mudam. Para voltar à geração automática, defina `FIXED_WEEK = null`.
- **Código compartilhado:** `shared/` (catálogo, datas, motor, treino fixo). Depois de alterar, copie para `supabase/functions/lm-generate/shared/` e publique a função de novo.

## Desenvolvimento

```bash
npm install
npm test        # motor, validação, datas e calendário
npm run dev     # app local
npm run build   # gera dist/
```

A chave da IA fica só no servidor, como segredo `ANTHROPIC_API_KEY` das Edge Functions do Supabase. O modelo pode ser trocado pelo segredo `LM_AI_MODEL`. O app usa apenas a chave pública (publishable) do Supabase.
