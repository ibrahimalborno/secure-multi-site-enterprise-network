"""Try one TCP connection and say what happened. Exits 0 only on timeout."""
import socket
import sys

host, port = sys.argv[1], int(sys.argv[2])
try:
    socket.create_connection((host, port), 3).close()
    print(host, port, "connected")
except TimeoutError:
    print(host, port, "timed out")
    sys.exit(0)
except OSError as error:
    print(host, port, error)
sys.exit(1)
