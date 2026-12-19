#!/usr/bin/env python3
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).resolve().parent / "raspberry-pi/scripts/configure_pi_wifi.py"), run_name="__main__")
