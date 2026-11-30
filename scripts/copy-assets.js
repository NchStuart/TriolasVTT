// Copia o JS do renderer e os arquivos estáticos para dist/renderer
const fs = require('fs');
const path = require('path');
const out = path.join('dist', 'renderer');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join('dist', '_renderer', 'renderer', 'renderer.js'), path.join(out, 'renderer.js'));
fs.copyFileSync(path.join('src', 'renderer', 'index.html'), path.join(out, 'index.html'));
fs.copyFileSync(path.join('src', 'renderer', 'styles.css'), path.join(out, 'styles.css'));
fs.rmSync(path.join('dist', '_renderer'), { recursive: true, force: true });
