"""Read the system total displayed by BMRCL in a fresh, signed-out browser."""
from datetime import datetime
from playwright.sync_api import sync_playwright, Error
import os
import re
from shutil import which

from daily_sources import report


def inspect():
    chrome = which('google-chrome') or which('chromium')
    if not chrome:
        return 'Browser unavailable'
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=chrome, chromium_sandbox=True)
        page = browser.new_page()
        page.goto('https://english.bmrc.co.in/ridership/', wait_until='domcontentloaded')
        page.wait_for_function(r'''/(?:ಒಟ್ಟು ಪ್ರಯಾಣಿಕರು|Total Passengers)\s*:\s*[\d,]{4,}/i.test(document.body.innerText)''')
        text = ' '.join(page.inner_text('body').split())
        browser.close()
    match = re.search(r'(\d\d-\d\d-\d{4})\s*(?:ಒಟ್ಟು ಪ್ರಯಾಣಿಕರು|Total Passengers)\s*:\s*([0-9,]+)', text, re.I)
    if not match:
        return 'No verified daily figure · review public table'
    day = datetime.strptime(match[1], '%d-%m-%Y').date()
    return report('bengaluru', day, day, int(match[2].replace(',', '')), 'passengers')


if __name__ == '__main__':
    try:
        status = inspect()
    except (OSError, Error, ValueError) as exc:
        status = 'Unavailable · ' + type(exc).__name__
    line = 'BMRCL · ' + status
    print(line)
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as output:
            print(line, file=output)
