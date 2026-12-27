# Security

Report vulnerabilities privately via GitHub security reporting where available. Supply a minimal synthetic reproducer and version. Do not attach confidential documents.

The browser uses a module worker, a restrictive content security policy and blob downloads. No telemetry or document upload. The CLI isolates the parser in a timed worker, checks sizes and creates output exclusively. Scripts, attachments, automatic actions, interactive forms, protected documents and excessive page counts are rejected. The application never follows PDF links. The CLI and the browser reparse output before delivery. These checks cannot prove arbitrary inputs safe. Compressed streams and native WebAssembly allocations can still exhaust resources. Use OS-level isolation and memory limits for untrusted documents. Direct SDK callers must provide a timeout and isolation. Keep the runtime patched.
