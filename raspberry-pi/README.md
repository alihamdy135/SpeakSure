# Raspberry Pi device

`installation/` contains the Raspberry Pi OS installer, local compact model predictors, LCD/audio/GPIO device service, and button check script. `device-client/submit_attempt.py` is the canonical upload client; the package builder mirrors it into the Pi install tree. `scripts/` holds laptop-side Wi-Fi/SD-card helpers, package creation, and SSH updates.

## Button wiring

Use the momentary normally-open push button between:

| Button terminal | Raspberry Pi connection |
|---|---|
| One side | Physical pin 11 (BCM GPIO 17) |
| Other side | Physical pin 6 (GND) |

The software uses GPIO 17 with the internal pull-up. Do not connect the switch to 3.3 V or 5 V. A four-leg tactile switch has two internally common legs on each side; connect one leg from each side of the switch.

## Configure and install

1. Flash Raspberry Pi OS Lite (32-bit), enable SSH, and connect the Pi to the same internet-capable network as the website.
2. Copy `installation/` to the Pi as `~/SpeakSure_Pi_Install/` or use the SD-card package helper.
3. On the Pi, run:

   ```bash
   cd ~/SpeakSure_Pi_Install/07_Connection_and_Setup
   bash install_pi.sh
   ```

4. Copy `device.env.example` to `device.env`, set the deployed HTTPS `SPEAKSURE_URL`, a private `SPEAKSURE_DEVICE_TOKEN`, and the ALSA microphone/speaker values. Keep `device.env` private.
5. Install the device service after confirming the Waveshare vendor LCD driver and audio devices:

   ```bash
   bash install_startup.sh
   sudo systemctl status speaksure-device
   sudo journalctl -u speaksure-device -n 40 --no-pager
   ```

The physical button starts/stops Arabic recording only after the website queues a prompt. The LCD shows the device and recording states. The Pi requires outbound access to the website; Ethernet to a laptop alone does not provide internet unless the laptop shares its connection.

## Laptop-side scripts

- `scripts/update_pi.sh --lcd-only <PI_IP>` transfers the current worker/client files and restarts the Pi service. The root-level `update_pi.sh` remains as a compatibility wrapper.
- `scripts/build_pi_package.sh` creates the local `SpeakSure_Pi_Install.zip` archive for the SD-card workflow.
- `scripts/stage_speaksure_card.sh` checks the expected mounted boot partition before copying the installer and bootstrap script.
- `scripts/configure_pi_wifi.py` configures Wi-Fi on a mounted Pi root filesystem; it does not configure a live device over SSH.

No Wi-Fi password, SSH password, access token, database string, or API key is included in this repository. Physical LCD, mic, speaker and network behavior depends on the hardware and local configuration.
