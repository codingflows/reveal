# Windows sharp conflict

On Windows x64, loading `@xenova/transformers` before the root `sharp` in one Node process caused `ERR_DLOPEN_FAILED`. Both packages loaded in separate processes. The failure occurred in a dependency check. No current application caller was found.

Remove the unused speech dependency from the root and UI workspaces. A fresh install and an updated checkout must both resolve a single version of `sharp`, keep the current speech worker functional and preserve the versions of all remaining packages.
