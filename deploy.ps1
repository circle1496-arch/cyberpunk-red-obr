$env:VITE_BASE = "/cyberpunk-red-obr/"
npm run build
if ($LASTEXITCODE -ne 0) { exit 1 }

git push origin main
if ($LASTEXITCODE -ne 0) { exit 1 }

Push-Location dist
if (Test-Path .git) { Remove-Item -Recurse -Force .git }
git init
git checkout -b gh-pages
git add -A
git commit -m "deploy: update GitHub Pages"
git push -f https://github.com/circle1496-arch/cyberpunk-red-obr.git gh-pages
$code = $LASTEXITCODE
Pop-Location
if (Test-Path dist/.git) { Remove-Item -Recurse -Force dist/.git }
exit $code
