# Week planner · review snapshot

The week view retains the saved date and calendar labels when saving a shift fails. Retrying after storage becomes available shifts once, not twice. This review branch does not contain contact changes or unrelated product changes. Preview deployment is disabled for this branch only.

Run `CHROME=/path/to/chromium TEST_WIDTHS=390,1280 python3 tests/week-shift-storage-browser.py` with Python Playwright. It exercises a failed local write and successful retry in Russian and Kazakh, on narrow and desktop layouts, online and in a prepared offline browser. This is not school or release acceptance.
