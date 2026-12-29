#!/usr/bin/env node
// Prints, as a JSON list, the dotted paths a TOML file sets no value at (clients/codex/install.ps1 asks for those).
// A path is what sync.ps1 records: the key names joined with dots, also a name that holds a dot of its own.
//   node installer/toml-unset.mjs <file.toml> <dotted.path>...
import fs from 'node:fs';
import { parseToml } from '../tools/toml-merge.mjs';

function isSet(node, dottedPath) {
  if (Array.isArray(node)) return node.some(item => isSet(item, dottedPath));
  if (node === null || typeof node !== 'object') return false;
  return Object.keys(node).some(key => dottedPath === key
    || (dottedPath.startsWith(`${key}.`) && isSet(node[key], dottedPath.slice(key.length + 1))));
}

// A missing or unreadable file sets nothing, so every path is printed.
function readData(filePath) {
  try {
    return parseToml(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')).data;
  } catch {
    return {};
  }
}

const [filePath, ...dottedPaths] = process.argv.slice(2);
const data = readData(filePath);
console.log(JSON.stringify(dottedPaths.filter(dottedPath => !isSet(data, dottedPath))));
