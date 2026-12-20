import sys
from pathlib import Path
from runpy import run_path
from collections import Counter
from playwright.sync_api import expect
run=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
def t02(page,lang,offline):
    p=page.locator
    groups,single=p('#tabGroupsBtn'),p('#tabSingleBtn')
    for tab in (groups,single):
        tab.scroll_into_view_if_needed()
        rect=tab.bounding_box()
        assert rect['x']>=0 and rect['x']+rect['width']<=page.viewport_size['width']+1,rect
        if page.evaluate('navigator.maxTouchPoints>0'):assert rect['height']>=44,rect
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    single.press('Enter');expect(single).to_be_focused();expect(p('#singleSection')).to_be_visible()
    if page.evaluate('navigator.maxTouchPoints>0'):groups.tap()
    else:groups.press('Enter')
    expect(p('#groupsSection')).to_be_visible()
    p('#groupParticipantsInput').fill('\n'.join(str(n) for n in range(1,24)))
    expect(p('#numGroupsInput')).to_have_value('4')
    def assert_membership():
        cards=p('#groupsGrid .team-card');expect(cards).to_have_count(4)
        names=[c.locator('.member-name').all_text_contents() for c in cards.all()]
        assert sorted(map(len,names))==[5,6,6,6]
        assert Counter(x.strip() for team in names for x in team)==Counter(map(str,range(1,24)))
    p('#groupsSection button[onclick="generateGroups()"]').first.press('Enter');assert_membership()
    p('#btnShuffleAgain').press('Enter');assert_membership()
    page.emulate_media(media='print')
    expect(p('#printDocumentTitle')).to_be_visible();assert_membership()
    page.emulate_media(media='screen')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    return '320 layout and both tabs usable, exact 23/4 membership and sizes, repeat and print-layout DOM'
if __name__=='__main__':sys.exit(run([('T02','/app/randomizer.html',t02)]))
