// Shell commands of the bare-interpreter check (core/hooks/cc/bare-interpreter.js), shared by the tests of the adapters that
// load it.

// Forms that read no typed input, once taken for a bare start: a pipe broken over lines, a quoted list entry, a flag of the
// script itself, py -0, ssh -N, ruby -i, bash -i -c
export const NOT_BARE_FORMS = ['Get-Content x.py |\n  python -', "@'\nprint(1)\n'@ |\n  python -", 'rg foo |\r\n\r\n node -',
  "$tools = @(\n  'git'\n  'python'\n)", 'python tool.py -i input.csv -o out.csv', 'py -3 tool.py -i a.txt', 'python -m http.tool -i a',
  'node cli.js -i src/a.ts', 'node build.mjs --interactive', 'bash run.sh -i', 'pwsh -File x.ps1 -Interactive', 'pwsh -NoProfile x.ps1 -Interactive', 'cmd /c tool -i x',
  'python -c "run(\'grep -i x\')"', 'py -0', 'ssh -N -L 8080:localhost:80 me@host', "ruby -i -pe 'x' f.rb", 'bash -i -c "ls"',
  '& "C:\\Program Files\\nodejs\\node.exe" x.mjs'];
// their neighbours that do read it
export const STILL_BARE_FORMS = ['Set-Location src\npython', 'echo "a|"\npython', 'Get-Content x.py |\n  python -\npython', '& "python"',
  '& "C:\\Program Files\\nodejs\\node.exe"', 'python -X utf8 -i tool.py', 'pwsh `\n  -NoExit `\n  -Command x', 'node -e 1 -i',
  'node -r ./x.cjs -i', 'lua -l lib -i x.lua', 'bash --norc -i', 'bash --rcfile x -i',
  'pwsh -WindowStyle Hidden -NoExit -File x.ps1', 'pwsh -wd C:\\x -NoExit -Command x', 'sqlite3 x.db -interactive', 'py -2', 'ruby -i', 'ssh -L 8080:localhost:80 me@host'];
