import sys, random, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule

# uso: python build_planilha.py saida.xlsx [sample]
out = sys.argv[1]
sample = len(sys.argv) > 2
N = 300
LAST = N + 1

HEAD = PatternFill("solid", fgColor="1F2A44")
INP = PatternFill("solid", fgColor="EEF3FB")
CALC = PatternFill("solid", fgColor="F2F2F2")
SUB = PatternFill("solid", fgColor="D9E1F2")
WH = Font(bold=True, color="FFFFFF")
B = Font(bold=True)
thin = Side(style="thin", color="BFBFBF")
BOX = Border(top=thin, bottom=thin, left=thin, right=thin)

lists = {
    "Origem": ["Portal", "Anúncio", "Plantão", "Indicação", "Outro"],
    "Empreendimento": ["Saint Louis", "Park Aurora", "Monte Serrano", "Park Lyra", "Park Poente", "Arty Park", "Outro"],
    "Renda": ["Até R$ 4 mil", "R$ 4–6 mil", "R$ 6–10 mil", "Acima de R$ 10 mil", "Não informada"],
    "SN": ["S", "N"],
    "Objeção": ["Preço", "Vou pensar", "Renda/financiamento", "Localização", "Concorrente", "Não revelada", "Nenhuma"],
    "Etapa": ["Sem resposta", "Resposta", "Qualificação", "Visita", "Proposta", "Venda", "Desqualificado"],
    "Grupo": ["A completa", "B curta"],
    "Faixa1": ["< 5 min", "5–60 min", "1–24 h", "> 24 h"],
    "Modo": ["Retomada", "Investigativo", "Consultivo", "Destravamento", "Condução", "Reativação"],
}
GUIA = [
    ("Preço", "Quando você diz que está caro, está comparando com o quê?"),
    ("Vou pensar", "O que você gostaria que estivesse diferente para se sentir confortável em avaliar a compra?"),
    ("Renda/financiamento", "Qual parte do financiamento gera mais insegurança para você?"),
    ("Localização", "O que é indispensável para você no dia a dia: trabalho, escola ou família perto?"),
    ("Concorrente", "O que você está usando como principal critério para comparar as opções?"),
    ("Não revelada", "O que faria você se sentir seguro para avançar?"),
    ("Retomada", "Fiquei pensando no que você comentou sobre [ponto]. Isso ainda é prioridade ou o cenário mudou?"),
    ("Investigativo", "O que você está tentando resolver com a compra, e por que isso é importante agora?"),
    ("Consultivo", "Além da parcela, vale olhar custo total e entrada. Quer que eu coloque dois cenários lado a lado?"),
    ("Condução", "Pelo que conversamos, faz sentido ver pessoalmente. [dia] às 10h ou às 15h?"),
    ("Reativação", "Faz um tempo que conversamos. Esse plano continua de pé ou suas prioridades mudaram?"),
    ("Pós-venda: pedir indicação", "Quem mais você conhece que hoje paga aluguel e pensa em sair dele?"),
    ("Destravamento", "Quando você diz isso, o que precisaria acontecer para se sentir seguro em avançar?"),
]

wb = Workbook()

