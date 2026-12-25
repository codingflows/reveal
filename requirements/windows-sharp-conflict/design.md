# Dependency ownership

Commit `741672857` deleted the two speech recognition consumers, `wasmSttService.ts` and `wasmSttWorker.ts`. The root and UI manifests still pulled in Transformers 2.17.2, which requires `sharp@^0.32.0`. Its libvips 8.14.5 and the root version's libvips 8.18.8 both load as `libvips-42.dll`. Reversing the load order still produced native warnings.

Remove both dependency entries, the unused UI declaration and their unreachable lock entries. This keeps the image scripts on `sharp@0.35.6` without overriding a dependency's supported range. On rebase, check for new speech imports before applying the removal.

The shared speech worker in `packages/ui/src/lib/voice/speech.worker.ts` uses `onnxruntime-web/wasm`. The server's local safety model resolves its native runtime from its model directory. Both paths stay unchanged across hosts.
