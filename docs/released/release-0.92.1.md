# Slate Viewer 0.92.1: the Windows setup is signed

No app change. The release workflow now signs `SlateViewer-windows-x64-setup.exe` with Azure Trusted Signing (ZAPTRONICS LIMITED, the same account and profile as mtsync in davezap/metatrash) and checks the signature before publishing. Since 0.62.0 the updater runs only a setup signed by ZAPTRONICS LIMITED, and no Slate Viewer setup had ever been signed, so every in-app update on Windows was refused with "NotSigned".

Needs, once: a GitHub environment `release` in davezap/slate.viewer with variables AZURE_CLIENT_ID, AZURE_TENANT_ID and AZURE_SIGNING_PROFILE (the same values as davezap/metatrash), and in Azure a federated credential on that app registration for `repo:davezap/slate.viewer:environment:release`.
