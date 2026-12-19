# Security review

## Scope and findings

The previous Jupyter integration forwarded server output to the app's logs. Jupyter can print bearer-token URLs. Anyone with a valid token and access to the server could potentially execute code as the Windows user. The source does not establish whether a past server was reachable remotely or whether anyone accessed it. Historical access logs were unavailable.

Jupyter management has been removed. Existing external Jupyter instances and their settings are unaffected. If a token may have been exposed, stop the affected server and start a new one.

## Current behavior

- The Tauri interface has a content security policy.
- Process output redacts lines containing `token=`. This is not a general-purpose secret scrubber.
- Local programs and Docker commands are launched from configured project paths and the system PATH. Trust those projects and executables before starting them.
- Repository and database backups can contain sensitive data. Restrict access to them.
- Payload's Compose configuration is intended for local development. Replace its default secret and database credentials before using it beyond that setting.

## Windows startup

Local builds are unsigned and may trigger SmartScreen. Keep Defender enabled and review any actual detection. A trusted signing identity is needed for publisher signing, and reputation can still affect warnings.

Sandbox-produced executables can inherit Low integrity and fail to initialize WebView2. The desktop build command deploys a verified copy into the normal per-user Programs folder. The app rejects restricted-integrity launches before acquiring its single-instance lock.
