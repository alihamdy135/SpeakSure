#!/usr/bin/env python3
"""Show live pressed/released state for the SpeakSure momentary button."""

import os
import time

from gpiozero import Button


def bcm_pin_to_physical(pin):
    # Pin number lookup used by this project (BCM 17 is physical pin 11).
    return {17: 11}.get(pin, "check GPIO/physical-pin mapping")


bcm_pin = int(os.environ.get("SPEAKSURE_BUTTON_BCM", "17"))
button = Button(bcm_pin, pull_up=True, bounce_time=0.08)

print(f"Monitoring BCM GPIO {bcm_pin} (physical pin {bcm_pin_to_physical(bcm_pin)}). Ctrl+C to stop.", flush=True)
print("State: ON / PRESSED" if button.is_pressed else "State: OFF / RELEASED", flush=True)

try:
    previous = button.is_pressed
    while True:
        current = button.is_pressed
        if current != previous:
            print("State: ON / PRESSED" if current else "State: OFF / RELEASED", flush=True)
            previous = current
        time.sleep(0.03)
except KeyboardInterrupt:
    print("\nButton check stopped.", flush=True)
finally:
    button.close()
