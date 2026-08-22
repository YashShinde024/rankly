// One-off codemod: <span className="spectral-text">X</span> → <SpectralEnding>X</SpectralEnding>
const fs = require("fs");
const path = require("path");
const changed = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!/node_modules|\.next|\.kilo/.test(p)) walk(p);
      continue;
    }
    if (!/\.tsx$/.test(e.name)) continue;
    let src = fs.readFileSync(p, "utf8");
    if (!src.includes('<span className="spectral-text">')) continue;
    const before = src;
    src = src.replace(
      /<span className="spectral-text">([^<]*)<\/span>/g,
      "<SpectralEnding>$1</SpectralEnding>"
    );
    if (src === before) continue;
    if (!src.includes("spectral-ending")) {
      const lines = src.split("\n");
      let lastImport = -1;
      for (let i = 0; i < lines.length; i++) {
        if (/^import /.test(lines[i])) lastImport = i;
      }
      lines.splice(lastImport + 1, 0, 'import { SpectralEnding } from "@/components/ui/spectral-ending";');
      src = lines.join("\n");
    }
    fs.writeFileSync(p, src, "utf8");
    changed.push(path.relative(".", p));
  }
}

walk("src");
console.log(changed.join("\n") || "no files changed");
