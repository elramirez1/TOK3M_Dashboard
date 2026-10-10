# TOK3M Pipeline v2.0-ULTRA (Versión Respaldo)

- **Fecha de Respaldo:** 2026-10-09
- **Motor de Transcripción:** OpenAI Whisper Turbo nativo sobre PyTorch (`import whisper`) con Greedy Decoding FP16 (`beam_size=1`, `temperature=0.0`).
- **Características clave:**
  - Descarga SFTP multi-hilo independiente con 3 workers.
  - Conversión paralela multi-núcleo a MP3 con PyDub.
  - Inserciones por lotes (batch commits) en SQLite con WAL mode.
  - Motor de Auto-Curación y Sincronización Automática (`auto_sanar_y_sincronizar_dashboard`) en bloque `finally`.
  - Blindaje numérico y temporal contra valores `'None'` y formatos no estándar.
  - Rendimiento medio: ~3.3 segundos por llamada en NVIDIA RTX 3050.