# ---------- Como usar
ws0 = wb.active
ws0.title = "Como usar"
txt = [
    ("Planilha de Follow-up House Ápice v1", True),
    ("", False),
    ("1. Aba Registro: preencha só as colunas azuis (A a J), uma linha por lead, na ordem em que chegam.", False),
    ("2. Não pule linhas nem reordene: a linha define o grupo do teste (par = A cadência completa, ímpar = B cadência curta).", False),
    ("3. Atualize a coluna J (Etapa atingida) sempre que o lead avançar. Desqualificado conta como 'Resposta' no funil.", False),
    ("4. Colunas cinzas são calculadas. Não digite nelas.", False),
    ("5. Aba Funil: conversão por etapa, geral e por grupo.", False),
    ("6. Aba Leitura: taxas por origem, empreendimento, renda, velocidade, próximo passo e objeção, mais o veredito da hipótese.", False),
    ("", False),
    ("Grupo A: T1 a T7 na etapa de contato. Grupo B: só T1, T2 e T4; sem resposta, vai para nutrição.", False),
    ("Primeira leitura com 50 leads; decisão com 100 a 150. Mínimo de 20 leads por grupo para o veredito aparecer.", False),
    ("Campo 7 (Toques até 1ª resposta): quantos toques você fez até ele responder. Se nunca respondeu, o total feito.", False),
    ("", False),
    ("CVPA (Contexto, Valor, Pergunta, Avanço)", True),
    ("Registro: colunas T e U sugerem a próxima abordagem (um dos 6 modos) e uma pergunta-guia, a partir da etapa e da objeção.", False),
    ("Aba Toques (opcional, ~20 s por mensagem): registre cada follow-up enviado e marque S/N para C, V, P e A, e se respondeu.", False),
    ("Score 0–1 = Cobrança, 2 = Parcial, 3–4 = CVPA. A aba Leitura compara a taxa de resposta entre eles (hipótese H3).", False),
    ("Aba Base histórica: conversas antigas. Entram no funil como comparação, mas não no teste A/B.", False),
]
for i, (t, bold) in enumerate(txt, 1):
    c = ws0.cell(row=i, column=1, value=t)
    c.font = Font(bold=bold, size=14 if i == 1 else 11)
ws0.column_dimensions["A"].width = 120

# ---------- Listas (hidden)
wl = wb.create_sheet("Listas")
cols = {}
for j, (k, vals) in enumerate(lists.items(), 1):
    wl.cell(row=1, column=j, value=k).font = B
    for i, v in enumerate(vals, 2):
        wl.cell(row=i, column=j, value=v)
    L = wl.cell(row=1, column=j).column_letter
    cols[k] = f"Listas!${L}$2:${L}${len(vals)+1}"
gcol = len(lists) + 2
for i, (k, v) in enumerate(GUIA, 2):
    wl.cell(row=i, column=gcol, value=k); wl.cell(row=i, column=gcol + 1, value=v)
gL1 = wl.cell(row=1, column=gcol).column_letter; gL2 = wl.cell(row=1, column=gcol + 1).column_letter
wl.cell(row=1, column=gcol, value="Chave").font = B
wl.cell(row=1, column=gcol + 1, value="Pergunta-guia").font = B
GUIA_RNG = f"Listas!${gL1}$2:${gL2}${len(GUIA)+1}"
wl.sheet_state = "hidden"

# ---------- Registro
ws = wb.create_sheet("Registro", 1)
headers = [
    "Data de entrada", "Lead", "Origem", "Empreendimento", "Renda familiar",
    "Min até 1º contato", "Toques até 1ª resposta", "Próximo passo agendado (S/N)",
    "Objeção principal", "Etapa atingida",
    "Grupo teste", "Nível etapa", "Faixa 1º contato", "Respondeu", "Qualificou",
    "Visitou", "Proposta", "Venda", "Completo",
    "Próxima abordagem (CVPA)", "Pergunta-guia",
]
widths = [13, 18, 12, 16, 18, 11, 11, 13, 19, 15, 12, 8, 12, 10, 10, 9, 9, 8, 9, 18, 60]
for j, h in enumerate(headers, 1):
    c = ws.cell(row=1, column=j, value=h)
    c.font = WH
    c.fill = HEAD if j <= 10 else PatternFill("solid", fgColor="595959")
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    ws.column_dimensions[c.column_letter].width = widths[j - 1]
ws.row_dimensions[1].height = 45
ws.freeze_panes = "C2"

def dv(rng, src, title):
    d = DataValidation(type="list", formula1=src, allow_blank=True)
    d.error = "Escolha um valor da lista."
    d.errorTitle = title
    ws.add_data_validation(d)
    d.add(rng)

