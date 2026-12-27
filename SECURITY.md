# Security

Scene reports may contain an entire document. Use MCP only in a dedicated
workspace with trusted clients. Discovery runs a fixed module probe using the
operator-configured Python executable. It never installs packages. For optional
font instancing and OCR, use trusted local fonts and language data. A corrected
scan is a derivative. Retain the original separately. OCR redrawing and
searchable overlays are unsuitable for removing sensitive material.

Use a dedicated, access-controlled directory for MCP. A client can read reports, request conversions and create new PDFs there. CLI queues require exclusive use of their input, output and journal directories. Filesystem checks assume other local processes cannot race or tamper with these directories. Keep report files private. They can contain names, code points and provenance. The companion only serves the built site on 127.0.0.1 and does not accept document uploads. The optional offline cache stores application files and public assets. Clear the site's data to remove it.

Use the timed SDK run method for normal jobs. Treat Python, LibreOffice, configured executables and installed fonts as trusted local software. Use only trusted inputs for Office printing and isolate untrusted files at OS level. Content filtering cannot provide a sandbox for an external program. The original scan remains beneath repaired areas. Do not rely on visual replacement for redaction.

[Report a vulnerability privately](https://github.com/styayur/Caligura/security/advisories/new). Security fixes target the [latest stable release](https://github.com/styayur/Caligura/releases/latest). Include the affected version or commit and a minimal, redacted example. Do not attach confidential documents.

The browser uses a module worker, a restrictive content security policy and blob downloads. No telemetry or document upload. The CLI isolates the parser in a timed worker, checks sizes and creates output exclusively. Scripts, attachments, automatic actions, interactive forms, protected documents and excessive page counts are rejected. The application never follows PDF links. The CLI and the browser reparse output before delivery. These checks cannot prove arbitrary inputs safe. Compressed streams and native WebAssembly allocations can still exhaust resources. Use OS-level isolation and memory limits for untrusted documents. Direct SDK callers must provide a timeout and isolation. Keep the runtime patched.
