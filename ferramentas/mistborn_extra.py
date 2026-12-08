# -*- coding: utf-8 -*-
"""Culturas, conjuntos iniciais e perícias do Guia de Regras de Mistborn (usado por gerar_mistborn.py)."""
from __future__ import annotations

import re

from gerar_mistborn import DESLOCAMENTO, corrido, linha_util

ATRIBUTOS = "Força|Velocidade|Intelecto|Vontade|Consciência|Presença"


def _linhas(paginas, de, ate):
    """Linhas úteis entre duas páginas do PDF, com a página de cada uma."""
    out = []
    for pg, ls in paginas:
        if de <= pg <= ate:
            out += [(pg, l.rstrip()) for l in ls if linha_util(l)]
    return out


def _sem_ambientacao(l):
    return l[2:] if l.startswith("> ") else l


def extrair_pericias(paginas):
    linhas = _linhas(paginas, 57, 80)
    cab = re.compile(rf"^([A-ZÁÉÍÓÚ][\wÀ-ú ]+?) \(({ATRIBUTOS})\)$")
    idx = [(i, cab.match(l.strip())) for i, (_, l) in enumerate(linhas)]
    idx = [(i, m) for i, m in idx if m]
    saida = []
    for k, (i, m) in enumerate(idx):
        fim = idx[k + 1][0] if k + 1 < len(idx) else min(len(linhas), i + 40)
        corpo = [_sem_ambientacao(l) for _, l in linhas[i + 1:fim]]
        saida.append({"nome": m.group(1), "atributo": m.group(2), "descricao": corrido(corpo),
                      "pagina": linhas[i][0] + DESLOCAMENTO})
    return saida


def extrair_culturas(paginas):
    linhas = _linhas(paginas, 35, 56)
    txt = [l.strip() for _, l in linhas]
    esp = re.compile(r"^Especialidade (?:de |da |do )?(.+)$")
    saida, vistos = [], set()
    for i, l in enumerate(txt):
        m = esp.match(l)
        if not m or l.startswith("Especialidades"):
            continue
        nome = m.group(1).strip()
        if nome.endswith(" de") and i + 1 < len(txt):
            nome = nome + " " + txt[i + 1]
        nome = re.sub(r"\s+era \d$", "", nome).strip()
        if nome in vistos or len(nome) > 40:
            continue
        # cabeçalho da cultura (com ou sem "era N") nas linhas anteriores
        ini, era = None, ""
        for j in range(i - 1, max(0, i - 90), -1):
            c = re.match(rf"^{re.escape(nome)}(?:\s+era (\d))?$", txt[j])
            if c:
                ini, era = j, c.group(1) or ""
                break
            if esp.match(txt[j]) and not txt[j].startswith("Especialidades"):
                break
        # nomes sugeridos
        nomes = []
        for j in range(ini or max(0, i - 40), i):
            if txt[j].startswith("Nomes "):
                lista = ""
                for z in range(j + 1, min(i, j + 6)):
                    if "," not in txt[z] and not txt[z].endswith("."):
                        break
                    lista += " " + txt[z]
                    if txt[z].endswith("."):
                        break
                nomes = [n.strip(" .") for n in lista.split(",") if n.strip(" .")]
        resumo = ""
        if ini is not None:
            corpo = []
            for z in range(ini + 1, i):
                if txt[z].startswith("Nomes "):
                    break
                corpo.append(_sem_ambientacao(txt[z]))
            resumo = corrido(corpo)
        # texto da especialidade até o próximo cabeçalho
        corpo = []
        for z in range(i + 1, min(len(txt), i + 30)):
            s = txt[z]
            if re.match(r"^[A-ZÁÉÍÓÚ][\wÀ-ú ]{2,40}(\s+era \d)$", s) or esp.match(s) or s.startswith("Nomes "):
                break
            if z > i + 1 and txt[z - 1].endswith(".") and re.match(r"^[A-ZÁÉÍÓÚ][\wÀ-ú ]{2,40}$", s):
                break
            corpo.append(_sem_ambientacao(s))
        vistos.add(nome)
        saida.append({"nome": nome, "era": era, "resumo": resumo, "descricao": corrido(corpo),
                      "nomes": nomes, "pagina": linhas[i][0] + DESLOCAMENTO})
    return saida


CAMPOS = ("Armas", "Armadura", "Armas, Armadura e Moeda", "Equipamentos", "Moeda", "Estalo",
          "Mente de Metal", "Conexões", "Especialidade Adicional")


def extrair_conjuntos(paginas):
    linhas = _linhas(paginas, 256, 262)
    txt = [l.strip() for _, l in linhas]
    saida = []
    for i, l in enumerate(txt):
        m = re.match(r"^Conjunto de ([A-ZÁÉÍÓÚ][\wÀ-ú]+)$", l)
        if not m:
            continue
        campos, atual = {}, None
        for s in txt[i + 1:i + 30]:
            c = re.match(r"^(" + "|".join(re.escape(x) for x in CAMPOS) + r"):\s*(.*)$", s)
            if c:
                atual = c.group(1)
                campos[atual] = c.group(2)
                continue
            if s.startswith("Conjunto de ") or atual is None:
                break
            if campos[atual].endswith(".") and re.match(r"^[A-ZÁÉÍÓÚ][\wÀ-ú ]{2,40}$", s):
                break
            if re.match(r"^[A-ZÁÉÍÓÚ][\wÀ-ú ]{2,30}$", s) and not campos[atual].endswith((",", "e", "de", "ou")):
                break
            campos[atual] += " " + s
        for k in list(campos):
            campos[k] = re.sub(r"\s+", " ", campos[k]).strip()
        texto = " ".join(f"{k}: {v}" for k, v in campos.items())
        saida.append({"nome": m.group(1), "campos": campos, "descricao": texto, "pagina": linhas[i][0] + DESLOCAMENTO})
    return saida
