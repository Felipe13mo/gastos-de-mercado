"""Teste offline da demonstração com dados fictícios."""
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright


def testar(pagina):
    def clicar(acao):
        pagina.locator(f'[data-a="{acao}"]').first.click()

    def enviar():
        pagina.locator("dialog form .primary").click()

    def conferir_largura():
        assert pagina.evaluate("document.documentElement.scrollWidth <= innerWidth")

    erros = []
    pagina.on("pageerror", lambda erro: erros.append(str(erro)))
    pagina.set_default_timeout(3000)
    pagina.set_content(Path("prototipo/index.html").read_text())
    conferir_largura()
    clicar("paste")
    clicar("sample")
    enviar()
    conferir_largura()
    assert "12,90" in pagina.inner_text("main")
    pagina.uncheck('[data-buy="1"]')
    clicar("editBuy:0")
    pagina.fill('[name=p]', '5,50')
    enviar()
    clicar("receipt")
    clicar("new")
    assert "5,50" in pagina.inner_text("main")
    clicar("finish")
    assert "496,85" in pagina.inner_text(".hero")
    clicar("tag")
    assert "PERA kg" not in pagina.inner_text("main")
    clicar("history:0")
    pagina.select_option("#filter", "2")
    clicar("close")
    clicar("list")
    conferir_largura()
    pagina.check('[data-check="0"]')
    clicar("pickList")
    clicar("toList:3")
    enviar()
    assert "3 de 8 comprados" in pagina.inner_text("main")
    clicar("receipt")
    clicar("new")
    clicar("pickBuy")
    clicar("toBuy:0")
    pagina.fill('[name=p]', '3,45')
    pagina.click('button[value="next"]')
    clicar("close")
    clicar("finish")
    assert "500,30" in pagina.inner_text(".hero")
    clicar("settings")
    clicar("migration")
    clicar("close")
    assert not erros, erros


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for largura in (320, 390, 1280):
        page = browser.new_page(viewport={"width": largura, "height": 820}, offline=True)
        testar(page)
        page.close()
        print(f"Protótipo offline verificado em {largura}px")
    browser.close()
