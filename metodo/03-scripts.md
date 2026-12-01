# Scripts

Abertura padrão: "Aqui é Julio da Ápice". Mensagens curtas, uma pergunta por vez.

## Contato
- **T1 (ligação):** "Oi, [nome]? Aqui é Julio da Ápice. Você pediu informação do [empreendimento] agora há pouco, por isso liguei rápido. Tá buscando pra morar ou pra investir?"
- **T2:** "Oi [nome], aqui é Julio da Ápice. Te liguei sobre o [empreendimento]. Pra eu te mandar a opção certa: hoje você paga aluguel?"
- **T3 (áudio):** "Separei as unidades que ainda tem no [empreendimento]. Me fala se é pra morar que eu já te mando a simulação."
- **T4:** "Tentei te ligar de novo. Fica melhor amanhã às 10h ou às 15h? São 5 minutos."
- **T5:** "Olha como tá a obra essa semana [foto]. Quer que eu simule com a sua renda?"
- **T7:** "Não quero ficar te incomodando. Posso encerrar seu atendimento por aqui, ou ainda faz sentido conversar?" (em teste contra CVPA)

## Visita
- **V1:** "Pelo que você me falou, o [empreendimento] encaixa na parcela que você quer. Sábado às 10h ou domingo às 15h?"
- **V4:** "Imagino que surgiu alguma coisa. Remarco: quarta às 15h ou sábado às 10h?"

## Pós-chatbot (lote 1)
Use 1 dado que o cliente deu ao bot + 1 horário fechado. Nunca "ficou com alguma dúvida?".
- Escolheu casa modelo: "Vi que você quer conhecer a casa modelo. Sábado às 10h ou quarta às 15h?"
- Parou no orçamento: "Vi que você parou na parte do quanto daria por mês. Hoje vocês pagam aluguel? Me fala quanto que eu te mostro se a parcela fica perto."

## Objeções
| Objeção | Pergunta-guia |
| --- | --- |
| Preço | "Quando você diz que está caro, está comparando com o quê?" |
| Vou pensar | "O que você gostaria que estivesse diferente para se sentir confortável em avaliar a compra?" |
| Renda/financiamento | "Qual parte do financiamento gera mais insegurança para você?" |
| Localização | "O que é indispensável no dia a dia: trabalho, escola ou família perto?" |
| Concorrente | "O que você está usando como principal critério para comparar as opções?" |
| Idade (ex.: 69 anos) | "Com essa idade o financiamento sozinho fica mais curto. Comprar junto com um filho ou filha seria uma possibilidade?" (confirmar regra com correspondente) |