dv(f"C2:C{LAST}", cols["Origem"], "Origem")
dv(f"D2:D{LAST}", cols["Empreendimento"], "Empreendimento")
dv(f"E2:E{LAST}", cols["Renda"], "Renda")
dv(f"H2:H{LAST}", cols["SN"], "Próximo passo")
dv(f"I2:I{LAST}", cols["Objeção"], "Objeção")
dv(f"J2:J{LAST}", cols["Etapa"], "Etapa")
dnum = DataValidation(type="whole", operator="between", formula1="0", formula2="100000", allow_blank=True)
ws.add_data_validation(dnum); dnum.add(f"F2:G{LAST}")
ddate = DataValidation(type="date", operator="greaterThan", formula1="44927", allow_blank=True)
ws.add_data_validation(ddate); ddate.add(f"A2:A{LAST}")

etapa6 = cols["Etapa"].replace("$8", "$7")
for r in range(2, LAST + 1):
    for j in range(1, 11):
        c = ws.cell(row=r, column=j); c.fill = INP; c.border = BOX
    ws.cell(row=r, column=1).number_format = "DD/MM/YYYY"
    f = {
        11: f'=IF(B{r}="","",IF(MOD(ROW(),2)=0,"A completa","B curta"))',
        12: f'=IF(J{r}="","",IF(J{r}="Desqualificado",2,MATCH(J{r},{etapa6},0)))',
        13: f'=IF(F{r}="","",IF(F{r}<5,"< 5 min",IF(F{r}<=60,"5–60 min",IF(F{r}<=1440,"1–24 h","> 24 h"))))',
        14: f'=IF(L{r}="","",IF(L{r}>=2,1,0))',
        15: f'=IF(L{r}="","",IF(L{r}>=3,1,0))',
        16: f'=IF(L{r}="","",IF(L{r}>=4,1,0))',
        17: f'=IF(L{r}="","",IF(L{r}>=5,1,0))',
        18: f'=IF(L{r}="","",IF(L{r}>=6,1,0))',
        19: f'=IF(B{r}="","",IF(COUNTA(A{r}:J{r})=10,1,0))',
        20: (f'=IF(J{r}="","",IF(J{r}="Venda","Pós-venda: pedir indicação",IF(J{r}="Desqualificado","Reativação",'
             f'IF(J{r}="Sem resposta",IF(AND(ISNUMBER(A{r}),TODAY()-A{r}>14),"Reativação","Retomada"),'
             f'IF(I{r}="Concorrente","Consultivo",IF(AND(I{r}<>"",I{r}<>"Nenhuma",I{r}<>"Não revelada"),"Destravamento",'
             f'IF(OR(J{r}="Resposta",I{r}="Não revelada"),"Investigativo","Condução")))))))'),
        21: (f'=IF(T{r}="","",IFERROR(VLOOKUP(IF(AND(I{r}<>"",I{r}<>"Nenhuma",T{r}<>"Retomada",T{r}<>"Reativação",T{r}<>"Pós-venda: pedir indicação"),I{r},T{r}),{GUIA_RNG},2,0),""))'),
    }
    for j, v in f.items():
        c = ws.cell(row=r, column=j, value=v); c.fill = CALC; c.border = BOX
        c.alignment = Alignment(horizontal="center")

R = lambda col: f"Registro!${col}$2:${col}${LAST}"

# ---------- Toques (registro de cada mensagem: teste do CVPA)
wt = wb.create_sheet("Toques")
th = ["Data", "Lead", "Modo usado", "C Contexto", "V Valor", "P Pergunta", "A Avanço",
      "Respondeu (S/N)", "Score CVPA", "Qualidade"]
for j, h in enumerate(th, 1):
    c = wt.cell(row=1, column=j, value=h); c.font = WH
    c.fill = HEAD if j <= 8 else PatternFill("solid", fgColor="595959")
    c.alignment = Alignment(wrap_text=True, horizontal="center", vertical="center")
    wt.column_dimensions[c.column_letter].width = [11, 18, 15, 9, 9, 9, 9, 11, 9, 14][j-1]
wt.row_dimensions[1].height = 32
wt.freeze_panes = "C2"
TL = 1001
for col, src in (("C", cols["Modo"]), ("D", cols["SN"]), ("E", cols["SN"]), ("F", cols["SN"]), ("G", cols["SN"]), ("H", cols["SN"])):
    d = DataValidation(type="list", formula1=src, allow_blank=True); wt.add_data_validation(d); d.add(f"{col}2:{col}{TL}")
