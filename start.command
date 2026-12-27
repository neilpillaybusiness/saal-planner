#!/bin/bash
# Double-click on a Mac, or run ./start.command on Linux. Builds the planner the first time, then opens it.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "This needs Node. Get it from https://nodejs.org, then start this again."; read -r -p "Press Enter to close."; exit 1; }
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' || { echo "Your Node is too old. Get the latest from https://nodejs.org, then start this again."; read -r -p "Press Enter to close."; exit 1; }
[ -f dist/index.html ] || { echo "First run: setting up. This takes a minute."; npm ci --silent && npm run build --silent || { echo "Setup did not finish. Check your internet and start this again."; read -r -p "Press Enter to close."; exit 1; }; }
URL="http://localhost:${PORT:-8080}"; (sleep 1.5; { command -v open >/dev/null && open "$URL"; } || { command -v xdg-open >/dev/null && xdg-open "$URL"; }) >/dev/null 2>&1 &
exec node server/server.mjs
