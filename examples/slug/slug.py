"""Turn a title into an ASCII URL segment."""
import re
import sys

if len(sys.argv) < 2:
    sys.exit(2)
print(re.sub(r"[^a-zA-Z0-9]+", "-", sys.argv[1]).lower().strip("-"))
