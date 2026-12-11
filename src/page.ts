import "./pdfworker";
import { parseDemande } from "./extract";
import { buildWorkbook } from "./build";

async function main() {
  const drop = document.getElementById("drop")!;
  const fileInput = document.getElementById("file") as HTMLInputElement;
  const results = document.getElementById("results")!;

  drop.addEventListener("click", () => fileInput.click());
  ["dragenter", "dragover"].forEach((ev) =>
    window.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add("over");
    })
  );
  window.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) drop.classList.remove("over");
  });
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      handleFiles([...e.dataTransfer.files]);
    }
  });
  fileInput.addEventListener("change", () => {
    handleFiles([...fileInput.files]);
    fileInput.value = "";
  });

  async function handleFiles(files: File[]) {
    const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    const others = files.length - pdfs.length;
    if (others > 0 && pdfs.length === 0) {
      const li = document.createElement("li");
      li.className = "err";
      li.innerHTML = '<div class="name"></div><div class="status">✗ Seuls les fichiers PDF sont pris en charge</div>';
      li.querySelector(".name")!.textContent = files[0].name;
      results.appendChild(li);
      return;
    }
    for (const f of pdfs) await convert(f);
  }

  async function convert(f: File) {
    const li = document.createElement("li");
    li.innerHTML = '<div class="spinner"></div><div class="name"></div><div class="status">Conversion…</div>';
    li.querySelector(".name")!.textContent = f.name;
    results.appendChild(li);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const data = await parseDemande(bytes);
      const xlsxBytes = buildWorkbook(data);
      const numero = data.numeroDA ? ` - ${data.numeroDA}` : "";
      const outName = `Autorisation ${f.name.replace(/\.pdf$/i, "")}${numero}.xlsx`.replace(/[\\/:*?"<>|]/g, " ").trim();
      const blob = new Blob([xlsxBytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      li.className = "ok";
      li.innerHTML =
        '<div class="name"></div><div class="status">✓ Terminé</div>' +
        '<a class="dl" download="' + outName + '" href="' + url + '">Télécharger l\u2019Excel</a>';
      li.querySelector(".name")!.textContent = f.name;
      (li.querySelector("a.dl") as HTMLAnchorElement).click();
    } catch (err: any) {
      li.className = "err";
      li.innerHTML = '<div class="name"></div><div class="status"></div>';
      li.querySelector(".name")!.textContent = f.name;
      li.querySelector(".status")!.textContent = "✗ Échec : " + (err?.message || err);
    }
  }
}

main();
