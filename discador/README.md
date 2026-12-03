# Discador da equipe

App web estático (HTML + JS, sem servidor) para o gestor distribuir listas de ligação entre corretores.

## Como funciona

1. **Gestor → Equipe:** cadastra o próprio WhatsApp, os corretores (nome que vai na abertura + WhatsApp) e os DDDs da região.
2. **Gestor → Nova lista:** sobe a planilha (.xlsx, .xls, .csv) ou cola as colunas. O app:
   - normaliza o telefone para +55, adiciona o 9º dígito, aceita número sem DDD (assume o DDD da região);
   - descarta inválidos e duplicados, sinaliza DDD fora da região e telefone fixo;
   - detecta nome que não é nome (apelido, empresa, "Sem nome") e usa a abertura sem nome ("Com quem eu falo?");
   - exclui números colados no campo "Não ligar" (leads em atendimento no Avante, pedidos de parar);
   - embaralha e distribui em rodízio; opcionalmente faz teste A/B de abertura.
3. Cada corretor recebe **um link no WhatsApp**. A lista viaja dentro do link (`#l=…`, compactada) e fica salva no celular dele.
4. **Corretor:** cada lead tem a abertura pronta ("Oi, [nome]? Aqui é [corretor] da Ápice. …") e botões **Ligar** (`tel:`), **WhatsApp** (`wa.me` com a mensagem escrita) e **SMS** (`sms:` com a mensagem). Depois de cada tentativa marca o resultado: não atendeu, avançou (com próximo passo), retorno, sem interesse (com motivo), número errado, pediu para parar.
   - Limite: 3 ligações em 2 dias por lead (configurável). Depois disso o lead encerra sem contato.
   - Aviso de horário depois das 20h.
5. **Enviar resultados ao gestor:** gera um link `#r=…` mandado pelo WhatsApp. O gestor abre o link no aparelho dele e o painel consolida.
6. **Gestor → Resultados:** por corretor, abertura A × B, com nome × sem nome, ligações por faixa horária, motivos de "não", próximo passo de quem avançou e exportação CSV (uma linha por tentativa).

## Privacidade

Nenhum dado de cliente fica no servidor nem neste repositório. O trecho depois do `#` do link não é enviado ao servidor; tudo fica no `localStorage` dos aparelhos. O link da lista contém nome e telefone dos leads: mande só para o corretor certo.

## Limites desta versão

- Sem login e sem banco: o painel só existe no aparelho em que o gestor gerou as listas e importou os resultados.
- Se o corretor limpar o navegador ou trocar de celular, perde o que não enviou.
- Próximo passo, se a equipe aderir: banco compartilhado (ex.: Supabase) para sincronizar em tempo real.

## Publicar

Vercel: Add New → Project → importar `studiocard2025/metodo-de-fu-pice` → **Root Directory: `discador`** → Framework: Other → Deploy. Sem build.

Leitor de Excel: SheetJS 0.18.5 em `vendor/` (Apache-2.0).
