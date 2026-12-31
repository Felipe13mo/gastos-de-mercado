"""Execute da raiz do projeto com Python e Playwright."""
import shutil
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Servidor(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return super().translate_path(path.removeprefix("/gastos-de-mercado"))

    def log_message(self, *args):
        pass


with ThreadingHTTPServer(("127.0.0.1", 0), Servidor) as servidor, sync_playwright() as pw:
    Thread(target=servidor.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page()
    logs = []
    page.on("console", lambda msg: logs.append(msg.text))
    page.goto(f"http://127.0.0.1:{servidor.server_port}/gastos-de-mercado/")
    page.evaluate("async () => { await navigator.serviceWorker.ready }")
    page.evaluate(Path("tests/restauracao.js").read_text())
    page.context.set_offline(True)
    page.reload()
    assert page.evaluate("async () => JSON.stringify((await obterDadosParaExportacao()).dados) === sessionStorage.esperado")
    page.wait_for_function("listaCompras.length === 1")
    page.evaluate(Path("tests/integridade.js").read_text())
    assert not any("FICTICIO" in msg or "Backup validado" in msg or "Restauração autorizada" in msg for msg in logs)
    for script in ("migracaoV2", "bancoV2"):
        page.add_script_tag(path=f"js/db/{script}.js")
    page.evaluate(Path("tests/bancoV2.js").read_text())
    page.add_script_tag(path="js/db/repositoriosV2.js")
    page.add_script_tag(path="js/services/servicosV2.js")
    page.evaluate(Path("tests/servicosV2.js").read_text())
    browser.close()
    servidor.shutdown()
    print("Restauração, integridade, reabertura offline e ensaios e serviços v2 verificados.")
