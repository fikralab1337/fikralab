# Security Summary

**Reviewed Files**: 90  
**Issues Resolved**: 8  

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| DOM Cross-Site Scripting (HTML Editor) | `src/components/DeveloperWorkbenchesA.tsx` | 1640–1696 | Raw user-editable HTML source and pasted rich-text markup were assigned straight to `editorRef.current.innerHTML`. | High | Fixed | Added `DOMParser`-based `sanitizeWysiwygHtml` allowlist sanitizer (`src/core/imageEngine.ts:2112`) permitting only safe formatting tags and `http:`/`https:`/`mailto:` links with `rel="noopener noreferrer"`. |
| Markdown Preview & Export XSS | `src/components/DeveloperTransformWorkbench.tsx` | 164, 356, 423 | Raw HTML tags and attributes emitted by `marked.parse()` rendered into a `same-origin` preview `<iframe>` and exported `.html` downloads without sanitization. | High | Fixed | Sanitized rendered and exported HTML with `sanitizeHtmlMarkup` (`src/core/imageEngine.ts:2016`) and removed `allow-same-origin` from the iframe `sandbox` (`sandbox="allow-modals"`). |
| HTML & CSS Sanitizer Bypasses | `src/core/imageEngine.ts`, `src/core/pdfEngine.ts` | 1979–2111, 2295–2320 | Regex-only filters missed nested/obfuscated tags (`<noscript>`, `<meta>`, `<base>`, `<form>`, `<foreignObject>`), `srcdoc`/`formaction`/`xlink:href`, `vbscript:`/`data:text/html` URIs, and unsafe CSS (`@import`, `expression()`, `-moz-binding`, `behavior:`). | High | Fixed | Replaced regex-only filtering with `DOMParser` DOM traversal (`sanitizeHtmlMarkup`), safe CSS sanitization (`sanitizeCssSnippet`), and strict XHTML serialization before SVG/PDF rendering. |
| Remote HTML/CSS Proxy Hardening | `server/publicHtmlFetcher.ts`, `electron/publicHtmlFetcher.ts` | 84–294, 164–300 | External CSS fetches used unbounded `res.text()`, HTML sanitization missed nested tag reconstruction and CSS escape/HTML entity bypasses, and duplicated SSRF code lived in `server.ts`. | Medium | Fixed | Extracted `server/publicHtmlFetcher.ts` using shared SSRF validators, added iterative tag stripping, HTML/CSS entity decoding checks, streamed CSS byte caps (`readResponseTextCapped`), and URL length limits (`server.ts:51`). |
| FFmpeg Redirect & Protocol SSRF Hardening | `server/mediaService.ts`, `electron/mediaDownloader.ts` | 402–450, 1639–1650, 1855–1856, 350–383, 932–950 | Validated media URLs were passed directly to `ffmpeg`, which could follow unvalidated HTTP redirects or probe non-HTTP protocols on crafted streams. | High | Fixed | Re-resolved HTTP 3xx hops through `validatePublicHttpUrl` right before spawning `ffmpeg` (`resolveValidatedHttpRedirects`) and enforced `-protocol_whitelist http,https,tcp,tls,crypto` (or `file,pipe` for local desktop files). |
| HTTP Response Header Crash & Injection | `server.ts`, `server/mediaService.ts`, `electron/main.ts`, `electron/mediaDownloader.ts` | 137, 387–400, 201, 335–348 | Non-ASCII filenames (e.g., Arabic titles) in `Content-Disposition: attachment; filename="..."` could throw `ERR_INVALID_CHAR` in Node HTTP responses or allow header delimiter characters. | Medium | Fixed | Added `formatContentDispositionAttachment` / `formatDesktopContentDispositionAttachment` emitting stripped ASCII fallbacks plus RFC 5987 `filename*=UTF-8''...` encoding. |
| Desktop IPC Format Allowlist Validation | `electron/main.ts` | 735–746 | `fikralab:media-save` normalized `targetFormat` without rejecting unsupported extensions before constructing dialog filenames and save filters. | Low | Fixed | Enforced `isValidDesktopMediaFormat` allowlist check prior to `getSuggestedMediaFilename` and `dialog.showSaveDialog`. |
| Electron Bridge & HTML Import Consistency | `src/screens/PdfStudioScreen.tsx` | 962–1030 | Public HTML URL loading bypassed the Electron desktop bridge and local `.html` file imports relied on basic regex stripping without JSON content-type checks. | Medium | Fixed | Routed desktop requests through `getDesktopBridge()?.fetchPublicHtml`, verified `application/json` responses on web fetch, and applied `sanitizeHtmlMarkup` / `sanitizeCssSnippet` to imported HTML/CSS. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firestore RBAC & Input Validation | `firestore.rules` | Enforces verified-email authentication, strict user/admin role checks, immutable ownership, bounded string lengths, and server timestamps; verified with `npm run lint:rules`. |
| API Keys & Server Secrets | `server/pdfAiService.ts` | Gemini API access stays server-side using `process.env.GEMINI_API_KEY` with structured JSON error handling and never exposes credentials to client bundles. |
| Electron Renderer Isolation | `electron/main.ts` | BrowserWindow runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, sender origin/mainFrame IPC validation, strict HTTPS host allowlist for external navigation, and path-confined offline vault writes. |
| HTTP Security Headers & CORS | `server.ts` | Disables `x-powered-by`, enforces `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` across all routes (preserving cross-origin preview framing), and scopes CORS exclusively to extension origins on `/api/media/*`. |
| Media Subprocess Execution | `server/mediaService.ts`, `electron/mediaDownloader.ts` | Executes `yt-dlp` and `ffmpeg` via `spawn`/`execFile` with `shell: false`, `--` option separators, duration/size caps (`900s`, `250 MB`), and protocol whitelisting. |

