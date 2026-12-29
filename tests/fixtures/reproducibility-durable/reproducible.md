# Reproducible builds

## Per-leg status

| leg | exe scope | status | proving dispatch |
| --- | --- | --- | --- |
| linux-gnu × x86_64 | published bytes (unsigned) | proven | run 44983654950 and run 45000701327 |
| linux-gnu × arm64 | published bytes (unsigned) | pending | - |
| linux-musl × x86_64 | published bytes (unsigned) | pending | - |
| linux-musl × arm64 | published bytes (unsigned) | pending | - |
| macos × x86_64 | pre-signing digest (codesign rewrites the published exe) | pending | - |
| macos × arm64 | pre-signing digest (codesign rewrites the published exe) | proven | - |
| windows × ucrt64 | published bytes (unsigned today; the compare reads the presign record the day Authenticode arms) | proven | - |
| windows × ucrt-arm64 | published bytes (unsigned today; same presign handling) | pending | - |
