# SpeakSure connection and installation

Install Raspberry Pi OS Lite (32-bit), enable SSH, connect the Pi to an internet-capable Wi-Fi network and install with `bash install_pi.sh`. Configure `device.env` from `device.env.example`; keep the real file private.

The record button is a momentary normally-open switch between physical pin 11 (BCM GPIO 17) and physical pin 6 (GND). The service enables the internal pull-up. Do not wire the button to 3.3 V or 5 V.

Check the microphone with `arecord -l`, choose the actual ALSA capture device in `device.env`, and verify the speaker separately. Install and test the Waveshare vendor LCD driver before starting the service with `bash install_startup.sh`. The website must queue a prompt before the physical button starts a recording.

Use `sudo journalctl -u speaksure-device -n 40 --no-pager` for device logs. The Pi needs outbound internet access to the website; a direct Ethernet cable to a laptop does not provide internet unless the laptop shares its connection.