---

## PoC Verification

### Unsanitized HTML Execution in Developer WYSIWYG Editor
#### Summary
| Field | Value |
|---|---|
| Issue Type | DOM-Based Cross-Site Scripting (XSS) |
| Impact | High |
| Affected File | `src/components/DeveloperWorkbenchesA.tsx:1640` |
| Test Scenario | Typing or pasting `<img src=x onerror=alert(1)>` or `<a href="javascript:alert(1)">Click</a>` into the HTML source textarea or editable pane. |

#### How It Was Fixed
All HTML entering or leaving `HtmlWysiwygBench` now passes through `sanitizeWysiwygHtml` (`src/core/imageEngine.ts:2112`), which parses markup in a detached `DOMParser` document and rebuilds nodes using an explicit safe-tag and safe-URI allowlist.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `textarea` `onChange` (`src/components/DeveloperWorkbenchesA.tsx:1693`) or editable `onInput` (`1650`) | Handler calls `sanitizeWysiwygHtml` |
| 2 | `sanitizeWysiwygHtml` parses input (`src/core/imageEngine.ts:2117`) and skips `<img>`, `onerror`, and `javascript:` `href` values | Dangerous tags and URI schemes stripped |
| 3 | Cleaned DOM is written back to `editorRef.current.innerHTML` (`src/components/DeveloperWorkbenchesA.tsx:1695`) | **Handled Safely** (no executable markup remains) |

#### Conclusion
**Fix Verified** - Neither `<img onerror=...>` nor `javascript:` links survive `sanitizeWysiwygHtml` before reaching `innerHTML`.

---

### Unsanitized Markdown Preview and Downloaded HTML Export
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Scripting in Live Preview & Exported HTML |
| Impact | High |
| Affected File | `src/components/DeveloperTransformWorkbench.tsx:164` |
| Test Scenario | Converting Markdown containing `<script>alert(document.domain)</script><a href="javascript:alert(1)">link</a>` and opening live preview or downloading `.html`. |

