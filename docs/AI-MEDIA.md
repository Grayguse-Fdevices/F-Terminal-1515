# AI media (USB) for Lookup › LLM

GrayGuse runs **llama.cpp's `llama-server`** directly from the USB stick. You do **not** need llamafile or Ollama.

```
X:\GRAYGUSE_AI\
   runtime\     ← every file from a llama.cpp Windows release zip (llama-server.exe + its .dll files)
   models\      ← your model, e.g. Qwen3-8B-Q4_K_M.gguf
```

1. Download a Windows build of llama.cpp from https://github.com/ggml-org/llama.cpp/releases
   - `llama-…-bin-win-cpu-x64.zip` works on any PC; `…-win-vulkan-x64.zip` uses most GPUs (faster).
2. Unzip **all** files into `GRAYGUSE_AI\runtime\` (llama-server.exe needs the DLLs beside it).
   If Windows marks the zip as downloaded, right-click it → Properties → **Unblock** before unzipping.
3. Copy the `.gguf` into `GRAYGUSE_AI\models\`.
4. In GrayGuse: Lookup › LLM → it detects the stick → choose the model → START.

Notes
- Qwen3-8B Q4_K_M is ~5 GB: needs ≥ 8 GB free RAM; loading from USB 3 takes ~1–2 minutes; CPU-only replies are a few words per second.
- The server is bound to 127.0.0.1 (this PC only) on port 18427. Nothing is sent online; F3 does not block it.
- Qwen3 "thinking" is shown collapsed under REASONING.
- Press STOP RUNTIME before removing the stick. If the stick is pulled while running, GrayGuse reports RUNTIME STOPPED.
