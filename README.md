# Follow-up House Ápice

Método testável de follow-up para corretores da House da Ápice Incorporadora (RS).
Nasceu da tese "o segredo do volume no imobiliário é o follow-up" e foi reescrito
como hipóteses que podem ser derrubadas por dados.

> Follow-up não é o segredo, é o multiplicador. Ele multiplica velocidade do 1º contato,
> qualificação e oferta certa. Multiplicar zero dá zero.

## Estrutura

| Pasta | Conteúdo |
| --- | --- |
| `metodo/` | Hipóteses, cadência por etapa, scripts, CVPA, regras de parada, desenho do teste |
| `parametros/parametros.yaml` | Todos os parâmetros em um só lugar: campos, listas, limites, regras de recomendação |
| `planilha/` | Gerador da planilha (`build_planilha.py`) e modelo vazio `.xlsx` |
| `aprendizados/` | Leituras de lotes de conversas, anonimizadas |
| `rotina/` | Como funciona a análise diária |
| `discador/` | App web: gestor sobe planilha, distribui listas de ligação por corretor e mede resultados |

## Hipóteses em teste

| Id | Hipótese | Critério de rejeição |
| --- | --- | --- |
| H1 | Cadência completa (7 toques) gera ≥ 1,5x mais visitas que cadência curta (3 toques) | Visita A ≤ 1,0x Visita B com ≥ 20 leads por grupo |
| H2 | Velocidade do 1º contato pesa mais que insistência | Leads < 5 min não visitam ≥ 2x os de > 1 h |
| H3 | Mensagens CVPA (score 3–4) têm ≥ 1,5x mais resposta que cobrança (score 0–1) | Razão ≤ 1,0 com ≥ 20 mensagens de cada |
| H4 | O gargalo é a 1ª mensagem humana pós-chatbot, não o volume | A ser formalizado com o lote 2 |

## Regras de trabalho

- Separar fato, hipótese e interpretação.
- "Lead ruim" é variável de controle (origem + renda), não desculpa.
- Nada de urgência inventada, nada de mensagem após 20h, pedido de parar encerra tudo.
- Dados de clientes não entram neste repositório.

Autor: Julio Cardoso. Versão 1, dezembro de 2026.
