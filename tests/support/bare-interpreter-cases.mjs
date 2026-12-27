// Shell commands of the bare-interpreter check (core/hooks/cc/bare-interpreter.js), shared by the tests of the adapters that
// load it.

// Forms that read no typed input, once taken for a bare start: a pipe broken over lines, a quoted list entry, a flag of the
// script itself or of a program behind a pipe, py -0, psql -l, ssh -N, ruby -i, bash -i -c, a program named in a comment, an
// argument list broken after a comma
export const NOT_BARE_FORMS = ['Get-Content x.py |\n  python -', "@'\nprint(1)\n'@ |\n  python -", 'rg foo |\r\n\r\n node -',
  "$tools = @(\n  'git'\n  'python'\n)", 'python tool.py -i input.csv -o out.csv', 'py -3 tool.py -i a.txt', 'python -m http.tool -i a',
  'node cli.js -i src/a.ts', 'node build.mjs --interactive', 'bash run.sh -i', 'pwsh -File x.ps1 -Interactive', 'pwsh -NoProfile x.ps1 -Interactive', 'cmd /c tool -i x',
  'python -c "run(\'grep -i x\')"', 'py -0', 'ssh -N -L 8080:localhost:80 me@host', "ruby -i -pe 'x' f.rb", 'bash -i -c "ls"',
  '& "C:\\Program Files\\nodejs\\node.exe" x.mjs', 'sqlite3 app.db ".schema" | rg -i users', 'sqlite3 -header x.db "select 1"|rg -i a',
  'node -p "1"|rg -i a', 'psql -l', 'psql -q -l', '# first; node\nnode x.mjs', 'git status # then; python',
  '<# later:\n  python\n#>\nnode x.mjs',
  'Get-Command git,\n  python', 'Get-Command git, # and\r\n  python', 'rg foo | # then\n  python -'];
// their neighbours that do read it
export const STILL_BARE_FORMS = ['Set-Location src\npython', 'echo "a|"\npython', 'Get-Content x.py |\n  python -\npython', '& "python"',
  '& "C:\\Program Files\\nodejs\\node.exe"', 'python -X utf8 -i tool.py', 'pwsh `\n  -NoExit `\n  -Command x', 'node -e 1 -i',
  'node -r ./x.cjs -i', 'lua -l lib -i x.lua', 'bash --norc -i', 'bash --rcfile x -i',
  'pwsh -WindowStyle Hidden -NoExit -File x.ps1', 'pwsh -wd C:\\x -NoExit -Command x', 'sqlite3 x.db -interactive', 'py -2', 'ruby -i', 'ssh -L 8080:localhost:80 me@host',
  'sqlite3 -header x.db -interactive', 'psql -q', '# note\npython', "# don't\npython", 'python # start', '<# note #>; python',
  'rg a#b; python', 'echo "# a"; python',
  'echo "a,"\npython', 'Get-Command git,\n  node\npython', 'python -i|rg -i a', 'bash +e -i', 'bash +o posix -i', 'ssh -o "StrictHostKeyChecking no" me@host',
  'wsl --cd "C:\\my dir"'];
