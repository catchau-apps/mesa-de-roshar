# -*- coding: utf-8 -*-
"""
Acrescenta o Mistborn (Cosmere RPG) ao pacote de dados da Mesa de Roshar.

O PDF de Mistborn não sai legível com pypdf (fontes embaralhadas e páginas
escaneadas), então este script lê o TEXTO já extraído do seu próprio livro:
uma pasta de .md com marcas <!-- p. N --> (página do PDF), em que
"Ativação: 1 ação" já vem escrito e as linhas de ambientação começam com "> ".

Uso:
    python ferramentas/gerar_mistborn.py "D:/.../Mistborn/Guia-de-Regras" --pacote dados/pacote.json

O pacote ganha:
  - as páginas do livro na busca de regras (livro "Mistborn");
  - pacote["mistborn"] = {talentos, culturas, conjuntos, pericias}.
Rodar de novo substitui o Mistborn anterior; o Stormlight não é tocado.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
from collections import Counter

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DESLOCAMENTO = -4          # página do livro = página do PDF − 4
LIVRO = "Mistborn"
CORTE = "§"               # marca interna: aqui termina o texto de um talento
MARCA = re.compile(r"<!-- p\. (\d+) -->")

TRILHAS_HEROICAS = ["Agente", "Caçador", "Emissário", "Erudito", "Guerreiro", "Líder"]
TRILHAS_METAL = ["Brumoso", "Nascido da Bruma", "Feruquemista", "Ferumoso", "Duplonato"]
ANCESTRAIS = ["Kandra", "Sangue de Koloss"]
METAIS = ["Aço", "Alumínio", "Atium", "Bronze", "Cádmio", "Cobre", "Cromo", "Curvaliga",
          "Duralumínio", "Electrum", "Estanho", "Ferro", "Latão", "Nicrosil", "Ouro",
          "Peltre", "Zinco", "Lerasium", "Malatium", "Trellium"]
ATIVACOES = ["1 ação", "2 ações", "3 ações", "ação livre", "reação", "ativação especial", "sempre ativo"]

# ------------------------------------------------------------------ leitura

# Erros de leitura que sobraram no texto extraído: o "1" que a fonte do livro
# desenha parecido com "I" ("aumenta em I", "gastando I de Investidura") e o
# "fl" lido como "p" em "flocos".
UM_COMO_I = re.compile(
    r"\b(em|gastando|gastar|gaste|ganhe|ganha|tendo|custa|para|apenas|perde|até|mais|menos|"
    r"recupera|recebe|sofre|com|de|a|e|reduz|aumenta|diminui) I\b(?![IVX])")


def consertar(linha: str) -> str:
    linha = UM_COMO_I.sub(r"\1 1", linha)
    return linha.replace("pocos de metal", "flocos de metal")


def ler_paginas(pasta: str) -> list[tuple[int, list[str]]]:
    """[(pagina do PDF, linhas)] na ordem do livro, sem o cabeçalho dos arquivos."""
    paginas = []
    for nome in sorted(os.listdir(pasta)):
        if not nome.endswith(".md"):
            continue
        texto = io.open(os.path.join(pasta, nome), encoding="utf-8").read()
        partes = MARCA.split(texto)
        for i in range(1, len(partes), 2):
            paginas.append((int(partes[i]), [consertar(l) for l in partes[i + 1].strip("\n").splitlines()]))
        if len(partes) > 1:
            paginas[-1][1].append(CORTE)      # nenhum texto atravessa o fim do capítulo
    paginas.sort(key=lambda p: p[0])
    return paginas


LIXO = re.compile(
    r"^(_\(página escaneada.*|\s*Cap[íi]tulo \d+:.*|CAP[ÍI]TULO \d+:.*|\d{1,3}|"
    r"[A-ZÁÉÍÓÚÂÊÔÃÕÇ“\"'’ .,&*:;-]{6,}(?: E [A-ZÁÉÍÓÚ .]+)?|ABAIXO:.*|NA PÁGINA OPOSTA:.*)$")


def linha_util(l: str) -> bool:
    return bool(l.strip()) and l != CORTE and not LIXO.match(l.strip())


# Título de seção em CAIXA ALTA (páginas escaneadas): não é texto, mas marca
# onde acaba o talento anterior ("QUEIMAR OURO", "USANDO ALOMANCIA DE OURO").
RODAPE = re.compile(r"^(\s*Cap[íi]tulo \d+:.*|CAP[ÍI]TULO \d+:.*|\d{1,3}|ABAIXO:.*|NA PÁGINA OPOSTA:.*|_\(página.*)$")


def eh_secao(l: str) -> bool:
    s = l.strip()
    return bool(s) and bool(LIXO.match(s)) and not RODAPE.match(s) and sum(c.isalpha() for c in s) >= 5


# ------------------------------------------------------------------ texto corrido

def corrido(linhas: list[str]) -> str:
    """Junta linhas de coluna em parágrafo, desfazendo a hifenização."""
    t = ""
    for l in linhas:
        l = l.strip()
        if not l:
            continue
        if t.endswith("-") and not t.endswith(" -") and l[:1].islower():
            t = t[:-1] + l
        else:
            t = (t + " " + l) if t else l
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\bu (?=[A-ZÁÉÍÓÚ])", "• ", t)          # marcador de lista do livro
    return t.strip()


PEQUENAS = {"de", "da", "do", "das", "dos", "e", "o", "a", "em", "no", "na", "com", "por", "para", "os", "as"}


NOMES_CERTOS = {"AUGE Físrco": "Auge Físico", "Auge Físrco": "Auge Físico"}


def titulo(n: str) -> str:
    """Nome em CAIXA ALTA (páginas escaneadas) → Caixa de Título."""
    letras = [c for c in n if c.isalpha()]
    if n.upper() != n and sum(c.isupper() for c in letras) < 0.6 * len(letras):
        return NOMES_CERTOS.get(n, n)
    pal = n.lower().split()
    n = " ".join(p if (i and p in PEQUENAS) else p[:1].upper() + p[1:] for i, p in enumerate(pal))
    return NOMES_CERTOS.get(n, n)


# ------------------------------------------------------------------ talentos

PRE = re.compile(r"^Pré-?\s?requisitos?:\s*(.*)$", re.I)
ATIV = re.compile(r"^Ativação:\s*(.*)$")
GRUPO_ARVORE = re.compile(r"aparecem (?:aqui )?na (?:especialização ([A-Za-zÀ-ú ]+?) da )?árvore de talentos d[eo]s? ([A-Za-zÀ-ú ]+?)\.")
ESPEC = re.compile(r"^Especialização ([A-ZÁÉÍÓÚ][\wÀ-ú ]+?)(?:\s+era \d)?$")
CHAVE = re.compile(r"^Talento-chave de ([A-ZÁÉÍÓÚ][\wÀ-ú ]+)$")
TAL_DE = re.compile(r"^TALENTOS DE (ALOMANCIA|FERUQUEMIA)(?: DE ([A-ZÁÉÍÓÚÇ]+))?$")
TAL_ANC = re.compile(r"^Talentos d[eo] (Kandra|Sangue de Koloss)$")
SECAO_COMUM = re.compile(r"^(Usando (a )?(Alomancia|Feruquemia)|Escolhendo |Usos Criativos|Talentos d[eo]s? |"
                         r"Queimar [A-ZÁ]|Armazenar [A-ZÁ]|Drenar [A-ZÁ]|Objetivos? d[eo] |Perícia Inicial:)")
NOME_OK = re.compile(r"^[A-ZÁÉÍÓÚÂÊÔÇ][\wÀ-úçãõâêôíéáóú'’\- ()]{2,60}$")


def eh_nome(l: str) -> bool:
    l = l.strip()
    return (bool(NOME_OK.match(l)) and not l.endswith((".", ",", ";", ":"))
            and not l.startswith(">") and len(l.split()) <= 8)


def _cabecalho(s: str) -> bool:
    return bool(PRE.match(s) or ATIV.match(s) or ESPEC.match(s) or CHAVE.match(s) or TAL_DE.match(s) or TAL_ANC.match(s))


def nome_do_talento(antes: list[str]):
    """Lê para trás as linhas do nome. Devolve (nome, quantas linhas usou, trilha do talento-chave)."""
    cand = []
    for l in reversed(antes[-3:]):
        s = re.sub(r"^(?:00|\*|>|»|•)\s+", "", l.strip())
        if _cabecalho(s) or not (eh_nome(s) or s.endswith("-") or re.match(r"^(chave|\(talento)", s, re.I)):
            break
        cand.insert(0, s)
    if not cand:
        return "", 0, ""
    partes = [cand[-1]]
    for s in reversed(cand[:-1]):
        nxt = partes[0]
        if (s.endswith("-") or re.search(r"\s(de|da|do|DE|DA|DO|e|E)$", s) or nxt[:1].islower()
                or nxt.startswith("(") or s.count("(") > s.count(")")):
            partes.insert(0, s)
        else:
            break
    nome = ""
    for u in partes:
        if not nome:
            nome = u
        elif nome.endswith("-"):
            nome = nome + u
        else:
            nome = nome + " " + u
    nome = re.sub(r"\s+", " ", nome)
    chave = re.search(r"\(talento-?\s?chave de ([^)]+)\)", nome, re.I)
    nome = re.sub(r"\s*\(talento.*$", "", nome, flags=re.I).strip()
    return titulo(nome), len(partes), (titulo(chave.group(1).strip()) if chave else "")


CUSTO = re.compile(r"gast(?:e|ar|a)\s+(\d+|um|uma|dois|duas)\s+(?:pontos?\s+)?de\s+(foco|Investidura)|gast(?:e|ar|a)\s+(\d+)\s+cargas?", re.I)
NUM = {"um": "1", "uma": "1", "dois": "2", "duas": "2"}


def achar_custo(t: str) -> str:
    m = CUSTO.search(t)
    if not m:
        return ""
    if m.group(3):
        return f"{m.group(3)} cargas"
    return f"{NUM.get(m.group(1).lower(), m.group(1))} de {m.group(2).lower() if m.group(2).lower() == 'foco' else 'Investidura'}"


def resumo(t: str) -> str:
    frases = re.split(r"(?<=[.!])\s+(?=[A-ZÁÉÍÓÚ•])", t)
    r = ""
    for f in frases:
        if len(r) + len(f) > 260 and r:
            break
        r = (r + " " + f).strip()
    return r


def classificar(grupo: str) -> str:
    if grupo in TRILHAS_HEROICAS:
        return "heroicos"
    if grupo in TRILHAS_METAL:
        return "nascidos"
    if grupo.startswith(("Alomancia", "Feruquemia")):
        return "artes"
    if grupo in ANCESTRAIS:
        return "ancestrais"
    return ""


def _chave_nome(n: str) -> str:
    import unicodedata
    n = unicodedata.normalize("NFKD", n.upper()).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z]", "", n)


def aplicar_arvores(todos: list, arvores: list) -> None:
    """Páginas de árvore: a posição de cada nome diz a especialização (fonte mais confiável)."""
    usados = set()
    for t in sorted(todos, key=lambda t: t["pagina"]):
        if t["grupo"] not in TRILHAS_HEROICAS or t["chave"]:
            continue
        k = _chave_nome(t["nome"])
        achados = [a for a in arvores if a["trilha"] == t["grupo"] and (
            _chave_nome(a["nome"]) == k or (len(_chave_nome(a["nome"])) >= 7 and k.startswith(_chave_nome(a["nome"]))))]
        if not achados:
            achados = [a for a in arvores if _chave_nome(a["nome"]) == k]
        livres = [a for a in achados if id(a) not in usados] or achados
        if livres:
            # nome repetido em duas especializações: a primeira árvore ainda não usada, a mais perto
            a = min(livres, key=lambda a: (abs(a["pagina"] - t["pagina"]), a["pagina"], a["x"]))
            usados.add(id(a))
            t["grupo"], t["especializacao"] = a["trilha"], a["especializacao"]


def extrair_talentos(paginas, arvores=()):
    linhas = []                     # (pagina, linha) só das úteis
    for pg, ls in paginas:
        if any("LEGENDA" in l.upper() for l in ls):
            continue                # página de árvore resumida: o texto inteiro está noutra página
        for z, l in enumerate(ls):
            prox = " ".join(ls[z + 1:z + 4])
            if (linha_util(l) or TAL_DE.match(l.strip()) or re.match(r"^DE [A-ZÁÉÍÓÚÇ]+$", l.strip())
                    or (l.strip().isupper() and len(l.strip()) < 60 and "Pré-requisitos" in prox)):
                linhas.append((pg, l.rstrip()))
            elif l == CORTE or eh_secao(l):
                linhas.append((pg, CORTE))

    talentos, ctx = [], {"grupo": "", "esp": "", "trilha": ""}
    marcas = []                     # (indice, nome, n_linhas_nome, pre, ativ, idx_ativ, ctx)
    i = 0
    while i < len(linhas):
        pg, l = linhas[i]
        s = l.strip()
        m = CHAVE.match(s)
        if m and titulo(m.group(1)) in TRILHAS_HEROICAS + TRILHAS_METAL:
            ctx = {"grupo": titulo(m.group(1)), "esp": "", "trilha": titulo(m.group(1))}
        m = ESPEC.match(s)
        if m and ctx["trilha"] in TRILHAS_HEROICAS:
            ctx = dict(ctx, grupo=ctx["trilha"], esp=m.group(1).strip())
        m = TAL_ANC.match(s)
        if m:
            ctx = {"grupo": m.group(1), "esp": "", "trilha": ""}
        m = TAL_DE.match(s)
        if m:
            metal = m.group(2)
            if not metal and i + 1 < len(linhas) and re.match(r"^DE [A-ZÁÉÍÓÚÇ]+$", linhas[i + 1][1].strip()):
                metal = linhas[i + 1][1].strip()[3:]
            if metal:
                ctx = {"grupo": f"{m.group(1).capitalize()} de {titulo(metal)}", "esp": "", "trilha": ""}
        janela = " ".join(x[1] for x in linhas[i:i + 4])
        m = GRUPO_ARVORE.search(janela)
        if m and m.start() < len(s) + 1:
            g = titulo(m.group(2).strip())
            if m.group(1):
                ctx = dict(ctx, grupo=g, esp=m.group(1).strip())
            else:
                ctx = {"grupo": g, "esp": "", "trilha": g if g in TRILHAS_HEROICAS + TRILHAS_METAL else ""}
        m = PRE.match(s)
        if m:
            # o pré-requisito pode quebrar em mais linhas antes da Ativação
            pre, j = m.group(1), i + 1
            while j < len(linhas) and j <= i + 3 and not ATIV.match(linhas[j][1].strip()):
                pre += " " + linhas[j][1].strip()
                j += 1
            if j < len(linhas) and ATIV.match(linhas[j][1].strip()):
                antes = [x[1] for x in linhas[max(0, i - 3):i]]
                nome, n, chave_de = nome_do_talento(antes)
                if nome:
                    c = dict(ctx)
                    if chave_de:
                        c["grupo"] = chave_de
                        c["esp"] = ""
                        ctx = {"grupo": chave_de, "esp": "", "trilha": chave_de}
                    marcas.append((i, nome, n, corrido([pre]), ATIV.match(linhas[j][1].strip()).group(1).strip(), j, c, pg))
                i = j
        i += 1

    for k, (i, nome, n, pre, ativ, j, c, pg) in enumerate(marcas):
        fim = marcas[k + 1][0] - marcas[k + 1][2] if k + 1 < len(marcas) else min(len(linhas), j + 60)
        corpo = [x[1] for x in linhas[j + 1:fim]]
        # corta no próximo cabeçalho de seção
        tem_regra = False
        for z, l in enumerate(corpo):
            s = l.strip()
            # Corte antes de qualquer regra: a diagramação separou o texto do talento.
            # Seguir adiante pegaria o texto de outro; melhor ficar vazio e mandar ao livro.
            if not s.startswith(">") and s != CORTE:
                tem_regra = True
            if (s == CORTE or ESPEC.match(s) or CHAVE.match(s) or TAL_DE.match(s) or TAL_ANC.match(s)
                    or ATIV.match(s) or s.startswith("Duração:") or SECAO_COMUM.match(s)):
                corpo = corpo[:z]
                break
        amb = corrido([l[2:] for l in corpo if l.startswith("> ")])
        regra = corrido([l for l in corpo if not l.startswith("> ") and l != CORTE])
        regra = re.sub(r"\s*Talentos de [A-ZÁÉÍÓÚ][^.]*?Os talentos a seguir.*$", "", regra)
        regra = re.sub(r"\s*Os talentos a seguir, apresentados.*$", "", regra)
        talentos.append({
            "nome": nome, "grupo": c["grupo"], "especializacao": c["esp"],
            "preRequisitos": pre.rstrip("."), "ativacao": ativ if ativ in ATIVACOES else "",
            "custo": achar_custo(regra), "resumo": resumo(regra), "ambientacao": amb,
            "descricao": regra, "pagina": pg + DESLOCAMENTO, "chave": bool(re.search(r"chave", " ".join(x[1] for x in linhas[i - n:i]), re.I)),
        })

    # o mesmo talento pode sair duas vezes (texto e árvore); fica o mais completo
    melhor = {}
    for t in talentos:
        k = (t["nome"].lower(), t["pagina"])
        if k not in melhor or len(t["descricao"]) > len(melhor[k]["descricao"]):
            melhor[k] = t
    # texto que a diagramação do livro separou do talento: usa o de outro talento
    # de mesmo nome (o livro repete talentos em árvores diferentes)
    for t in melhor.values():
        if len(t["descricao"]) < 40:
            outros = sorted((o["descricao"] for o in melhor.values()
                             if o is not t and o["nome"].lower() == t["nome"].lower() and len(o["descricao"]) >= 40), key=len)
            if outros:
                t["descricao"] = outros[0]
                t["resumo"] = resumo(outros[0])
                t["custo"] = t["custo"] or achar_custo(outros[0])
    propagar_arvore(list(melhor.values()))
    aplicar_arvores(list(melhor.values()), list(arvores))
    saida = {"heroicos": [], "nascidos": [], "artes": [], "ancestrais": []}
    for t in melhor.values():
        tipo = classificar(t["grupo"])
        t.pop("chave", None)
        if tipo:
            saida[tipo].append(t)
    for v in saida.values():
        v.sort(key=lambda t: (t["grupo"], t["especializacao"], t["nome"]))
    return saida


REF_TALENTO = re.compile(r"talentos?(?:-chave)?\s+([A-ZÁÉÍÓÚ][^;,.]*?)(?=\s+ou\s+|\s+e\s+talento|;|,|\.|$)", re.I)


def referencias(pre: str) -> list[str]:
    return [r.strip().lower() for r in REF_TALENTO.findall(pre)]


def propagar_arvore(todos: list) -> None:
    """Todo talento que não é chave exige outro da mesma árvore: herda trilha e especialização dele.
    Corrige o embaralhamento das colunas do PDF, que deixa cabeçalhos fora de ordem."""
    por_nome = {}
    for t in todos:
        por_nome.setdefault(t["nome"].lower(), []).append(t)
    poder = re.compile(r"poder (Alomancia|Feruquemia) de ([A-ZÁÉÍÓÚ][\wÀ-ú]+)")
    for t in todos:
        m = poder.search(t["preRequisitos"])
        if m and not t["chave"]:
            t["grupo"], t["especializacao"] = f"{m.group(1)} de {m.group(2)}", ""
    for _ in range(8):
        mudou = False
        for t in todos:
            if t["chave"] or poder.search(t["preRequisitos"]):
                continue
            for r in referencias(t["preRequisitos"]):
                opcoes = [o for o in por_nome.get(r, []) if o["grupo"] and o is not t]
                # o mesmo nome pode existir em várias árvores: fica o da mesma trilha, senão o mais perto no livro
                opcoes.sort(key=lambda o: (o["grupo"] != t["grupo"], abs(o["pagina"] - t["pagina"])))
                ref = opcoes[0] if opcoes else None
                if not ref:
                    continue
                if ref["chave"]:
                    novo = (ref["grupo"], t["especializacao"] if t["grupo"] == ref["grupo"] else "")
                else:
                    novo = (ref["grupo"], ref["especializacao"] or t["especializacao"])
                if novo != (t["grupo"], t["especializacao"]):
                    t["grupo"], t["especializacao"] = novo
                    mudou = True
                break
        if not mudou:
            break


# ------------------------------------------------------------------ páginas de busca

def paginas_de_busca(paginas):
    saida = []
    for pg, ls in paginas:
        texto = "\n".join(l[2:] if l.startswith("> ") else l for l in ls if l.strip() and not l.startswith("_(página") and l != CORTE)
        if len(texto) < 120:
            continue
        tit = [l.strip() for l in ls if eh_nome(l) and len(l.strip()) > 4][:6]
        saida.append({"livro": LIVRO, "pagina": max(1, pg + DESLOCAMENTO), "pdf": pg, "titulos": tit, "texto": texto})
    return saida


# ------------------------------------------------------------------ principal

def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("pasta", help="pasta com o texto extraído do Guia de Regras de Mistborn (.md)")
    ap.add_argument("--pacote", default="pacote.json", help="pacote a completar (padrão: pacote.json)")
    args = ap.parse_args()

    paginas = ler_paginas(args.pasta)
    if not paginas:
        print("Nenhuma página com marca <!-- p. N --> nessa pasta.")
        return 1
    with io.open(args.pacote, encoding="utf-8") as f:
        pacote = json.load(f)

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from mistborn_extra import extrair_culturas, extrair_conjuntos, extrair_pericias  # noqa: E402
    arq = os.path.join(args.pasta, "arvores.json")
    arvores = json.load(io.open(arq, encoding="utf-8")) if os.path.exists(arq) else []
    talentos = extrair_talentos(paginas, arvores)
    pacote["paginas"] = [p for p in pacote["paginas"] if p.get("livro") != LIVRO] + paginas_de_busca(paginas)
    pacote["mistborn"] = {
        "talentos": talentos,
        "culturas": extrair_culturas(paginas),
        "conjuntos": extrair_conjuntos(paginas),
        "pericias": extrair_pericias(paginas),
    }
    with io.open(args.pacote, "w", encoding="utf-8") as f:
        json.dump(pacote, f, ensure_ascii=False, separators=(",", ":"))

    c = Counter()
    for v in talentos.values():
        for t in v:
            c[t["grupo"]] += 1
    print(f"páginas de Mistborn na busca: {sum(1 for p in pacote['paginas'] if p['livro'] == LIVRO)}")
    print("talentos:", {k: len(v) for k, v in talentos.items()})
    print("por grupo:", dict(sorted(c.items())))
    sem = sum(1 for v in talentos.values() for t in v if not t["ativacao"])
    print(f"sem ativação: {sem}")
    m = pacote["mistborn"]
    print(f"culturas {len(m['culturas'])}, conjuntos {len(m['conjuntos'])}, perícias com texto "
          f"{sum(1 for p in m['pericias'] if p['descricao'])}")
    print(f"Pronto: {os.path.abspath(args.pacote)} ({os.path.getsize(args.pacote) / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