#### How It Was Fixed
Output HTML from `marked.parse()` is sanitized through `sanitizeHtmlMarkup` (`src/components/DeveloperTransformWorkbench.tsx:164, 356`), and the preview `<iframe>` drops `allow-same-origin` (`sandbox="allow-modals"` at line 423).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `runCodeTransform('markdown-to-html', input)` produces raw HTML containing inline `<script>` / `javascript:` links | Raw HTML enters workbench |
| 2 | `sanitizeHtmlMarkup(result.output)` removes `<script>` and neutralizes `javascript:` to `#blocked` (`src/core/imageEngine.ts:2016–2081`) | Executable constructs stripped |
| 3 | `iframe` renders `srcDoc={markdownPrintableDoc}` with `sandbox="allow-modals"` (no `allow-same-origin` or `allow-scripts`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Scripts and unsafe URIs are stripped from both the isolated preview frame and downloaded HTML exports.

---

### HTML and CSS Sanitizer Bypass in Preview/PDF Renderers
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sanitizer Bypass via Nested Tags, CSS Directives, and Alternative Event Attributes |
| Impact | High |
| Affected File | `src/core/imageEngine.ts:1979`, `src/core/pdfEngine.ts:2295` |
| Test Scenario | Supplying `<svg onload=alert(1)>` or `<a xlink:href="javascript:alert(1)">` alongside `@import url(https://evil.example/x.css)` or `behavior: url(...)` CSS payloads. |

#### How It Was Fixed
Replaced ad-hoc regexes with `DOMParser`-based attribute/tag sanitization (`sanitizeHtmlMarkup`) and CSS directive stripping (`sanitizeCssSnippet`) across both `imageEngine.ts` and `pdfEngine.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Markup and CSS enter `buildSafeHtmlDocument` (`src/core/imageEngine.ts:2161`) or `buildSanitizedHtmlSvgDataUrl` (`src/core/pdfEngine.ts:2292`) | Enters sanitization pipeline |
| 2 | `sanitizeHtmlMarkup` strips `on*`, `srcdoc`, `formaction`, `xlink:href`, and blocked tags; `sanitizeCssSnippet` strips `@import`, `behavior:`, `-moz-binding:`, `expression()`, and unsafe `url(...)` | Active HTML/CSS payloads neutralized |
| 3 | Output is serialized to well-formed XHTML and safe `<style>` text | **Handled Safely** |

#### Conclusion
**Fix Verified** - `DOMParser` normalization and CSS filtering eliminate tag/attribute and CSS injection bypasses.

---

### Remote Webpage Proxy SSRF & CSS Obfuscation Hardening
#### Summary
| Field | Value |
|---|---|
| Issue Type | SSRF / Unbounded CSS Response / HTML Filter Evasion |
| Impact | Medium |
| Affected File | `server/publicHtmlFetcher.ts:84`, `electron/publicHtmlFetcher.ts:164` |
| Test Scenario | Requesting `/api/fetch-html?url=http://169.254.169.254/latest/meta-data/` or a public page referencing a multi-megabyte CSS file with `<scr<script>ipt>` or `&#106;avascript:` URIs. |

#### How It Was Fixed
Consolidated server fetching in `server/publicHtmlFetcher.ts` using `validatePublicHttpUrl` (`server/mediaService.ts:200`), enforced streamed `readResponseTextCapped` limits on external stylesheets, and added iterative multi-pass stripping with numeric entity/CSS escape checks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `http://169.254.169.254/latest/meta-data/` reaches `validatePublicHttpUrl` (`server/publicHtmlFetcher.ts:317`) | Blocked at IP range check (`169.254.0.0/16`) |
| 2 | Valid external stylesheets stream via `readResponseTextCapped(res, remainingBytes)` (`server/publicHtmlFetcher.ts:211`) | Capped within 512 KB total CSS budget |
| 3 | `sanitizeFetchedHtml` iteratively removes reconstructed tags and entity-encoded `javascript:` URIs | **Handled Safely** |

#### Conclusion
**Fix Verified** - Private IP requests fail before network I/O and fetched HTML/CSS stays strictly bounded and sanitized.

---

### FFmpeg Redirect Follow-Up & Protocol Restriction Hardening
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery (SSRF) via FFmpeg Redirects & Protocols |
| Impact | High |
| Affected File | `server/mediaService.ts:402`, `electron/mediaDownloader.ts:350` |
| Test Scenario | Cached media URL redirecting via `HTTP 302 Location: http://127.0.0.1:8080/internal.mp4` or using a non-HTTP FFmpeg protocol specifier. |

#### How It Was Fixed
Added `resolveValidatedHttpRedirects` right before invoking FFmpeg so each `3xx` hop passes through `validatePublicHttpUrl`, and passed `-protocol_whitelist http,https,tcp,tls,crypto` (or `file,pipe` for local desktop files) ahead of `-i`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `prepareMediaDownload` / `saveDesktopMediaToFile` calls `resolveValidatedHttpRedirects` (`server/mediaService.ts:1855`, `electron/mediaDownloader.ts:932`) | Follows redirect hops with `redirect: 'manual'` |
| 2 | Redirect target `http://127.0.0.1:8080/...` enters `validatePublicHttpUrl` (`server/mediaService.ts:423`) | Rejected immediately as loopback IP |
| 3 | Validated URL passes to `ffmpeg` with `-protocol_whitelist http,https,tcp,tls,crypto` (`server/mediaService.ts:1639`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - FFmpeg only receives redirect-validated public HTTP(S) destinations and cannot invoke arbitrary network or file protocols on remote streams.

---

### Non-ASCII Filename Crash & Header Safety in Content-Disposition
#### Summary
| Field | Value |
|---|---|
| Issue Type | HTTP Header Injection / Runtime Exception on Unicode Filenames |
| Impact | Medium |
| Affected File | `server.ts:137`, `electron/main.ts:201` |
| Test Scenario | Downloading a media item whose source title contains Arabic characters or quote/semicolon/newline bytes (`"عنوان فيديو"\r\nX-Injected: 1`). |

#### How It Was Fixed
Created `formatContentDispositionAttachment` (`server/mediaService.ts:387`) and `formatDesktopContentDispositionAttachment` (`electron/mediaDownloader.ts:335`) to emit a sanitized ASCII `filename="..."` fallback alongside RFC 5987 `filename*=UTF-8''...`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Media filename passes into `res.setHeader('Content-Disposition', ...)` (`server.ts:137`) | Invokes `formatContentDispositionAttachment` |
| 2 | Control chars (`\r`, `\n`, `\0`, `"`, `;`, `\`) are stripped, non-ASCII chars become safe ASCII fallback, and UTF-8 bytes are percent-encoded | Valid single-line ASCII HTTP header emitted |
| 3 | Express/Electron sends attachment header without throwing `ERR_INVALID_CHAR` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unicode titles and delimiter characters cannot crash Node HTTP header serialization or inject extra headers.

---

### Desktop IPC Export Format Allowlist Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated IPC Input Reaching Native Save Dialog |
| Impact | Low |
| Affected File | `electron/main.ts:737` |
| Test Scenario | Invoking `fikralab:media-save` with an unexpected `targetFormat` string such as `exe` or `mp4/../../evil`. |

#### How It Was Fixed
Added `isValidDesktopMediaFormat` validation (`electron/mediaDownloader.ts:331`) in `electron/main.ts:737` before generating the default filename or opening `dialog.showSaveDialog`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | IPC call arrives at `fikralab:media-save` (`electron/main.ts:735`) | `rawFormat` normalized |
| 2 | `if (!isValidDesktopMediaFormat(rawFormat))` (`electron/main.ts:737`) checks `VALID_FORMATS` | Unsupported format rejected early |
| 3 | Handler returns `{ ok: false, error: 'Unsupported media format requested.' }` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only explicitly supported video, audio, and image container extensions reach the Electron save dialog.

---

### Electron Bridge Routing & Content-Type Verification for HTML-to-PDF
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Content-Type Check & Unsanitized Local HTML Import |
| Impact | Medium |
| Affected File | `src/screens/PdfStudioScreen.tsx:962` |
| Test Scenario | Loading an invalid protocol URL (`file:///etc/passwd`), an upstream HTML error page from `/api/fetch-html`, or a local `.html` file containing `<img onerror=alert(1)>`. |

#### How It Was Fixed
Updated `handleLoadPublicHtmlUrl` to validate `http:`/`https:` URLs, invoke `getDesktopBridge()?.fetchPublicHtml` in desktop builds, require `application/json` content-type on web responses, and sanitize both fetched and local HTML/CSS via `sanitizeHtmlMarkup` and `sanitizeCssSnippet`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `handleLoadPublicHtmlUrl` parses URL (`src/screens/PdfStudioScreen.tsx:973`) | Rejects non-HTTP(S) schemes before request |
| 2 | Response checks `ct.includes('application/json')` (`src/screens/PdfStudioScreen.tsx:990`) or routes via Electron IPC | Rejects non-JSON error pages |
| 3 | Imported HTML/CSS passes through `sanitizeHtmlMarkup` and `sanitizeCssSnippet` (`src/screens/PdfStudioScreen.tsx:1001, 1022`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - HTML-to-PDF URL fetching and local file imports enforce strict scheme, JSON response, and DOM sanitization checks.
