const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function loadModule(relativePath, imports = {}) {
  const filename = path.resolve(__dirname, relativePath);
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (name) => imports[name]);
  return exports;
}

const { Colors } = loadModule('../constants/colors.ts');
const { bankCardHeight, bankCardWidth } = loadModule('../src/components/bank-card-theme.ts', {
  '../../constants/colors': { Colors },
});

test('bank cards fit compact phones and stop expanding on wider screens', () => {
  assert.equal(bankCardWidth(272), 272);
  assert.equal(bankCardWidth(342), 342);
  assert.ok(bankCardWidth(379) < 379);
  assert.equal(bankCardWidth(752), bankCardWidth(379));
});

test('bank card heights follow card width and leave space for larger system text', () => {
  for (const kind of ['standard', 'credit']) {
    const normalHeight = bankCardHeight(kind, 342);
    assert.ok(bankCardHeight(kind, 360) > normalHeight);
    assert.ok(bankCardHeight(kind, 342, 1.5) > normalHeight);
  }
  assert.ok(bankCardHeight('standard', 272) >= 200);
  assert.ok(bankCardHeight('credit', 272) >= 244);
});
