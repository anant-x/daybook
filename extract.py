"""Local model proposes a title and date per line. JS verifies each proposal."""

import json
import sys
from local_model import generate

SYSTEM = """Read a course notice and extract the task title and one exact YYYY-MM-DD due date as JSON.
Copy a short title verbatim. Do not invent a date.
Example: Physics lab due 2027-05-17
Reply: {"title":"Physics lab","due":"2027-05-17"}
Output JSON only."""


def extract(line):
    try:
        return json.loads(generate(SYSTEM, line).text)
    except ValueError:
        return None


if __name__ == "__main__":
    print(json.dumps([extract(line) for line in json.load(sys.stdin)]))
