"""Gera um HTML autônomo com os scripts locais, sem dependências de build."""
import re
import sys
from pathlib import Path

raiz = Path(__file__).resolve().parent


def empacotar():
    def incorporar(match):
        fonte = (raiz / match[1]).read_text(encoding="utf-8")
        return "<script>\n" + fonte + "\n</script>"

    html = (raiz / "index.html").read_text(encoding="utf-8")
    return re.sub(r'<script src="([^"]+)"></script>', incorporar, html)


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(empacotar(), encoding="utf-8")