for r in range(2, TL + 1):
    for j in range(1, 9):
        c = wt.cell(row=r, column=j); c.fill = INP; c.border = BOX
    wt.cell(row=r, column=1).number_format = "DD/MM/YYYY"
    c = wt.cell(row=r, column=9, value=f'=IF(B{r}="","",COUNTIF(D{r}:G{r},"S"))'); c.fill = CALC; c.border = BOX
    c = wt.cell(row=r, column=10, value=f'=IF(I{r}="","",IF(I{r}<=1,"Cobrança",IF(I{r}<=2,"Parcial","CVPA")))'); c.fill = CALC; c.border = BOX
T = lambda col: f"Toques!${col}$2:${col}${TL}"

# ---------- Base histórica (conversas antigas, fora do teste A/B)
wh = wb.create_sheet("Base histórica")
for j, h in enumerate(headers[:10] + ["Nível etapa"], 1):
    c = wh.cell(row=1, column=j, value=h); c.font = WH
    c.fill = HEAD if j <= 10 else PatternFill("solid", fgColor="595959")
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    wh.column_dimensions[c.column_letter].width = widths[j - 1]
wh.row_dimensions[1].height = 45
wh.freeze_panes = "C2"
HL = 201
for col, k in (("C", "Origem"), ("D", "Empreendimento"), ("E", "Renda"), ("H", "SN"), ("I", "Objeção"), ("J", "Etapa")):
    d = DataValidation(type="list", formula1=cols[k], allow_blank=True); wh.add_data_validation(d); d.add(f"{col}2:{col}{HL}")
for r in range(2, HL + 1):
    for j in range(1, 11):
        c = wh.cell(row=r, column=j); c.fill = INP; c.border = BOX
    wh.cell(row=r, column=1).number_format = "DD/MM/YYYY"
    c = wh.cell(row=r, column=11, value=f'=IF(J{r}="","",IF(J{r}="Desqualificado",2,MATCH(J{r},{etapa6},0)))')
    c.fill = CALC; c.border = BOX
H = lambda col: f"'Base histórica'!${col}$2:${col}${HL}"

# ---------- Funil
wf = wb.create_sheet("Funil")
wf["A1"] = "Funil de atendimento"; wf["A1"].font = Font(bold=True, size=14)
wf["A2"] = "Conversão sobre leads que entraram e sobre a etapa anterior. Taxa de visita é a métrica principal do teste."
hdr = ["Etapa", "Leads", "% dos que entraram", "% da etapa anterior",
       "Grupo A", "% A", "Grupo B", "% B", "Base histórica", "% histórica"]
for j, h in enumerate(hdr, 1):
    c = wf.cell(row=4, column=j, value=h); c.font = WH; c.fill = HEAD
    c.alignment = Alignment(horizontal="center", wrap_text=True)
stages = ["Entraram", "Responderam", "Qualificaram", "Visitaram", "Proposta", "Venda"]
for i, s in enumerate(stages):
    r = 5 + i
    lvl = i + 1
    wf.cell(row=r, column=1, value=s).font = B
    wf.cell(row=r, column=2, value=f'=COUNTIF({R("L")},">={lvl}")')
    wf.cell(row=r, column=3, value=f'=IFERROR(B{r}/$B$5,"-")')
    wf.cell(row=r, column=4, value="-" if i == 0 else f'=IFERROR(B{r}/B{r-1},"-")')
    wf.cell(row=r, column=5, value=f'=COUNTIFS({R("K")},"A completa",{R("L")},">={lvl}")')
    wf.cell(row=r, column=6, value=f'=IFERROR(E{r}/$E$5,"-")')
    wf.cell(row=r, column=7, value=f'=COUNTIFS({R("K")},"B curta",{R("L")},">={lvl}")')
    wf.cell(row=r, column=8, value=f'=IFERROR(G{r}/$G$5,"-")')
    wf.cell(row=r, column=9, value=f'=COUNTIF({H("K")},">={lvl}")')
    wf.cell(row=r, column=10, value=f'=IFERROR(I{r}/$I$5,"-")')
    for j in (3, 4, 6, 8, 10):
        wf.cell(row=r, column=j).number_format = "0%"
    for j in range(1, 11):
        wf.cell(row=r, column=j).border = BOX
