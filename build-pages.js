// Monta a pasta dist/ apenas com os arquivos públicos (evita expor api/, supabase/, .gen-tmp, etc.)
//   /                -> landing/index.html (site pessoal, com botão Entrar)
//   /sala-vermelha/  -> app Médico Blindado (index.html da raiz do repositório)
const fs = require('fs');
const path = require('path');

const root = __dirname;
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'sala-vermelha'), { recursive: true });

// Site pessoal
fs.copyFileSync(path.join(root, 'landing', 'index.html'), path.join(dist, 'index.html'));

// App: caminhos relativos viram absolutos, pois ele passa a viver em /sala-vermelha/
let app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const rules = [
  [/fetchJSON\('data\//g, "fetchJSON('/data/"],
  [/'img\//g, "'/img/"],
  [/src="config\.js"/g, 'src="/config.js"'],
  [/src="auth\.js"/g, 'src="/auth.js"']
];
for (const [re, rep] of rules) app = app.replace(re, rep);
fs.writeFileSync(path.join(dist, 'sala-vermelha', 'index.html'), app);

// Assets compartilhados (data fica protegido pelas Functions em functions/data)
for (const f of ['auth.js', 'config.js']) {
  fs.copyFileSync(path.join(root, f), path.join(dist, f));
}
for (const d of ['img', 'data']) {
  fs.cpSync(path.join(root, d), path.join(dist, d), { recursive: true });
}
console.log('dist/ gerado em', dist);
