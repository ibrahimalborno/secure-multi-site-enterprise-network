"""Hold one SMTP session open while the primary firewall stops."""
import smtplib
import sys
import time

with smtplib.SMTP("10.10.50.20", 25, timeout=20) as mail:
    print("before", mail.ehlo()[0], flush=True)
    open(sys.argv[1], "w").close()
    time.sleep(8)
    print("after", mail.noop()[0], flush=True)