wf["A12"] = "Leads registrados sem etapa preenchida:"; wf["A12"].font = B
wf["D12"] = f'=COUNTA({R("B")})-B5'
wf["A13"] = "Desqualificados:"; wf["A13"].font = B
wf["D13"] = f'=COUNTIF({R("J")},"Desqualificado")'
for col, w in zip("ABCDEFGHIJ", [16, 10, 14, 14, 10, 9, 10, 9, 13, 11]):
    wf.column_dimensions[col].width = w

# ---------- Leitura
wr = wb.create_sheet("Leitura")
wr["A1"] = "Leitura do teste"; wr["A1"].font = Font(bold=True, size=14)

# Veredito
wr["A3"] = "Veredito da hipótese H1 (follow-up longo gera ≥ 1,5x mais visitas)"; wr["A3"].font = B
rows = [
    ("Leads no grupo A", f"=Funil!E5"),
    ("Leads no grupo B", f"=Funil!G5"),
    ("Taxa de visita A", f"=Funil!F8"),
    ("Taxa de visita B", f"=Funil!H8"),
    ("Razão A / B", '=IFERROR(B6/B7,IF(AND(ISNUMBER(B6),B6>0),"B sem visitas","-"))'),
    ("Veredito", '=IF(OR(B4<20,B5<20),"Amostra insuficiente: mínimo 20 leads por grupo",'
                 'IF(NOT(ISNUMBER(B8)),IF(B8="B sem visitas","H1 se sustenta (B não visitou)","Sem visitas ainda"),'
                 'IF(B8>=1.5,"H1 se sustenta: follow-up longo paga o esforço",'
                 'IF(B8>1,"Efeito pequeno: ajuste a cadência antes de concluir",'
                 '"H1 rejeitada: o gargalo está em outro lugar"))))'),
    ("Registros completos (meta ≥ 90%)", f'=IFERROR(SUM({R("S")})/COUNTA({R("B")}),"-")'),
]
for i, (k, v) in enumerate(rows, 4):
    wr.cell(row=i, column=1, value=k).border = BOX
    c = wr.cell(row=i, column=2, value=v); c.border = BOX
for a in ("B6", "B7", "B10"):
    wr[a].number_format = "0%"
wr["B8"].number_format = "0.00"
wr["B9"].font = B
wr["A9"].font = B

def block(start, title, col, values):
    wr.cell(row=start, column=1, value=title).font = Font(bold=True, size=12)
    h = ["", "Leads", "% resposta", "% visita", "% proposta", "% venda"]
    for j, t in enumerate(h, 1):
        c = wr.cell(row=start + 1, column=j, value=t if t else title)
        c.font = WH; c.fill = HEAD; c.alignment = Alignment(horizontal="center")
    for i, v in enumerate(values):
        r = start + 2 + i
        wr.cell(row=r, column=1, value=v).border = BOX
        crit = f'{R(col)},$A{r}'
        wr.cell(row=r, column=2, value=f'=COUNTIFS({crit},{R("L")},">=1")').border = BOX
        for j, lvl in zip(range(3, 7), (2, 4, 5, 6)):
            c = wr.cell(row=r, column=j,
                        value=f'=IFERROR(COUNTIFS({crit},{R("L")},">={lvl}")/$B{r},"-")')
            c.number_format = "0%"; c.border = BOX
    return start + 2 + len(values) + 1

