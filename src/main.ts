import "./pdfpolyfill";
import "./pdfworker";
import { parseDemande } from "./extract";
import { buildWorkbook } from "./build";

const HTML = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>PDF vers Excel — Autorisations de transport exceptionnel</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", system-ui, sans-serif; margin: 0; background: #f0f4f8; color: #1e293b; }
  .wrap { max-width: 720px; margin: 40px auto; padding: 0 16px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  p.sub { margin: 0 0 24px; color: #64748b; font-size: 14px; }
  #drop {
    border: 2px dashed #94a3b8; border-radius: 14px; background: #ffffff;
    padding: 48px 24px; text-align: center; cursor: pointer; transition: all .15s;
  }
  #drop.over { border-color: #2563eb; background: #eff6ff; }
  #drop .icon { font-size: 42px; }
  #drop .main { font-size: 17px; font-weight: 600; margin-top: 8px; }
  #drop .hint { font-size: 13px; color: #64748b; margin-top: 4px; }
  ul#results { list-style: none; margin: 24px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  ul#results li {
    background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px;
    padding: 12px 16px; display: flex; align-items: center; gap: 12px; font-size: 14px;
  }
  ul#results li .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul#results li.ok .status { color: #16a34a; font-weight: 600; }
  ul#results li.err .status { color: #dc2626; font-weight: 600; }
  a.dl {
    background: #2563eb; color: #fff; text-decoration: none; padding: 7px 14px;
    border-radius: 8px; font-size: 13px; font-weight: 600; white-space: nowrap;
  }
  a.dl:hover { background: #1d4ed8; }
  .spinner { width: 16px; height: 16px; border: 2px solid #cbd5e1; border-top-color: #2563eb;
    border-radius: 50%; animation: spin .8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  footer { margin-top: 32px; font-size: 12px; color: #94a3b8; text-align: center; }
</style>
</head>
<body>
<div class="wrap">
  <h1>PDF vers Excel</h1>
  <p class="sub">Demandes d'autorisation individuelle de transport exceptionnel — glissez le fichier PDF, récupérez le fichier Excel.</p>
  <div id="drop">
    <div class="icon">📄</div>
    <div class="main">Glissez-déposez le PDF ici</div>
    <div class="hint">ou cliquez pour choisir un fichier — un fichier Excel (.xlsx) est généré par PDF</div>
    <input id="file" type="file" accept="application/pdf,.pdf" multiple hidden>
  </div>
  <ul id="results"></ul>
  <footer>Traitement 100% local sur votre ordinateur — aucune donnée n'est envoyée sur Internet. Fermez cette fenêtre pour quitter.</footer>
</div>
<script>
const drop = document.getElementById('drop');
const fileInput = document.getElementById('file');
const results = document.getElementById('results');

drop.addEventListener('click', () => fileInput.click());
['dragenter', 'dragover'].forEach(ev => window.addEventListener(ev, e => {
  e.preventDefault();
  drop.classList.add('over');
}));
window.addEventListener('dragleave', e => {
  if (!e.relatedTarget) drop.classList.remove('over');
});
window.addEventListener('drop', e => {
  e.preventDefault();
  drop.classList.remove('over');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    handleFiles([...e.dataTransfer.files]);
  }
});
fileInput.addEventListener('change', () => { handleFiles([...fileInput.files]); fileInput.value = ''; });

async function handleFiles(files) {
  const pdfs = files.filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (pdfs.length === 0) return;
  for (const f of pdfs) await convert(f);
}

async function convert(f) {
  const li = document.createElement('li');
  li.innerHTML = '<div class="spinner"></div><div class="name"></div><div class="status">Conversion…</div>';
  li.querySelector('.name').textContent = f.name;
  results.appendChild(li);
  try {
    const res = await fetch('/api/convert', { method: 'POST', body: f });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || ('Erreur ' + res.status));
    }
    const cd = res.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\\*=UTF-8''([^;]+)/) || cd.match(/filename="?([^";]+)"?/);
    const outName = m ? decodeURIComponent(m[1]) : f.name.replace(/\\.pdf$/i, '') + '.xlsx';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    li.className = 'ok';
    li.innerHTML = '<div class="name"></div><div class="status">✓ Terminé</div><a class="dl" download="' + outName + '" href="' + url + '">Télécharger l\u2019Excel</a>';
    li.querySelector('.name').textContent = f.name;
    const a = li.querySelector('a.dl');
    a.click();
  } catch (err) {
    li.className = 'err';
    li.innerHTML = '<div class="name"></div><div class="status">✗ Échec : ' + (err.message || err) + '</div>';
    li.querySelector('.name').textContent = f.name;
  }
}
</script>
</body>
</html>`;

function openBrowser(url: string) {
  const { spawn } = require("child_process");
  const candidates: [string, string[]][] =
    process.platform === "win32"
      ? [["cmd", ["/c", "start", "", url]]]
      : process.platform === "darwin"
        ? [["open", [url]]]
        : [["xdg-open", [url]], ["www-browser", [url]]];
  for (const [file, args] of candidates) {
    try {
      const p = spawn(file, args, { detached: true, stdio: "ignore" });
      p.on("error", () => {});
      p.unref();
      return;
    } catch {
      continue;
    }
  }
  console.log(`Ouvrez manuellement : ${url}`);
}

async function convertBuffer(name: string, bytes: Uint8Array): Promise<{ xlsx: Buffer; numero: string }> {
  const data = await parseDemande(bytes);
  return { xlsx: buildWorkbook(data), numero: data.numeroDA };
}

async function runGui() {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/") {
        return new Response(HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
      if (url.pathname === "/api/convert" && req.method === "POST") {
        try {
          const bytes = new Uint8Array(await req.arrayBuffer());
          const name = req.headers.get("X-File-Name") || "demande.pdf";
          const { xlsx, numero } = await convertBuffer(name, bytes);
          const base = (name.replace(/\.pdf$/i, "") || "demande") + (numero ? ` - ${numero}` : "");
          const fname = `Autorisation ${base}.xlsx`.replace(/[\\/:*?"<>|]/g, " ").trim();
          return new Response(xlsx, {
            headers: {
              "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "Content-Disposition": `attachment; filename="autorisation.xlsx"; filename*=UTF-8''${encodeURIComponent(fname)}`,
            },
          });
        } catch (err: any) {
          return new Response(`Conversion impossible : ${err?.message || err}`, { status: 400 });
        }
      }
      return new Response("Not found", { status: 404 });
    },
  });
  const url = `http://127.0.0.1:${server.port}`;
  console.log("");
  console.log("  PDF vers Excel — convertisseur de demandes d'autorisation");
  console.log(`  Interface ouverte : ${url}`);
  console.log("  Laissez cette fenêtre ouverte pendant l'utilisation. Fermez-la pour quitter.");
  console.log("");
  openBrowser(url);
}

async function runCli(args: string[]) {
  for (const arg of args) {
    const f = Bun.file(arg);
    if (!(await f.exists())) {
      console.error(`Fichier introuvable : ${arg}`);
      process.exitCode = 1;
      continue;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const { xlsx, numero } = await convertBuffer(arg, bytes);
    const out = arg.replace(/\.pdf$/i, "") + (numero ? ` - ${numero}` : "") + ".xlsx";
    await Bun.write(out, xlsx);
    console.log(`${arg} -> ${out}`);
  }
}

const args = process.argv.slice(2);
if (args.length > 0) {
  await runCli(args);
} else {
  await runGui();
}
