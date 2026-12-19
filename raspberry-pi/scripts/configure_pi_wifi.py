#!/usr/bin/env python3
"""Add a WPA2-Personal profile to the mounted Pi SD card; run on laptop with sudo."""
import argparse
import getpass
import hashlib
import os
from pathlib import Path
import subprocess
import uuid

ROOT = Path('/run/media/alihamdi/rootfs')

def make_profile(ssid, password, name='SpeakSure WiFi', priority=100):
    raw = ssid.encode('utf-8')
    if not 1 <= len(raw) <= 32:
        raise ValueError('Wi-Fi name must contain 1-32 UTF-8 bytes.')
    if not 8 <= len(password.encode('utf-8')) <= 63:
        raise ValueError('WPA2 password must contain 8-63 UTF-8 bytes.')
    # Derive the WPA2 key locally instead of storing the typed password verbatim.
    psk = hashlib.pbkdf2_hmac('sha1', password.encode('utf-8'), raw, 4096, 32).hex()
    encoded_ssid = ';'.join(str(b) for b in raw) + ';'
    return ('[connection]\nid=' + name + '\nuuid=' + str(uuid.uuid4()) +
            f'\ntype=wifi\nautoconnect=true\nautoconnect-priority={priority}\n\n'
            '[wifi]\nmode=infrastructure\nssid=' + encoded_ssid + '\n\n'
            '[wifi-security]\nkey-mgmt=wpa-psk\npsk=' + psk + '\n\n'
            '[ipv4]\nmethod=auto\n\n[ipv6]\nmethod=auto\n')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--additional', action='store_true',
                        help='add a preferred second network and preserve the first profile')
    parser.add_argument('--rootfs-device', default='/dev/mmcblk0p2',
                        help='device shown for the card’s rootfs partition (for a USB reader)')
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit('Run this script in your laptop terminal using sudo python3.')
    mount = subprocess.run(
        ['findmnt', '-n', '-o', 'SOURCE', '--mountpoint', str(ROOT)],
        capture_output=True, text=True,
    )
    if mount.returncode != 0:
        raise SystemExit(
            f'Pi rootfs is not mounted at {ROOT}. Insert the Pi SD card and open '
            'its rootfs partition in Files. No changes made.'
        )
    device = mount.stdout.strip()
    if device != args.rootfs_device:
        raise SystemExit(f'Expected Pi rootfs on {args.rootfs_device}, found {device}. '
                         'Stopped without changing files.')
    if 'ID=raspbian' not in (ROOT/'etc/os-release').read_text():
        raise SystemExit('This mount does not look like Raspberry Pi OS. Stopped.')
    directory = ROOT/'etc/NetworkManager/system-connections'
    if directory.resolve() != directory or not directory.is_dir():
        raise SystemExit('Expected NetworkManager directory is missing or redirected.')
    filename = 'speaksure-wifi-additional.nmconnection' if args.additional else 'speaksure-wifi.nmconnection'
    target = directory / filename
    if target.exists():
        raise SystemExit('SpeakSure Wi-Fi profile already exists. No changes made.')
    print('For home WPA2-Personal Wi-Fi (not enterprise login or WPA3-only).')
    ssid=input('Wi-Fi network name (SSID), exactly as shown: ')
    password=getpass.getpass('Wi-Fi password (hidden): ')
    if password != getpass.getpass('Repeat Wi-Fi password (hidden): '):
        raise SystemExit('Passwords differ. No changes made.')
    if args.additional:
        content = make_profile(ssid, password, name='SpeakSure additional WiFi', priority=110)
    else:
        content = make_profile(ssid, password)
    fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())
    os.chown(target,0,0)
    os.chmod(target,0o600)
    os.sync()
    print('Wi-Fi profile saved with root ownership and private permissions.')
    print('Safely eject both SD partitions. Boot the Pi with its USB Wi-Fi adapter attached.')
    print('The derived key in this profile is still sensitive; do not share the file.')

if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.SubprocessError) as error:
        raise SystemExit(str(error))
