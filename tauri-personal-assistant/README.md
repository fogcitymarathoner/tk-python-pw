# Testing Commands
```
npm test — Jest
```
```
npm run test:coverage — Jest with coverage
```
```
npm run test:e2e — Playwright
```

## Payload CMS

The Payload CMS card manages the Compose project in `../docker/payload`. Start runs `docker compose up -d --build`; Stop runs `docker compose down` and preserves the database volume. The card links to <http://localhost:3000> and can create a timestamped PostgreSQL backup alongside the other repository backups.

Start Docker Desktop normally. If Docker or the Compose project is unavailable, the card displays the reason and disables its actions until Docker is available again.

## Windows release

The Windows app uses Tauri and WebView2. Use its window to start, stop, rebuild, open, and view logs for the managed apps. Closing the window leaves managed apps running.

On Windows, run `npm run build:desktop` to build and deploy the app to `%LOCALAPPDATA%\Programs\PersonalAssistant\personal-assistant.exe`. Close the installed app before replacing it. The desktop shortcut can keep pointing to that location.

Use the deployed copy for launching. Builds produced in a sandboxed workspace can inherit a Low integrity label, which can prevent WebView2 from starting. The deployment copies the build into the normal per-user installation directory and verifies its hash. Local builds remain unsigned and may trigger SmartScreen. Keep Defender enabled.

## Python REPLs

The **Python 3.11 REPL** and **Python 3.13 REPL** buttons open a new interactive console in `C:\Users\marc`. They run `C:\Users\marc\AppData\Local\Programs\Python\Python311\python.exe` and `C:\Users\marc\AppData\Local\Programs\Python\Python313\python.exe` respectively. Closing the assistant leaves the REPLs open.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
