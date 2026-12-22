"""Send new lines from a device's log files to HQ-MON1 as syslog over UDP."""
import glob
import socket
import sys
import time

name, folder = sys.argv[1], sys.argv[2]
sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
files = {}
while True:
    for path in glob.glob(folder + "/*.log"):
        if path not in files:
            files[path] = open(path, errors="replace")
        tag = path.rsplit("/", 1)[-1][:-4]
        while True:
            start = files[path].tell()
            line = files[path].readline()
            if not line.endswith("\n"):
                files[path].seek(start)
                break
            text = f"<134>{time.strftime('%b %e %H:%M:%S')} {name} {tag}: {line.strip()}"
            while True:
                try:
                    sock.sendto(text.encode()[:1400], ("10.10.20.30", 514))
                    break
                except OSError:
                    time.sleep(1)
    time.sleep(0.5)
