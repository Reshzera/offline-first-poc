# Offline-first Notes (POC)

Pequena POC React + TS + Vite demonstrando CRUD de notas totalmente local com fila de sincronização (outbox) para um servidor simulado.

## Como rodar
1) Instale dependências: `npm install`
2) Ambiente dev: `npm run dev`
3) Build: `npm run build` e `npm run preview`

## Visão offline-first
- **Fonte da verdade local**: notas vivem em IndexedDB (`notes`). Toda ação de criação/edição/remoção grava primeiro localmente.
- **Fila de sincronização**: cada operação enfileira um item em `outbox` (deduplicação por `noteId`). A UI mostra o tamanho da fila.
- **Sync manual/automático**: botão `Sync` processa a fila chamando um servidor simulado em memória (`mockServer`). Quando o navegador volta a ficar online, dispara sync automático. Sucesso remove item da outbox e marca nota como `synced`; falha mantém item e marca nota como `error`.
- **Offline real**: CRUD funciona offline; sincronização só toca rede quando solicitada/online. Dados permanecem em IndexedDB mesmo após reload.

## Trade-offs e próximos passos
- Probabilidade fixa de falha (20%) no servidor simulado; poderia ser configurável e com retries exponenciais.
- Sem autenticação nem multiusuário; versão local simples (`version` incremental) não resolve conflitos complexos.
- Deduplicação básica remove itens anteriores do mesmo `noteId`; poderia agrupar por operação (p.ex., manter um delete por último).
- UI minimalista; caberia histórico de sync, logs e indicadores por nota mais ricos.
