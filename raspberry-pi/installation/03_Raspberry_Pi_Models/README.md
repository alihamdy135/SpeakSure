# Raspberry Pi compact model files

`predict.py` and `serve.py` load small JSON decision-tree exports on Raspberry Pi OS (32-bit). These structured benchmark models are lightweight local outputs; they are not the full transformer grader. Physical microphone, speaker, LCD, and Pi validation depends on the connected hardware.

The `.env.example` file contains blank credential values. Copy it to a local `.env` only when configuring cloud/API integration. Never publish the completed file. The Pi upload client is under `raspberry-pi/device-client/` and is mirrored into the installation package.