r = 13
r = block(r, "Por origem", "C", lists["Origem"])
r = block(r, "Por empreendimento", "D", lists["Empreendimento"])
r = block(r, "Por renda familiar", "E", lists["Renda"])
r = block(r, "Por grupo do teste", "K", lists["Grupo"])
r = block(r, "Por velocidade do 1º contato (H2)", "M", lists["Faixa1"])
r = block(r, "Por próximo passo agendado", "H", lists["SN"])
r = block(r, "Por objeção principal", "I", lists["Objeção"])
# Teste do CVPA (aba Toques)
wr.cell(row=r, column=1, value="Qualidade da mensagem (aba Toques): H3 = mensagens CVPA têm ≥ 1,5x mais resposta que cobrança").font = Font(bold=True, size=12)
r += 1
for j, t in enumerate(["Qualidade / modo", "Mensagens", "% resposta"], 1):
    c = wr.cell(row=r, column=j, value=t); c.font = WH; c.fill = HEAD
r += 1
q0 = r
for v in ["Cobrança", "Parcial", "CVPA"] + lists["Modo"]:
    col = "J" if v in ("Cobrança", "Parcial", "CVPA") else "C"
    wr.cell(row=r, column=1, value=v).border = BOX
    wr.cell(row=r, column=2, value=f'=COUNTIF({T(col)},$A{r})').border = BOX
    c = wr.cell(row=r, column=3, value=f'=IFERROR(COUNTIFS({T(col)},$A{r},{T("H")},"S")/$B{r},"-")')
    c.number_format = "0%"; c.border = BOX
    r += 1
wr.cell(row=r, column=1, value="Veredito H3").font = B
wr.cell(row=r, column=2, value=(f'=IF(OR(B{q0}<20,B{q0+2}<20),"Amostra insuficiente: mínimo 20 mensagens Cobrança e 20 CVPA",'
    f'IF(C{q0}=0,IF(C{q0+2}>0,"H3 se sustenta","Sem respostas ainda"),'
    f'IF(C{q0+2}/C{q0}>=1.5,"H3 se sustenta: qualidade pesa",IF(C{q0+2}/C{q0}>1,"Efeito pequeno","H3 rejeitada: qualidade da mensagem não muda resposta"))))')).font = B

wr.column_dimensions["A"].width = 36
wr.column_dimensions["B"].width = 44
for col in "CDEF":
    wr.column_dimensions[col].width = 12

wb.move_sheet("Listas", offset=10)

if sample:
    random.seed(3)
    d0 = datetime.date(2026, 12, 1)
    for i in range(60):
        rr = 2 + i
        ws.cell(row=rr, column=1, value=d0 + datetime.timedelta(days=i // 3))
        ws.cell(row=rr, column=2, value=f"Lead {i+1}")
        ws.cell(row=rr, column=3, value=random.choice(lists["Origem"]))
        ws.cell(row=rr, column=4, value=random.choice(lists["Empreendimento"]))
        ws.cell(row=rr, column=5, value=random.choice(lists["Renda"]))
        ws.cell(row=rr, column=6, value=random.choice([2, 4, 30, 90, 2000]))
        ws.cell(row=rr, column=7, value=random.randint(1, 7))
        ws.cell(row=rr, column=8, value=random.choice("SN"))
        ws.cell(row=rr, column=9, value=random.choice(lists["Objeção"]))
        ws.cell(row=rr, column=10, value=random.choice(lists["Etapa"]))

if sample:
    for i in range(80):
        rr = 2 + i
        wt.cell(row=rr, column=1, value=d0); wt.cell(row=rr, column=2, value=f"Lead {i%30+1}")
        wt.cell(row=rr, column=3, value=random.choice(lists["Modo"]))
        for j in range(4, 9): wt.cell(row=rr, column=j, value=random.choice("SN"))
    for i in range(30):
        rr = 2 + i
        for j, k in ((3, "Origem"), (4, "Empreendimento"), (10, "Etapa")):
            wh.cell(row=rr, column=j, value=random.choice(lists[k]))
        wh.cell(row=rr, column=2, value=f"Hist {i}")
import os, json
seed = os.environ.get("SEED_JSON")
if seed:
    rows = json.load(open(seed))
    for i, row in enumerate(rows):
        for j, v in enumerate(row, 1):
            if v in (None, ""): continue
            if j == 1:
                v = datetime.datetime.strptime(v, "%d/%m/%Y")
            wh.cell(row=2 + i, column=j, value=v)
wb.save(out)
